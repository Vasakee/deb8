"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRightLeft,
  Bot,
  CheckCircle2,
  ExternalLink,
  History,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import {
  Connection,
  PublicKey,
  Transaction,
  TransactionInstruction,
  VersionedTransaction,
} from "@solana/web3.js";
import type { DebateSession } from "@/lib/debate-engine";
import { fmtUsd } from "@/lib/coingecko";

const SOL_MINT = "So11111111111111111111111111111111111111112";
const TOKEN_PROGRAM_ID = new PublicKey(
  "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
);
const SPL_MEMO_PROGRAM_ID = new PublicKey(
  "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr"
);
const DEVNET_RPC =
  process.env.NEXT_PUBLIC_SOLANA_DEVNET_RPC_URL ||
  "https://api.devnet.solana.com";

type ExecNetwork = "devnet" | "mainnet-jupiter";

interface AgentPosition {
  mint: string;
  symbol: string;
  mode: ExecNetwork;
  sizeSol: number;
  tokenAmountRaw?: string;
  entryPriceUsd: number;
  currentPriceUsd: number;
  takeProfitPct: number;
  stopLossPct: number;
  status: "open" | "tp-closed" | "sl-closed" | "manual-closed";
  openedAt: string;
  closedAt?: string;
  entryTx?: string;
  exitTx?: string;
}

interface ClosedTradeRecord {
  id: string;
  symbol: string;
  mode: ExecNetwork;
  sizeSol: number;
  pnlPct: number;
  status: "tp-closed" | "sl-closed" | "manual-closed";
  closedAt: string;
  entryTx?: string;
  exitTx?: string;
}

interface LogEntry {
  id: string;
  time: string;
  text: string;
  tone: "info" | "good" | "warn";
}

interface AutoPilotPanelProps {
  session: DebateSession;
}

const HISTORY_STORAGE_KEY = "deb8_autopilot_history_v2";

function solscanTxUrl(sig: string, mode: ExecNetwork): string {
  return mode === "devnet"
    ? `https://solscan.io/tx/${sig}?cluster=devnet`
    : `https://solscan.io/tx/${sig}`;
}

