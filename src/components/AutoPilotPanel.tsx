"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  ArrowRightLeft,
  Bot,
  CheckCircle2,
  ExternalLink,
  Pause,
  Play,
  ShieldAlert,
  TrendingUp,
} from "lucide-react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { VersionedTransaction } from "@solana/web3.js";
import type { DebateSession } from "@/lib/debate-engine";
import { fmtUsd } from "@/lib/coingecko";

const SOL_MINT = "So11111111111111111111111111111111111111112";

interface AgentPosition {
  mint: string;
  symbol: string;
  mode: "live-jupiter" | "paper-auto";
  sizeSol: number;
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

interface LogEntry {
  id: string;
  time: string;
  text: string;
  tone: "info" | "good" | "warn";
}

interface AutoPilotPanelProps {
  session: DebateSession;
}

export function AutoPilotPanel({ session }: AutoPilotPanelProps) {
  const { connection } = useConnection();
  const { publicKey, sendTransaction } = useWallet();

  // Policy rules configured by the user
  const [execMode, setExecMode] = useState<"paper-auto" | "live-jupiter">(
    "paper-auto"
  );
  const [minConviction, setMinConviction] = useState(65);
  const [sizeSol, setSizeSol] = useState("0.10");
  const [takeProfitPct, setTakeProfitPct] = useState(10);
  const [stopLossPct, setStopLossPct] = useState(5);
  const [armed, setArmed] = useState(false);

  const [position, setPosition] = useState<AgentPosition | null>(null);
  const [busy, setBusy] = useState(false);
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
      ].slice(0, 12)
    );
  }, []);

  // Reset position view when switching to a different token
  useEffect(() => {
    setArmed(false);
    setPosition(null);
    setLogs([]);
  }, [session.evidence.mint]);

  const executeJupiterSwap = useCallback(
    async (inputMint: string, outputMint: string, amountLamports: number) => {
      if (!publicKey) throw new Error("Connect Solana wallet first");
      const qRes = await fetch(
        `/api/swap?inputMint=${encodeURIComponent(
          inputMint
        )}&outputMint=${encodeURIComponent(
          outputMint
        )}&amount=${amountLamports}&slippageBps=100`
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
      return sendTransaction(tx, connection);
    },
    [publicKey, sendTransaction, connection]
  );

  // Triggered when user arms Auto-Pilot after reviewing the Debate Verdict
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
        `Resumed 8s CoinGecko TP/SL monitor for existing open ${position.symbol} position (no duplicate buy).`,
        "info"
      );
      return;
    }

    const ev = session.evidence;
    const judge = session.judge;
    const solAmt = Math.min(10, Math.max(0.001, Number(sizeSol)));
    const safeTp = Math.min(200, Math.max(0.5, Number(takeProfitPct) || 10));
    const safeSl = Math.min(50, Math.max(0.5, Number(stopLossPct) || 5));
    if (!Number.isFinite(Number(sizeSol)) || Number(sizeSol) <= 0) {
      pushLog("Enter a valid SOL position size (0.001 – 10 SOL).", "warn");
      return;
    }
    if (ev.priceUsd <= 0) {
      pushLog("Live CoinGecko price unavailable — cannot arm Auto-Pilot.", "warn");
      return;
    }

    setArmed(true);
    pushLog(
      `Policy armed (${execMode === "paper-auto" ? "Hands-Free Paper" : "Live Jupiter"}): Enter if Conviction ≥ ${minConviction}% & Risk PASS · TP +${safeTp}% / SL -${safeSl}% (2-tick confirmation).`,
      "info"
    );

    // Evaluate deterministic entry gate against the Judge's ruling
    if (judge.riskClearance === "BLOCK") {
      pushLog(
        `ENTRY BLOCKED: Risk Agent vetoed ${ev.symbol} (${judge.riskClearance}). Agent refuses to trade.`,
        "warn"
      );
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

    // Criteria met -> execute entry!
    setBusy(true);
    try {
      let entryTx: string | undefined;
      if (execMode === "live-jupiter") {
        if (ev.mint === SOL_MINT) {
          throw new Error("Select an SPL token (e.g. JUP, BONK) for SOL swap.");
        }
        pushLog(
          `Judge cleared BUY (${judge.conviction}%). Requesting Jupiter swap signature (${solAmt} SOL → ${ev.symbol})…`,
          "good"
        );
        entryTx = await executeJupiterSwap(
          SOL_MINT,
          ev.mint,
          Math.floor(solAmt * 1_000_000_000)
        );
      }

      setPosition({
        mint: ev.mint,
        symbol: ev.symbol,
        mode: execMode,
        sizeSol: solAmt,
        entryPriceUsd: ev.priceUsd,
        currentPriceUsd: ev.priceUsd,
        takeProfitPct,
        stopLossPct,
        status: "open",
        openedAt: new Date().toISOString(),
        entryTx,
      });

      pushLog(
        `ENTERED ${ev.symbol} (${solAmt} SOL) at ${fmtUsd(ev.priceUsd)}. Monitoring live CoinGecko price every 8s for TP +${takeProfitPct}% / SL -${stopLossPct}%!`,
        "good"
      );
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

  // Manual 1-click entry when user wants to enter immediately on WATCH/BUY (if Risk cleared)
  const handleManualEnter = async () => {
    if (busy || position?.status === "open") return;
    const ev = session.evidence;
    const solAmt = Math.min(10, Math.max(0.001, Number(sizeSol)));
    if (!Number.isFinite(Number(sizeSol)) || Number(sizeSol) <= 0 || ev.priceUsd <= 0) return;
    setBusy(true);
    try {
      let entryTx: string | undefined;
      if (execMode === "live-jupiter") {
        if (ev.mint === SOL_MINT) {
          throw new Error("Pick an SPL token to swap from SOL.");
        }
        entryTx = await executeJupiterSwap(
          SOL_MINT,
          ev.mint,
          Math.floor(solAmt * 1_000_000_000)
        );
      }
      setArmed(true);
      setPosition({
        mint: ev.mint,
        symbol: ev.symbol,
        mode: execMode,
        sizeSol: solAmt,
        entryPriceUsd: ev.priceUsd,
        currentPriceUsd: ev.priceUsd,
        takeProfitPct,
        stopLossPct,
        status: "open",
        openedAt: new Date().toISOString(),
        entryTx,
      });
      pushLog(
        `Opened ${execMode === "paper-auto" ? "Paper" : "Live"} ${ev.symbol} position at ${fmtUsd(ev.priceUsd)}. Auto TP (+${takeProfitPct}%) & SL (-${stopLossPct}%) active.`,
        "good"
      );
    } catch (e) {
      pushLog(
        `Trade failed: ${e instanceof Error ? e.message : "Error"}`,
        "warn"
      );
    } finally {
      setBusy(false);
    }
  };

  // Live CoinGecko price monitor while a position is open (every 8s, 2-tick confirmation)
  const positionRef = React.useRef(position);
  positionRef.current = position;
  const tpBreachRef = React.useRef(0);
  const slBreachRef = React.useRef(0);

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
        if (!Number.isFinite(livePrice) || livePrice <= 0 || active.entryPriceUsd <= 0) return;

        const pnlPct =
          ((livePrice - active.entryPriceUsd) / active.entryPriceUsd) * 100;

        if (pnlPct >= active.takeProfitPct) {
          tpBreachRef.current += 1;
          slBreachRef.current = 0;
          if (tpBreachRef.current < 2) {
            setPosition((p) => (p ? { ...p, currentPriceUsd: livePrice } : null));
            pushLog(
              `TP threshold reached (+${pnlPct.toFixed(2)}%) — awaiting 2nd consecutive 8s confirmation tick…`,
              "good"
            );
            return;
          }
          setPosition((p) =>
            p
              ? {
                  ...p,
                  currentPriceUsd: livePrice,
                  status: "tp-closed",
                  closedAt: new Date().toISOString(),
                }
              : null
          );
          setArmed(false);
          pushLog(
            active.mode === "live-jupiter"
              ? `TAKE PROFIT CONFIRMED (+${pnlPct.toFixed(2)}%) at ${fmtUsd(livePrice)}! Sign your exit swap in Phantom/Solflare to realize profits.`
              : `TAKE PROFIT CONFIRMED (+${pnlPct.toFixed(2)}%) at ${fmtUsd(livePrice)}! Paper agent closed ${active.symbol} position.`,
            "good"
          );
        } else if (pnlPct <= -active.stopLossPct) {
          slBreachRef.current += 1;
          tpBreachRef.current = 0;
          if (slBreachRef.current < 2) {
            setPosition((p) => (p ? { ...p, currentPriceUsd: livePrice } : null));
            pushLog(
              `SL threshold reached (${pnlPct.toFixed(2)}%) — awaiting 2nd consecutive 8s confirmation tick…`,
              "warn"
            );
            return;
          }
          setPosition((p) =>
            p
              ? {
                  ...p,
                  currentPriceUsd: livePrice,
                  status: "sl-closed",
                  closedAt: new Date().toISOString(),
                }
              : null
          );
          setArmed(false);
          pushLog(
            active.mode === "live-jupiter"
              ? `STOP LOSS CONFIRMED (${pnlPct.toFixed(2)}%) at ${fmtUsd(livePrice)}! Sign your exit swap in Phantom/Solflare to protect capital.`
              : `STOP LOSS CONFIRMED (${pnlPct.toFixed(2)}%) at ${fmtUsd(livePrice)}! Paper agent exited ${active.symbol} to protect capital.`,
            "warn"
          );
        } else {
          tpBreachRef.current = 0;
          slBreachRef.current = 0;
          setPosition((p) => (p ? { ...p, currentPriceUsd: livePrice } : null));
          pushLog(
            `Live CoinGecko check (8s): ${active.symbol} ${fmtUsd(livePrice)} (${pnlPct >= 0 ? "+" : ""}${pnlPct.toFixed(2)}% PnL) — Holding.`,
            "info"
          );
        }
      } catch {
        // ignore transient poll errors
      }
    };

    const timer = setInterval(poll, 8_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [armed, position?.mint, position?.status, pushLog]);

  const pnlPct =
    position && position.entryPriceUsd > 0
      ? ((position.currentPriceUsd - position.entryPriceUsd) /
          position.entryPriceUsd) *
        100
      : 0;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 lg:col-span-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Bot className="size-4 text-emerald-600" />
          <h3 className="text-sm font-bold text-slate-950">
            Auto-Pilot Trade &amp; Take-Profit Agent
          </h3>
        </div>
        <div className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-semibold">
          <button
            type="button"
            onClick={() => setExecMode("paper-auto")}
            className={`rounded px-2 py-0.5 ${
              execMode === "paper-auto"
                ? "bg-slate-900 text-white"
                : "text-slate-600"
            }`}
          >
            Auto Paper
          </button>
          <button
            type="button"
            onClick={() => setExecMode("live-jupiter")}
            className={`rounded px-2 py-0.5 ${
              execMode === "live-jupiter"
                ? "bg-slate-900 text-white"
                : "text-slate-600"
            }`}
          >
            Live Jupiter
          </button>
        </div>
      </div>

      <p className="mt-1 text-xs text-slate-600">
        Set conviction &amp; profit rules. If the Judge&apos;s verdict clears your
        bar, the agent executes and monitors live CoinGecko prices to take
        profit or cut loss automatically.
      </p>

      {/* Policy Inputs */}
      <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
        <label className="rounded-lg border border-slate-200 bg-slate-50 p-2">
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
        <label className="rounded-lg border border-slate-200 bg-slate-50 p-2">
          <span className="block text-[10px] font-semibold text-slate-500">
            Position Size (SOL)
          </span>
          <input
            type="number"
            step="0.01"
            min="0.01"
            value={sizeSol}
            onChange={(e) => setSizeSol(e.target.value)}
            className="mt-0.5 w-full bg-transparent font-mono text-xs font-bold text-slate-900 outline-none"
          />
        </label>
        <label className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-2">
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
        <label className="rounded-lg border border-rose-200 bg-rose-50/50 p-2">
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
        <div className="mt-3 flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-700">
          <ShieldAlert className="size-4 shrink-0" />
          <span>Auto-Pilot disabled: Risk Agent blocked this token.</span>
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy || (execMode === "live-jupiter" && !publicKey)}
            onClick={handleArmAutoPilot}
            className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold text-white transition disabled:opacity-50 ${
              armed
                ? "bg-amber-600 hover:bg-amber-700"
                : "bg-slate-950 hover:bg-slate-800"
            }`}
          >
            {armed ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
            {armed ? "Pause Auto-Pilot" : "Arm Auto-Pilot"}
          </button>

          {!position && session.judge.swapAllowed && (
            <button
              type="button"
              disabled={busy || (execMode === "live-jupiter" && !publicKey)}
              onClick={handleManualEnter}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <ArrowRightLeft className="size-3.5" />
              Enter &amp; Watch TP/SL
            </button>
          )}
        </div>
      )}

      {execMode === "live-jupiter" && !publicKey && (
        <p className="mt-1.5 text-[11px] text-slate-500">
          Connect your Solana wallet in the top bar for Live Jupiter swaps (or
          use Auto Paper hands-free).
        </p>
      )}

      {/* Active / Closed Position Card */}
      {position && (
        <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1 font-mono font-bold text-slate-900">
              <TrendingUp className="size-3.5 text-emerald-600" />
              {position.sizeSol} SOL → {position.symbol}
            </span>
            <span
              className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase ${
                position.status === "open"
                  ? "bg-emerald-100 text-emerald-800"
                  : position.status === "tp-closed"
                  ? "bg-emerald-600 text-white"
                  : "bg-rose-100 text-rose-800"
              }`}
            >
              {position.status}
            </span>
          </div>
          <div className="mt-1.5 flex justify-between font-mono text-[11px] text-slate-600">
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
          {position.status === "open" && (
            <button
              type="button"
              onClick={() => {
                setPosition((p) =>
                  p
                    ? {
                        ...p,
                        status: "manual-closed",
                        closedAt: new Date().toISOString(),
                      }
                    : null
                );
                setArmed(false);
                pushLog(
                  `Manually closed ${position.symbol} at ${fmtUsd(position.currentPriceUsd)} (${pnlPct >= 0 ? "+" : ""}${pnlPct.toFixed(2)}%).`,
                  "info"
                );
              }}
              className="mt-2 w-full rounded border border-slate-300 bg-white py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
            >
              Take Profit / Close Now
            </button>
          )}
          {position.entryTx && (
            <a
              href={`https://solscan.io/tx/${position.entryTx}`}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 underline"
            >
              Entry Tx on Solscan <ExternalLink className="size-3" />
            </a>
          )}
        </div>
      )}

      {/* Live Agent Execution Log */}
      {logs.length > 0 && (
        <div className="mt-3 max-h-32 space-y-1 overflow-y-auto rounded-lg bg-slate-950 p-2.5 font-mono text-[10px]">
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
    </div>
  );
}