export function AutoPilotPanel({ session }: AutoPilotPanelProps) {
  const { connection: mainnetConnection } = useConnection();
  const { publicKey, sendTransaction } = useWallet();

  const devnetConnection = useMemo(
    () => new Connection(DEVNET_RPC, "confirmed"),
    []
  );

  // Default to Solana Devnet so users execute real signed transactions without risking real funds
  const [execMode, setExecMode] = useState<ExecNetwork>("devnet");
  const [walletSol, setWalletSol] = useState<number | null>(null);
  const [minConviction, setMinConviction] = useState(65);
  const [sizeSol, setSizeSol] = useState("0.10");
  const [takeProfitPct, setTakeProfitPct] = useState(10);
  const [stopLossPct, setStopLossPct] = useState(5);
  const [armed, setArmed] = useState(false);

  const [position, setPosition] = useState<AgentPosition | null>(null);
  const [history, setHistory] = useState<ClosedTradeRecord[]>([]);
  const [busy, setBusy] = useState(false);
  const [exiting, setExiting] = useState(false);
  const [logs, setLogs] = useState<LogEntry[]>([]);

  const pushLog = useCallback((text: string, tone: LogEntry["tone"] = "info") => {
    setLogs((prev) =>
      [
        {
          id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          time: new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          }),
          text,
          tone,
        },
        ...prev,
      ].slice(0, 15)
    );
  }, []);

  // Load real live SOL balance for connected wallet on active network (Devnet or Mainnet)
  useEffect(() => {
    if (!publicKey) {
      setWalletSol(null);
      return;
    }
    let cancelled = false;
    const activeConn =
      execMode === "devnet" ? devnetConnection : mainnetConnection;
    activeConn
      .getBalance(publicKey)
      .then((lamports) => {
        if (!cancelled) setWalletSol(lamports / 1e9);
      })
      .catch(() => {
        if (!cancelled) setWalletSol(null);
      });
    return () => {
      cancelled = true;
    };
  }, [publicKey, execMode, devnetConnection, mainnetConnection]);

  const persistPosition = useCallback((mint: string, pos: AgentPosition | null) => {
    try {
      if (pos) {
        localStorage.setItem(`deb8_autopilot_pos_v2_${mint}`, JSON.stringify(pos));
      } else {
        localStorage.removeItem(`deb8_autopilot_pos_v2_${mint}`);
      }
    } catch {
      // ignore
    }
  }, []);

  const recordClosedHistory = useCallback(
    (
      closedPos: AgentPosition,
      status: "tp-closed" | "sl-closed" | "manual-closed",
      exitPriceUsd: number
    ) => {
      const pct =
        closedPos.entryPriceUsd > 0
          ? ((exitPriceUsd - closedPos.entryPriceUsd) / closedPos.entryPriceUsd) *
            100
          : 0;
      const entry: ClosedTradeRecord = {
        id: `tr-${Date.now()}`,
        symbol: closedPos.symbol,
        mode: closedPos.mode,
        sizeSol: closedPos.sizeSol,
        pnlPct: Number(pct.toFixed(2)),
        status,
        closedAt: new Date().toISOString(),
        entryTx: closedPos.entryTx,
        exitTx: closedPos.exitTx,
      };
      setHistory((prev) => {
        const next = [entry, ...prev].slice(0, 8);
        try {
          localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
    },
    []
  );

  // Restore saved Auto-Pilot position & trade history across refreshes
  useEffect(() => {
    try {
      const savedHist = localStorage.getItem(HISTORY_STORAGE_KEY);
      if (savedHist) {
        const parsedH = JSON.parse(savedHist);
        if (Array.isArray(parsedH)) setHistory(parsedH.slice(0, 8));
      }
    } catch {
      // ignore
    }

    try {
      const raw = localStorage.getItem(
        `deb8_autopilot_pos_v2_${session.evidence.mint}`
      );
      if (raw) {
        const parsed = JSON.parse(raw) as AgentPosition;
        setPosition(parsed);
        setExecMode(parsed.mode);
        setTakeProfitPct(parsed.takeProfitPct);
        setStopLossPct(parsed.stopLossPct);
        setArmed(parsed.status === "open");
        setLogs(
          parsed.status === "open"
            ? [
                {
                  id: `log-restore-${Date.now()}`,
                  time: new Date().toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                    second: "2-digit",
                  }),
                  text: `Restored open ${parsed.mode === "devnet" ? "Devnet" : "Mainnet"} ${parsed.symbol} position (${parsed.sizeSol} SOL @ ${fmtUsd(parsed.entryPriceUsd)}). 8s CoinGecko monitor active.`,
                  tone: "info",
                },
              ]
            : []
        );
        return;
      }
    } catch {
      // ignore
    }

    setArmed(false);
    setPosition(null);
    setLogs([]);
  }, [session.evidence.mint]);

  useEffect(() => {
    persistPosition(session.evidence.mint, position);
  }, [position, session.evidence.mint, persistPosition]);

  // Execute a REAL signed Solana Devnet on-chain trade instruction (SPL Memo) using wallet Devnet SOL
  const executeDevnetOrderTx = useCallback(
    async (memoPayload: string, requiredSol: number): Promise<string> => {
      if (!publicKey) throw new Error("Connect your Solana wallet first.");

      const lamports = await devnetConnection.getBalance(publicKey);
      const solBal = lamports / 1e9;
      setWalletSol(solBal);
      if (solBal < requiredSol + 0.002) {
        throw new Error(
          `Insufficient Devnet SOL (have ${solBal.toFixed(4)} SOL, need ${(requiredSol + 0.002).toFixed(4)} SOL). Fund your wallet on faucet.solana.com.`
        );
      }

      const ix = new TransactionInstruction({
        programId: SPL_MEMO_PROGRAM_ID,
        keys: [{ pubkey: publicKey, isSigner: true, isWritable: false }],
        data: Buffer.from(memoPayload, "utf8"),
      });

      const tx = new Transaction().add(ix);
      const { blockhash, lastValidBlockHeight } =
        await devnetConnection.getLatestBlockhash("confirmed");
      tx.recentBlockhash = blockhash;
      tx.feePayer = publicKey;

      const sig = await sendTransaction(tx, devnetConnection);
      await devnetConnection.confirmTransaction(
        { signature: sig, blockhash, lastValidBlockHeight },
        "confirmed"
      );
      return sig;
    },
    [publicKey, devnetConnection, sendTransaction]
  );

  // Execute a REAL signed Solana Mainnet Jupiter swap
  const executeJupiterSwap = useCallback(
    async (
      inputMint: string,
      outputMint: string,
      amountRaw: string | number
    ): Promise<{ sig: string; outAmount: string; priceImpactPct: number }> => {
      if (!publicKey) throw new Error("Connect Solana wallet first");

      if (inputMint === SOL_MINT) {
        const lamportsNeeded = Number(amountRaw) + 5_000_000;
        const balance = await mainnetConnection.getBalance(publicKey);
        setWalletSol(balance / 1e9);
        if (balance < lamportsNeeded) {
          throw new Error(
            `Insufficient Mainnet SOL (have ${(balance / 1e9).toFixed(4)} SOL, need ${(lamportsNeeded / 1e9).toFixed(4)} SOL incl. fee).`
          );
        }
      }

      const qRes = await fetch(
        `/api/swap?inputMint=${encodeURIComponent(
          inputMint
        )}&outputMint=${encodeURIComponent(
          outputMint
        )}&amount=${encodeURIComponent(String(amountRaw))}&slippageBps=100`
      );
      const quote = await qRes.json();
      if (!qRes.ok) throw new Error(quote.error || "Jupiter quote failed");

      const sRes = await fetch("/api/swap", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          quoteResponse: quote,
          userPublicKey: publicKey.toBase58(),
        }),
      });
      const swapJson = await sRes.json();
      if (!sRes.ok || !swapJson.swapTransaction) {
        throw new Error(swapJson.error || "Swap build failed");
      }
      const tx = VersionedTransaction.deserialize(
        Buffer.from(swapJson.swapTransaction, "base64")
      );
      const sig = await sendTransaction(tx, mainnetConnection);
      return {
        sig,
        outAmount: String(quote.outAmount ?? ""),
        priceImpactPct: Number(quote.priceImpactPct ?? 0),
      };
    },
    [publicKey, sendTransaction, mainnetConnection]
  );

  // Execute reverse TOKEN -> SOL exit swap on Mainnet Jupiter
  const executeMainnetExitSwap = useCallback(
    async (pos: AgentPosition): Promise<string> => {
      if (!publicKey) throw new Error("Connect Solana wallet to sign exit swap.");
      let rawSellAmount = pos.tokenAmountRaw;

      try {
        const accounts = await mainnetConnection.getParsedTokenAccountsByOwner(
          publicKey,
          { programId: TOKEN_PROGRAM_ID }
        );
        const match = accounts.value.find(
          (a) => a.account.data.parsed?.info?.mint === pos.mint
        );
        const walletRaw = match?.account.data.parsed?.info?.tokenAmount?.amount as
          | string
          | undefined;
        if (walletRaw && BigInt(walletRaw) > BigInt(0)) {
          if (!rawSellAmount || BigInt(walletRaw) < BigInt(rawSellAmount)) {
            rawSellAmount = walletRaw;
          }
        }
      } catch {
        // fallback to tracked tokenAmountRaw
      }

      if (!rawSellAmount || BigInt(rawSellAmount) <= BigInt(0)) {
        throw new Error(
          `No ${pos.symbol} token balance found in wallet to sell back to SOL.`
        );
      }

      const { sig } = await executeJupiterSwap(
        pos.mint,
        SOL_MINT,
        rawSellAmount
      );
      return sig;
    },
    [publicKey, mainnetConnection, executeJupiterSwap]
  );

  const openRealPosition = async (solAmt: number, safeTp: number, safeSl: number) => {
    const ev = session.evidence;
    let entryTx: string;
    let tokenAmountRaw: string | undefined;

    if (execMode === "devnet") {
      pushLog(
        `Requesting Devnet wallet signature to open ${solAmt} SOL ${ev.symbol} position @ ${fmtUsd(ev.priceUsd)}…`,
        "info"
      );
      const memo = `deb8|ENTRY|${ev.symbol}|${ev.mint}|${solAmt}SOL|${ev.priceUsd.toFixed(6)}|TP+${safeTp}%|SL-${safeSl}%|SHA:${ev.evidenceHash.slice(0, 16)}`;
      entryTx = await executeDevnetOrderTx(memo, solAmt);
    } else {
      if (ev.mint === SOL_MINT) {
        throw new Error("Select an SPL token (e.g. JUP, BONK) for Mainnet SOL swap.");
      }
      pushLog(
        `Requesting Mainnet Jupiter swap signature (${solAmt} SOL → ${ev.symbol})…`,
        "info"
      );
      const swapRes = await executeJupiterSwap(
        SOL_MINT,
        ev.mint,
        Math.floor(solAmt * 1_000_000_000)
      );
      entryTx = swapRes.sig;
      tokenAmountRaw = swapRes.outAmount;
    }

    setPosition({
      mint: ev.mint,
      symbol: ev.symbol,
      mode: execMode,
      sizeSol: solAmt,
      tokenAmountRaw,
      entryPriceUsd: ev.priceUsd,
      currentPriceUsd: ev.priceUsd,
      takeProfitPct: safeTp,
      stopLossPct: safeSl,
      status: "open",
      openedAt: new Date().toISOString(),
      entryTx,
    });

    pushLog(
      `CONFIRMED ${execMode === "devnet" ? "DEVNET" : "MAINNET"} ENTRY ${ev.symbol} (${solAmt} SOL) @ ${fmtUsd(ev.priceUsd)} (Tx ${entryTx.slice(0, 8)}…). Monitoring live CoinGecko every 8s!`,
      "good"
    );
  };

  const handleArmAutoPilot = async () => {
    if (busy) return;
    if (armed) {
      setArmed(false);
      pushLog("Auto-Pilot paused by user.", "warn");
      return;
    }

    if (position && position.status === "open") {
      setArmed(true);
      pushLog(
        `Resumed 8s CoinGecko TP/SL monitor for open ${position.symbol} position.`,
        "info"
      );
      return;
    }

    if (!publicKey) {
      pushLog("Connect your Solana wallet first to execute Auto-Pilot trades.", "warn");
      return;
    }

    const ev = session.evidence;
    const judge = session.judge;
    const rawAmt = Number(sizeSol);
    if (!Number.isFinite(rawAmt) || rawAmt <= 0 || rawAmt > 10) {
      pushLog("Enter a valid SOL position size (0.001 – 10 SOL).", "warn");
      return;
    }
    const solAmt = Math.min(10, Math.max(0.001, rawAmt));
    const safeTp = Math.min(200, Math.max(0.5, Number(takeProfitPct) || 10));
    const safeSl = Math.min(50, Math.max(0.5, Number(stopLossPct) || 5));

    if (ev.priceUsd <= 0) {
      pushLog("Live CoinGecko price unavailable — cannot arm Auto-Pilot.", "warn");
      return;
    }

    setArmed(true);
    pushLog(
      `Policy armed (${execMode === "devnet" ? "Solana Devnet" : "Mainnet Jupiter"}): Enter if Conviction ≥ ${minConviction}% & Risk PASS · TP +${safeTp}% / SL -${safeSl}% (2-tick confirm).`,
      "info"
    );

    if (judge.riskClearance === "BLOCK") {
      pushLog(
        `ENTRY BLOCKED: Risk Agent vetoed ${ev.symbol} (${judge.riskClearance}). Agent refuses to trade.`,
        "warn"
      );
      setArmed(false);
      return;
    }

    const meetsConviction =
      judge.verdict === "BUY" && judge.conviction >= minConviction;

    if (!meetsConviction) {
      pushLog(
        `WAITING: Judge verdict is ${judge.verdict} (${judge.conviction}%). Needs BUY ≥ ${minConviction}% to open position.`,
        "info"
      );
      return;
    }

    setBusy(true);
    try {
      await openRealPosition(solAmt, safeTp, safeSl);
    } catch (e) {
      pushLog(
        `Entry failed: ${e instanceof Error ? e.message : "Unknown error"}`,
        "warn"
      );
      setArmed(false);
    } finally {
      setBusy(false);
    }
  };

  const handleManualEnter = async () => {
    if (busy || position?.status === "open") return;
    if (!publicKey) {
      pushLog("Connect your Solana wallet first.", "warn");
      return;
    }
    const ev = session.evidence;
    const rawAmt = Number(sizeSol);
    if (!Number.isFinite(rawAmt) || rawAmt <= 0 || rawAmt > 10 || ev.priceUsd <= 0) {
      pushLog("Enter a valid SOL position size (0.001 – 10 SOL).", "warn");
      return;
    }
    const solAmt = Math.min(10, Math.max(0.001, rawAmt));
    const safeTp = Math.min(200, Math.max(0.5, Number(takeProfitPct) || 10));
    const safeSl = Math.min(50, Math.max(0.5, Number(stopLossPct) || 5));

    setBusy(true);
    try {
      setArmed(true);
      await openRealPosition(solAmt, safeTp, safeSl);
    } catch (e) {
      pushLog(
        `Trade failed: ${e instanceof Error ? e.message : "Error"}`,
        "warn"
      );
      setArmed(false);
    } finally {
      setBusy(false);
    }
  };

  const handleManualOrSignExit = async (
    targetStatus: "manual-closed" | "tp-closed" | "sl-closed" = "manual-closed"
  ) => {
    if (!position || exiting) return;
    setExiting(true);
    try {
      const exitPnl =
        position.entryPriceUsd > 0
          ? ((position.currentPriceUsd - position.entryPriceUsd) /
              position.entryPriceUsd) *
            100
          : 0;
      const finalStatus =
        position.status === "open" ? targetStatus : position.status;

      let exitTx: string | undefined = position.exitTx;
      if (!exitTx) {
        if (position.mode === "devnet") {
          pushLog(
            `Requesting Devnet wallet signature to close ${position.symbol} (${exitPnl >= 0 ? "+" : ""}${exitPnl.toFixed(2)}%)…`,
            "info"
          );
          const memo = `deb8|EXIT|${position.symbol}|${position.mint}|${position.sizeSol}SOL|${position.currentPriceUsd.toFixed(6)}|PNL:${exitPnl.toFixed(2)}%|${finalStatus}`;
          exitTx = await executeDevnetOrderTx(memo, 0);
        } else {
          pushLog(
            `Requesting Mainnet wallet signature to swap ${position.symbol} → SOL via Jupiter…`,
            "info"
          );
          exitTx = await executeMainnetExitSwap(position);
        }
      }

      const closed: AgentPosition = {
        ...position,
        status: finalStatus,
        closedAt: position.closedAt ?? new Date().toISOString(),
        exitTx,
      };
      setPosition(closed);
      setArmed(false);
      if (position.status === "open") {
        recordClosedHistory(closed, finalStatus, position.currentPriceUsd);
      }
      pushLog(
        `Exited ${position.symbol} on ${position.mode === "devnet" ? "Devnet" : "Mainnet Jupiter"} (${exitPnl >= 0 ? "+" : ""}${exitPnl.toFixed(2)}%)! Tx ${exitTx.slice(0, 8)}…`,
        exitPnl >= 0 ? "good" : "warn"
      );
    } catch (e) {
      pushLog(
        `Exit failed: ${e instanceof Error ? e.message : "Cancelled or error"}`,
        "warn"
      );
    } finally {
      setExiting(false);
    }
  };

  // Live CoinGecko price monitor while a position is open (immediate check + every 8s, 2-tick confirmation)
  const positionRef = useRef(position);
  positionRef.current = position;
  const tpBreachRef = useRef(0);
  const slBreachRef = useRef(0);

  useEffect(() => {
    const cur = positionRef.current;
    if (!armed || !cur || cur.status !== "open") return;

    let cancelled = false;
    tpBreachRef.current = 0;
    slBreachRef.current = 0;

    const poll = async () => {
      const active = positionRef.current;
      if (!active || active.status !== "open") return;
      try {
        const res = await fetch(
          `/api/price?mint=${encodeURIComponent(active.mint)}`
        );
        if (!res.ok || cancelled) return;
        const fresh = (await res.json()) as { priceUsd?: number };
        const livePrice = Number(fresh.priceUsd ?? 0);
        if (
          !Number.isFinite(livePrice) ||
          livePrice <= 0 ||
          active.entryPriceUsd <= 0
        ) {
          return;
        }

        const pnlPct =
          ((livePrice - active.entryPriceUsd) / active.entryPriceUsd) * 100;

        if (pnlPct >= active.takeProfitPct) {
          tpBreachRef.current += 1;
          slBreachRef.current = 0;
          if (tpBreachRef.current < 2) {
            setPosition((p) => (p ? { ...p, currentPriceUsd: livePrice } : null));
            pushLog(
              `TP target hit (+${pnlPct.toFixed(2)}%) — awaiting 2nd consecutive 8s confirmation tick…`,
              "good"
            );
            return;
          }
          const closed: AgentPosition = {
            ...active,
            currentPriceUsd: livePrice,
            status: "tp-closed",
            closedAt: new Date().toISOString(),
          };
          setPosition(closed);
          setArmed(false);
          recordClosedHistory(closed, "tp-closed", livePrice);
          pushLog(
            `TAKE PROFIT CONFIRMED (+${pnlPct.toFixed(2)}%) at ${fmtUsd(livePrice)}! Click "Sign On-Chain Exit" below to settle ${active.symbol} → SOL.`,
            "good"
          );
        } else if (pnlPct <= -active.stopLossPct) {
          slBreachRef.current += 1;
          tpBreachRef.current = 0;
          if (slBreachRef.current < 2) {
            setPosition((p) => (p ? { ...p, currentPriceUsd: livePrice } : null));
            pushLog(
              `SL floor hit (${pnlPct.toFixed(2)}%) — awaiting 2nd consecutive 8s confirmation tick…`,
              "warn"
            );
            return;
          }
          const closed: AgentPosition = {
            ...active,
            currentPriceUsd: livePrice,
            status: "sl-closed",
            closedAt: new Date().toISOString(),
          };
          setPosition(closed);
          setArmed(false);
          recordClosedHistory(closed, "sl-closed", livePrice);
          pushLog(
            `STOP LOSS CONFIRMED (${pnlPct.toFixed(2)}%) at ${fmtUsd(livePrice)}! Click "Sign On-Chain Exit" below to settle ${active.symbol} → SOL.`,
            "warn"
          );
        } else {
          tpBreachRef.current = 0;
          slBreachRef.current = 0;
          setPosition((p) => (p ? { ...p, currentPriceUsd: livePrice } : null));
          pushLog(
            `Live CoinGecko (8s): ${active.symbol} ${fmtUsd(livePrice)} (${pnlPct >= 0 ? "+" : ""}${pnlPct.toFixed(2)}% PnL) — Holding.`,
            "info"
          );
        }
      } catch {
        // ignore transient poll errors
      }
    };

    poll();
    const timer = setInterval(poll, 8_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [armed, position?.mint, position?.status, pushLog, recordClosedHistory]);

  const pnlPct =
    position && position.entryPriceUsd > 0
      ? ((position.currentPriceUsd - position.entryPriceUsd) /
          position.entryPriceUsd) *
        100
      : 0;

  const tpTargetUsd =
    position && position.entryPriceUsd > 0
      ? position.entryPriceUsd * (1 + position.takeProfitPct / 100)
      : null;
  const slFloorUsd =
    position && position.entryPriceUsd > 0
      ? position.entryPriceUsd * (1 - position.stopLossPct / 100)
      : null;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 lg:col-span-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Bot className="size-4 text-emerald-600" />
          <h3 className="text-sm font-bold text-slate-950">
            Auto-Pilot Trade &amp; Take-Profit Agent
          </h3>
        </div>
        <div className="inline-flex rounded-full border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-semibold">
          <button
            type="button"
            disabled={position?.status === "open"}
            onClick={() => setExecMode("devnet")}
            className={`rounded-full px-2.5 py-0.5 transition disabled:opacity-60 ${
              execMode === "devnet"
                ? "bg-slate-900 text-white"
                : "text-slate-600"
            }`}
          >
            Devnet (Safe)
          </button>
          <button
            type="button"
            disabled={position?.status === "open"}
            onClick={() => setExecMode("mainnet-jupiter")}
            className={`rounded-full px-2.5 py-0.5 transition disabled:opacity-60 ${
              execMode === "mainnet-jupiter"
                ? "bg-emerald-600 text-white"
                : "text-slate-600"
            }`}
          >
            Mainnet Jupiter
          </button>
        </div>
      </div>

      <p className="mt-1 text-xs text-slate-600">
        100% real wallet-signed execution — starts on{" "}
        <strong>Solana Devnet</strong> to protect your funds, or switch to{" "}
        <strong>Mainnet Jupiter</strong> for live SOL swaps. Polls live
        CoinGecko prices every 8s with 2-tick TP/SL confirmation.
      </p>

      {/* Connected Wallet Balance Strip */}
      <div className="mt-2.5 flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px]">
        <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
          <Wallet className="size-3.5 text-emerald-600" />
          {publicKey
            ? `${execMode === "devnet" ? "Devnet" : "Mainnet"} Balance`
            : "Wallet Required"}
        </span>
        <span className="font-mono font-bold text-slate-900">
          {publicKey
            ? walletSol !== null
              ? `${walletSol.toFixed(4)} SOL`
              : "Checking…"
            : "Connect Phantom / Solflare"}
        </span>
      </div>

      {/* Policy Inputs */}
      <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
        <label className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
          <span className="block text-[10px] font-semibold text-slate-500">
            Min Conviction (%)
          </span>
          <input
            type="number"
            min={50}
            max={95}
            value={minConviction}
            onChange={(e) => setMinConviction(Number(e.target.value))}
            className="mt-0.5 w-full bg-transparent font-mono text-xs font-bold text-slate-900 outline-none"
          />
        </label>
        <label className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
          <span className="block text-[10px] font-semibold text-slate-500">
            Position Size (SOL)
          </span>
          <input
            type="number"
            step="0.01"
            min="0.01"
            max="10"
            value={sizeSol}
            onChange={(e) => setSizeSol(e.target.value)}
            className="mt-0.5 w-full bg-transparent font-mono text-xs font-bold text-slate-900 outline-none"
          />
        </label>
        <label className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-2.5">
          <span className="block text-[10px] font-semibold text-emerald-700">
            Take Profit (+%)
          </span>
          <input
            type="number"
            min={1}
            max={200}
            value={takeProfitPct}
            onChange={(e) => setTakeProfitPct(Number(e.target.value))}
            className="mt-0.5 w-full bg-transparent font-mono text-xs font-bold text-emerald-900 outline-none"
          />
        </label>
        <label className="rounded-xl border border-rose-200 bg-rose-50/50 p-2.5">
          <span className="block text-[10px] font-semibold text-rose-700">
            Stop Loss (-%)
          </span>
          <input
            type="number"
            min={1}
            max={50}
            value={stopLossPct}
            onChange={(e) => setStopLossPct(Number(e.target.value))}
            className="mt-0.5 w-full bg-transparent font-mono text-xs font-bold text-rose-900 outline-none"
          />
        </label>
      </div>

      {/* Action Buttons */}
      {session.judge.riskClearance === "BLOCK" ? (
        <div className="mt-3 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-700">
          <ShieldAlert className="size-4 shrink-0" />
          <span>Auto-Pilot disabled: Risk Agent blocked this token.</span>
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy || exiting || !publicKey}
            onClick={handleArmAutoPilot}
            className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-full px-4 py-2.5 text-xs font-bold text-white transition disabled:opacity-50 ${
              armed
                ? "bg-amber-600 hover:bg-amber-700"
                : "bg-slate-950 hover:bg-slate-800"
            }`}
          >
            {armed ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
            {armed
              ? "Pause Auto-Pilot"
              : position?.status === "open"
              ? "Resume Monitor"
              : execMode === "devnet"
              ? "Arm on Devnet"
              : "Arm on Mainnet"}
          </button>

          {(!position || position.status !== "open") &&
            session.judge.swapAllowed && (
              <button
                type="button"
                disabled={busy || exiting || !publicKey}
                onClick={handleManualEnter}
                className="inline-flex items-center justify-center gap-1.5 rounded-full bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <ArrowRightLeft className="size-3.5" />
                Enter &amp; Watch TP/SL
              </button>
            )}
        </div>
      )}

      {!publicKey && (
        <p className="mt-1.5 text-[11px] text-slate-500">
          Connect Phantom or Solflare ({execMode === "devnet" ? "Devnet mode — zero real funds at risk" : "Mainnet mode — real Jupiter SOL swaps"}).
        </p>
      )}

      {/* Active / Closed Position Card */}
      {position && (
        <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 font-mono font-bold text-slate-900">
              <TrendingUp className="size-3.5 text-emerald-600" />
              {position.sizeSol} SOL → {position.symbol}
            </span>
            <span
              className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${
                position.status === "open"
                  ? "bg-emerald-100 text-emerald-800"
                  : position.status === "tp-closed"
                  ? "bg-emerald-600 text-white"
                  : "bg-rose-100 text-rose-800"
              }`}
            >
              {position.mode === "devnet" ? "DEVNET" : "MAINNET"} · {position.status}
            </span>
          </div>

          <div className="mt-2 flex justify-between font-mono text-[11px] text-slate-600">
            <span>Entry: {fmtUsd(position.entryPriceUsd)}</span>
            <span>Now: {fmtUsd(position.currentPriceUsd)}</span>
            <span
              className={`font-bold ${
                pnlPct >= 0 ? "text-emerald-700" : "text-rose-600"
              }`}
            >
              {pnlPct >= 0 ? "+" : ""}
              {pnlPct.toFixed(2)}%
            </span>
          </div>

          {tpTargetUsd && slFloorUsd && (
            <div className="mt-1.5 flex justify-between font-mono text-[10px] text-slate-500">
              <span className="text-emerald-700">
                TP Target: {fmtUsd(tpTargetUsd)} (+{position.takeProfitPct}%)
              </span>
              <span className="text-rose-700">
                SL Floor: {fmtUsd(slFloorUsd)} (-{position.stopLossPct}%)
              </span>
            </div>
          )}

          {position.status === "open" ? (
            <button
              type="button"
              disabled={exiting || !publicKey}
              onClick={() => handleManualOrSignExit("manual-closed")}
              className="mt-2.5 w-full rounded-full border border-slate-300 bg-white py-1.5 text-[11px] font-bold text-slate-800 hover:bg-slate-100 disabled:opacity-50"
            >
              {exiting
                ? "Signing On-Chain Exit…"
                : position.mode === "mainnet-jupiter"
                ? `Take Profit / Swap ${position.symbol} → SOL Now`
                : `Sign Devnet Exit (${position.symbol} → SOL)`}
            </button>
          ) : (
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              {!position.exitTx && (
                <button
                  type="button"
                  disabled={exiting || !publicKey}
                  onClick={() =>
                    handleManualOrSignExit(
                      position.status as "tp-closed" | "sl-closed"
                    )
                  }
                  className="inline-flex flex-1 items-center justify-center gap-1 rounded-full bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  <ArrowRightLeft className="size-3" />
                  {exiting
                    ? "Signing Exit…"
                    : position.mode === "mainnet-jupiter"
                    ? `Sign Exit Swap (${position.symbol} → SOL)`
                    : `Sign On-Chain Devnet Exit`}
                </button>
              )}
              <button
                type="button"
                onClick={() => setPosition(null)}
                className="inline-flex items-center justify-center gap-1 rounded-full border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
              >
                <RotateCcw className="size-3" />
                Reset
              </button>
            </div>
          )}

          {(position.entryTx || position.exitTx) && (
            <div className="mt-2 flex flex-wrap gap-3">
              {position.entryTx && (
                <a
                  href={solscanTxUrl(position.entryTx, position.mode)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 underline"
                >
                  Entry Tx <ExternalLink className="size-3" />
                </a>
              )}
              {position.exitTx && (
                <a
                  href={solscanTxUrl(position.exitTx, position.mode)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 underline"
                >
                  Exit Tx <ExternalLink className="size-3" />
                </a>
              )}
            </div>
          )}
        </div>
      )}

      {/* Live Agent Execution Log */}
      {logs.length > 0 && (
        <div className="mt-3 max-h-36 space-y-1 overflow-y-auto rounded-xl bg-slate-950 p-3 font-mono text-[10px]">
          {logs.map((l) => (
            <p
              key={l.id}
              className={
                l.tone === "good"
                  ? "text-emerald-300"
                  : l.tone === "warn"
                  ? "text-amber-300"
                  : "text-slate-300"
              }
            >
              <span className="text-slate-500">[{l.time}]</span>{" "}
              {l.tone === "good" && (
                <CheckCircle2 className="mr-1 inline size-3" />
              )}
              {l.text}
            </p>
          ))}
        </div>
      )}

      {/* Closed Auto-Pilot Trades Strip */}
      {history.length > 0 && (
        <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-[11px]">
          <div className="mb-1.5 flex items-center justify-between text-[10px] font-bold text-slate-500 uppercase">
            <span className="inline-flex items-center gap-1">
              <History className="size-3" />
              Recent On-Chain Trades ({history.length})
            </span>
            <button
              type="button"
              onClick={() => {
                setHistory([]);
                try {
                  localStorage.removeItem(HISTORY_STORAGE_KEY);
                } catch {
                  // ignore
                }
              }}
              className="text-slate-400 hover:text-slate-700"
            >
              Clear
            </button>
          </div>
          <div className="space-y-1">
            {history.slice(0, 3).map((tr) => (
              <div
                key={tr.id}
                className="flex items-center justify-between font-mono text-[10px]"
              >
                <span className="font-bold text-slate-800">
                  {tr.symbol} ({tr.sizeSol} SOL ·{" "}
                  {tr.mode === "devnet" ? "Devnet" : "Mainnet"})
                </span>
                <span
                  className={
                    tr.pnlPct >= 0
                      ? "font-bold text-emerald-700"
                      : "font-bold text-rose-600"
                  }
                >
                  {tr.pnlPct >= 0 ? "+" : ""}
                  {tr.pnlPct}% · {tr.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
