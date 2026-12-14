"use client";

import React, { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import {
  Activity,
  ArrowRightLeft,
  Check,
  Copy,
  ExternalLink,
  Gavel,
  HelpCircle,
  MessageSquare,
  Moon,
  Radar,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Terminal,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import {
  Connection,
  PublicKey,
  Transaction,
  VersionedTransaction,
} from "@solana/web3.js";
import type { DebateSession, PanelAgentRole } from "@/lib/debate-engine";
import { fmtUsd } from "@/lib/coingecko";
import {
  buildRecordVerdictInstruction,
  DEB8_PROGRAM_ID,
  DEVNET_RPC_URL,
  type OnChainVerdictRecord,
} from "@/lib/verdict-program";
import { AutoPilotPanel } from "./AutoPilotPanel";
import { DemoTourModal } from "./DemoTourModal";
import { SmartMoneyTab } from "./SmartMoneyTab";

const WalletMultiButton = dynamic(
  async () =>
    (await import("@solana/wallet-adapter-react-ui")).WalletMultiButton,
  { ssr: false }
);

const SOL_MINT = "So11111111111111111111111111111111111111112";

const PRESET_ASSETS = [
  { label: "JUP", mint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN" },
  { label: "BONK", mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263" },
  { label: "PYTH", mint: "HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3" },
  { label: "JTO", mint: "jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL" },
  { label: "WIF", mint: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm" },
  { label: "SOL", mint: SOL_MINT },
];

type TabId = "court" | "scout" | "wallet" | "mcp";

type EnrichedVerdictRecord = OnChainVerdictRecord & {
  livePriceUsd?: number | null;
  pnlSinceCallPct?: number | null;
};

interface CrossExamEntry {
  id: string;
  role: "bull" | "bear" | "risk" | "quant";
  question: string;
  answer: string;
  citationIds: string[];
}

export function Deb8App() {
  const { connection } = useConnection();
  const { publicKey, sendTransaction } = useWallet();

  const [tab, setTab] = useState<TabId>("court");
  const [mintInput, setMintInput] = useState(PRESET_ASSETS[0].mint);
  const [selectedAgents, setSelectedAgents] = useState<PanelAgentRole[]>([
    "bull",
    "bear",
    "risk",
    "quant",
  ]);
  const [humanRole, setHumanRole] = useState<"none" | "bull" | "bear">("none");
  const [humanThesis, setHumanThesis] = useState("");
  const [session, setSession] = useState<DebateSession | null>(null);
  const [onChainVerdicts, setOnChainVerdicts] = useState<
    EnrichedVerdictRecord[]
  >([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [highlightedCitation, setHighlightedCitation] = useState<string | null>(
    null
  );

  // Cross-examination state
  const [targetRole, setTargetRole] = useState<"bull" | "bear" | "risk" | "quant">("bull");
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);
  const [crossExamErr, setCrossExamErr] = useState<string | null>(null);
  const [crossExams, setCrossExams] = useState<CrossExamEntry[]>([]);

  // On-chain Verdict Commitment & Jupiter Swap
  const [committing, setCommitting] = useState(false);
  const [verdictTx, setVerdictTx] = useState<string | null>(null);
  const [verdictErr, setVerdictErr] = useState<string | null>(null);

  const [swapSol, setSwapSol] = useState("0.05");
  const [swapping, setSwapping] = useState(false);
  const [swapTx, setSwapTx] = useState<string | null>(null);
  const [swapErr, setSwapErr] = useState<string | null>(null);

  // Autonomous Scout state
  const [scoutSessions, setScoutSessions] = useState<DebateSession[]>([]);
  const [scouting, setScouting] = useState(false);
  const [scoutedAt, setScoutedAt] = useState<string | null>(null);

  // MCP Live Tester state
  const [mcpOutput, setMcpOutput] = useState<string | null>(null);
  const [mcpRunning, setMcpRunning] = useState(false);
  const [copiedMcp, setCopiedMcp] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [showPanelConfig, setShowPanelConfig] = useState(false);
  const [theme, setTheme] = useState<"light" | "dark">("light");

  useEffect(() => {
    try {
      const saved = localStorage.getItem("deb8_theme");
      const initial: "light" | "dark" =
        saved === "dark" || saved === "light"
          ? saved
          : window.matchMedia?.("(prefers-color-scheme: dark)").matches
          ? "dark"
          : "light";
      setTheme(initial);
      document.documentElement.setAttribute("data-theme", initial);
    } catch {
      // ignore
    }
  }, []);

  const toggleTheme = () => {
    const next: "light" | "dark" = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.setAttribute("data-theme", next);
    try {
      localStorage.setItem("deb8_theme", next);
    } catch {
      // ignore
    }
  };

  const closeTour = () => {
    setTourOpen(false);
    try {
      localStorage.setItem("deb8_tour_seen", "1");
    } catch {
      // ignore
    }
  };

  const loadOnChainVerdicts = useCallback(async () => {
    try {
      const res = await fetch("/api/verdicts");
      if (!res.ok) return;
      const json = await res.json();
      setOnChainVerdicts((json.records ?? []) as OnChainVerdictRecord[]);
    } catch {
      // ignore
    }
  }, []);

  const runDebate = useCallback(
    async (
      targetMint: string,
      agentsOverride?: PanelAgentRole[],
      hRole?: "none" | "bull" | "bear",
      hThesis?: string
    ) => {
      const clean = targetMint.trim();
      if (!clean) return;
      setLoading(true);
      setError(null);
      setCrossExams([]);
      setVerdictTx(null);
      setVerdictErr(null);
      setSwapTx(null);
      setSwapErr(null);
      setHighlightedCitation(null);

      try {
        const active = agentsOverride ?? selectedAgents;
        const role = hRole ?? humanRole;
        const thesis = hThesis ?? humanThesis;
        const params = new URLSearchParams({
          mint: clean,
          agents: active.join(","),
        });
        if (role !== "none" && thesis.trim()) {
          params.set("humanRole", role);
          params.set("humanThesis", thesis.trim());
        }
        const res = await fetch(`/api/debate?${params.toString()}`);
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Debate failed");
        setSession(json as DebateSession);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not run debate");
        setSession(null);
      } finally {
        setLoading(false);
      }
    },
    [selectedAgents, humanRole, humanThesis]
  );

  useEffect(() => {
    runDebate(PRESET_ASSETS[0].mint);
    loadOnChainVerdicts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCrossExamine = async (customQ?: string) => {
    const q = (customQ ?? question).trim();
    if (!q || !session || asking) return;
    setAsking(true);
    setCrossExamErr(null);
    try {
      const res = await fetch("/api/debate/challenge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role: targetRole,
          question: q,
          mint: session.evidence.mint,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Rebuttal failed");
      setCrossExams((prev) => [
        {
          id: `cx-${Date.now()}`,
          role: targetRole,
          question: q,
          answer: json.answer,
          citationIds: json.citationIds ?? [],
        },
        ...prev,
      ]);
      if (!customQ) setQuestion("");
    } catch (e) {
      setCrossExamErr(
        e instanceof Error ? e.message : "Could not reach agent."
      );
    } finally {
      setAsking(false);
    }
  };

  const handleCommitVerdictOnChain = async () => {
    if (!publicKey || !session) return;
    setCommitting(true);
    setVerdictErr(null);
    try {
      const devnetConn = new Connection(DEVNET_RPC_URL, "confirmed");
      const ix = await buildRecordVerdictInstruction({
        authority: publicKey,
        assetMint: new PublicKey(session.evidence.mint),
        symbol: session.evidence.symbol,
        verdict: session.judge.verdict,
        conviction: session.judge.conviction,
        riskClearance: session.judge.riskClearance,
        priceUsd: session.evidence.priceUsd,
        evidenceHashHex: session.evidence.evidenceHash,
      });
      const tx = new Transaction().add(ix);
      const sig = await sendTransaction(tx, devnetConn);
      setVerdictTx(sig);
      setTimeout(loadOnChainVerdicts, 2500);
    } catch (e) {
      setVerdictErr(
        e instanceof Error
          ? e.message
          : "Switch wallet to Devnet (with Devnet SOL) and try again."
      );
    } finally {
      setCommitting(false);
    }
  };

  const handleExecuteSwap = async () => {
    if (!publicKey || !session || !session.judge.swapAllowed) return;
    if (session.evidence.mint === SOL_MINT) return;
    setSwapping(true);
    setSwapErr(null);
    setSwapTx(null);
    try {
      const lamports = Math.floor(Number(swapSol) * 1_000_000_000);
      if (!Number.isFinite(lamports) || lamports <= 0) {
        throw new Error("Enter a valid SOL amount");
      }
      const qRes = await fetch(
        `/api/swap?inputMint=${SOL_MINT}&outputMint=${encodeURIComponent(
          session.evidence.mint
        )}&amount=${lamports}&slippageBps=100`
      );
      const quote = await qRes.json();
      if (!qRes.ok) throw new Error(quote.error || "Quote failed");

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
      const sig = await sendTransaction(tx, connection);
      setSwapTx(sig);
    } catch (e) {
      setSwapErr(e instanceof Error ? e.message : "Swap failed");
    } finally {
      setSwapping(false);
    }
  };

  const runAutonomousScout = useCallback(async () => {
    setScouting(true);
    try {
      const res = await fetch("/api/scout");
      const json = await res.json();
      if (res.ok) {
        setScoutSessions((json.sessions ?? []) as DebateSession[]);
        setScoutedAt(json.scoutedAt ?? new Date().toISOString());
      }
    } finally {
      setScouting(false);
    }
  }, []);

  const testMcpCall = async (method: "tools/list" | "tools/call") => {
    setMcpRunning(true);
    try {
      const payload =
        method === "tools/list"
          ? { jsonrpc: "2.0", id: 1, method: "tools/list" }
          : {
              jsonrpc: "2.0",
              id: 2,
              method: "tools/call",
              params: {
                name: "deb8_run_debate",
                arguments: { mint: PRESET_ASSETS[0].mint },
              },
            };
      const res = await fetch("/api/mcp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      setMcpOutput(JSON.stringify(json, null, 2));
    } finally {
      setMcpRunning(false);
    }
  };

  const citationById = (id: string) =>
    session?.evidence.citations.find((c) => c.id === id);

  return (
    <div className="deb8-shell flex min-h-screen flex-col overflow-x-hidden bg-[#F5F6F8] text-slate-900 transition-colors duration-200">
      {/* Sleek Glass Editorial Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex shrink-0 items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/icon.svg"
              alt="deb8"
              className="size-9 rounded-xl shadow-xs"
            />
            <div className="leading-tight whitespace-nowrap">
              <span className="block text-base font-black tracking-tight text-slate-950 sm:text-lg">
                deb<span className="text-emerald-600">8</span>
              </span>
              <span className="hidden text-[11px] font-medium text-slate-500 sm:block">
                Solana AI Research Court
              </span>
            </div>
          </div>

          <nav className="hidden items-center gap-1 rounded-full border border-slate-200/90 bg-slate-100/80 p-1 md:flex">
            {[
              { id: "court" as const, label: "Courtroom", icon: Gavel },
              { id: "scout" as const, label: "Auto Scout", icon: Radar },
              { id: "wallet" as const, label: "Smart Money", icon: Wallet },
              { id: "mcp" as const, label: "MCP API", icon: Terminal },
            ].map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setTab(item.id);
                    if (item.id === "scout" && scoutSessions.length === 0) {
                      runAutonomousScout();
                    }
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap transition ${
                    active
                      ? "bg-slate-950 text-white shadow-xs"
                      : "text-slate-600 hover:bg-white/80 hover:text-slate-950"
                  }`}
                >
                  <Icon className="size-3.5" />
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              title={
                theme === "dark"
                  ? "Switch to Light Mode"
                  : "Switch to Dark Mode"
              }
              aria-label="Toggle light and dark mode"
              className="inline-flex size-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-2xs transition hover:bg-slate-50 hover:text-slate-950"
            >
              {theme === "dark" ? (
                <Sun className="size-4 text-amber-400" />
              ) : (
                <Moon className="size-4 text-slate-700" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setTourOpen(true)}
              title="Platform Guide & Tour"
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50 hover:text-slate-950"
            >
              <HelpCircle className="size-3.5 text-emerald-600" />
              <span className="hidden sm:inline">How it Works</span>
            </button>
            <div className="deb8-wallet shrink-0">
              <WalletMultiButton />
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-9">
        {/* ================= COURTROOM TAB ================= */}
        {tab === "court" && (
          <div className="space-y-7">
            {/* Sleek Executive Command Hero */}
            <section className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-[0_2px_16px_rgba(15,23,42,0.04)] sm:p-8">
              <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
                <div className="max-w-2xl">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-bold text-emerald-800">
                    <span className="size-1.5 rounded-full bg-emerald-500" />
                    Live CoinGecko Analyst API · Solana Devnet Verdicts
                  </span>
                  <h1 className="mt-3 text-2xl font-black tracking-tight text-slate-950 sm:text-3xl">
                    Don&apos;t trust one AI. Put every Solana token on trial.
                  </h1>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-500">
                    Bull, Bear, Risk, and Quant agents debate live on-chain
                    data, rebut each other, and let an impartial Judge rule{" "}
                    <span className="font-semibold text-slate-800">
                      BUY, WATCH, or AVOID
                    </span>
                    .
                  </p>
                </div>
                {session && (
                  <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 font-mono text-[11px] text-slate-500">
                    <Activity className="size-3.5 text-emerald-600" />
                    {session.evidence.dataSource}
                  </span>
                )}
              </div>

              {/* Clean Rounded-Full Command Search Bar */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  runDebate(mintInput);
                }}
                className="mt-5 flex flex-col gap-2.5 sm:flex-row"
              >
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={mintInput}
                    onChange={(e) => setMintInput(e.target.value)}
                    placeholder="Paste any Solana token mint address…"
                    className="w-full rounded-full border border-slate-200 bg-slate-50/80 py-3 pr-4 pl-11 font-mono text-xs text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-4 focus:ring-emerald-500/10"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-slate-950 px-6 py-3 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-50"
                >
                  <Gavel className="size-3.5 text-emerald-400" />
                  {loading ? "Convening Court…" : "Convene Court"}
                </button>
              </form>

              {/* Preset Pills + Collapsible Panel Config Toggle */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-medium text-slate-400">
                    Try:
                  </span>
                  {PRESET_ASSETS.map((p) => (
                    <button
                      key={p.mint}
                      type="button"
                      onClick={() => {
                        setMintInput(p.mint);
                        runDebate(p.mint);
                      }}
                      className={`rounded-full px-3 py-1 text-xs font-bold transition ${
                        mintInput === p.mint
                          ? "bg-slate-950 text-white shadow-2xs"
                          : "border border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setShowPanelConfig((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                >
                  <span>
                    Panel: {selectedAgents.length} Agents
                    {humanRole !== "none" ? ` · Human ${humanRole.toUpperCase()}` : ""}
                  </span>
                  <span className="text-[10px] text-slate-400">
                    {showPanelConfig ? "▲" : "▼"}
                  </span>
                </button>
              </div>

              {/* Collapsible User-Configurable Agent Panel + Human Counsel */}
              {showPanelConfig && (
                <div className="mt-4 flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/80 p-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-semibold text-slate-500">
                      Panel Agents:
                    </span>
                    {(
                      [
                        { id: "bull", label: "Bull" },
                        { id: "bear", label: "Bear" },
                        { id: "risk", label: "Risk" },
                        { id: "quant", label: "Quant" },
                      ] as const
                    ).map((ag) => {
                      const active = selectedAgents.includes(ag.id);
                      return (
                        <button
                          key={ag.id}
                          type="button"
                          onClick={() => {
                            setSelectedAgents((prev) => {
                              if (prev.includes(ag.id)) {
                                return prev.length > 1
                                  ? prev.filter((x) => x !== ag.id)
                                  : prev;
                              }
                              return [...prev, ag.id];
                            });
                          }}
                          className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                            active
                              ? "border-slate-900 bg-slate-900 text-white"
                              : "border-slate-200 bg-white text-slate-500 hover:bg-slate-50"
                          }`}
                        >
                          {active ? "✓ " : "+ "}
                          {ag.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-slate-500">
                      Your Role:
                    </span>
                    <div className="inline-flex rounded-full border border-slate-200 bg-white p-0.5 text-xs font-semibold">
                      {(
                        [
                          { id: "none", label: "Observer" },
                          { id: "bull", label: "Argue Bull" },
                          { id: "bear", label: "Argue Bear" },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setHumanRole(opt.id)}
                          className={`rounded-full px-3 py-1 transition ${
                            humanRole === opt.id
                              ? "bg-slate-900 text-white"
                              : "text-slate-600 hover:text-slate-900"
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {humanRole !== "none" && (
                <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    value={humanThesis}
                    onChange={(e) => setHumanThesis(e.target.value)}
                    placeholder={`Enter your ${humanRole.toUpperCase()} thesis for the Judge to weigh against live CoinGecko data…`}
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs text-slate-900 outline-none focus:border-slate-900"
                  />
                  <button
                    type="button"
                    onClick={() => runDebate(mintInput)}
                    className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    Submit to Court
                  </button>
                </div>
              )}
            </section>

            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
                {error}
              </div>
            )}

            {loading && (
              <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
                <p className="font-mono text-xs font-semibold text-slate-500">
                  1. Fetching CoinGecko On-Chain Evidence → 2. Bull vs Bear
                  Arguments → 3. Risk Audit → 4. Judge Ruling…
                </p>
                <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="h-44 animate-pulse rounded-lg bg-slate-100" />
                  <div className="h-44 animate-pulse rounded-lg bg-slate-100" />
                </div>
              </div>
            )}

            {!loading && session && (
              <div className="space-y-6">
                {/* EXECUTIVE JUDGE VERDICT BENCH */}
                <section className="overflow-hidden rounded-3xl border border-slate-800 bg-[#090D16] p-6 text-white shadow-[0_12px_36px_rgba(9,13,22,0.16)] sm:p-7">
                  <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
                    <div className="flex-1 space-y-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1 font-mono text-[11px] font-semibold text-slate-200">
                          <Gavel className="size-3 text-emerald-400" />
                          JUDGE RULING
                        </span>
                        <span
                          className={`rounded-full px-3 py-1 font-mono text-xs font-black ${
                            session.judge.verdict === "BUY"
                              ? "bg-emerald-500 text-slate-950"
                              : session.judge.verdict === "WATCH"
                              ? "bg-amber-400 text-slate-950"
                              : "bg-rose-500 text-white"
                          }`}
                        >
                          {session.judge.verdict} · {session.judge.conviction}%
                          CONVICTION
                        </span>
                        <span
                          className={`rounded-full border px-2.5 py-1 font-mono text-[11px] font-semibold ${
                            session.judge.riskClearance === "PASS"
                              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                              : session.judge.riskClearance === "CAUTION"
                              ? "border-amber-400/40 bg-amber-400/10 text-amber-300"
                              : "border-rose-500/40 bg-rose-500/10 text-rose-300"
                          }`}
                        >
                          RISK: {session.judge.riskClearance}
                        </span>
                      </div>

                      <h2 className="text-2xl font-black tracking-tight text-white">
                        {session.judge.headline}
                      </h2>
                      <p className="max-w-3xl text-sm leading-relaxed text-slate-300">
                        {session.judge.rationale}
                      </p>

                      {/* Conviction Meter + 4 Live Telemetry Tiles */}
                      <div className="pt-1">
                        <div className="flex items-center justify-between text-[11px] font-semibold text-slate-400">
                          <span>Judge Conviction Meter</span>
                          <span className="font-mono text-white">
                            {session.judge.conviction} / 100
                          </span>
                        </div>
                        <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-white/10">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${
                              session.judge.verdict === "BUY"
                                ? "bg-emerald-500"
                                : session.judge.verdict === "WATCH"
                                ? "bg-amber-400"
                                : "bg-rose-500"
                            }`}
                            style={{ width: `${session.judge.conviction}%` }}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5 pt-2 sm:grid-cols-4">
                        <div className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2">
                          <p className="text-[10px] font-semibold text-slate-400 uppercase">
                            Spot Price
                          </p>
                          <p className="mt-0.5 font-mono text-sm font-bold text-white">
                            {fmtUsd(session.evidence.priceUsd)}
                          </p>
                        </div>
                        <div className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2">
                          <p className="text-[10px] font-semibold text-slate-400 uppercase">
                            Pool Liquidity
                          </p>
                          <p className="mt-0.5 font-mono text-sm font-bold text-white">
                            {fmtUsd(session.evidence.liquidityUsd)}
                          </p>
                        </div>
                        <div className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2">
                          <p className="text-[10px] font-semibold text-slate-400 uppercase">
                            24h Volume
                          </p>
                          <p className="mt-0.5 font-mono text-sm font-bold text-white">
                            {fmtUsd(session.evidence.volume24hUsd)}
                          </p>
                        </div>
                        <div className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2">
                          <p className="text-[10px] font-semibold text-slate-400 uppercase">
                            Buy/Sell Flow
                          </p>
                          <p className="mt-0.5 font-mono text-sm font-bold text-emerald-300">
                            {session.evidence.buySellRatio}x
                          </p>
                        </div>
                      </div>

                      {session.judge.struckClaims.length > 0 && (
                        <div className="rounded-xl border border-amber-400/20 bg-amber-400/5 px-3.5 py-2.5 text-xs text-slate-300">
                          <strong className="text-amber-300">
                            Judge Struck Weak Claims:
                          </strong>{" "}
                          {session.judge.struckClaims[0]}
                        </div>
                      )}
                    </div>

                    {/* Right: On-Chain Accountability & Execution */}
                    <div className="flex shrink-0 flex-col gap-2.5 lg:w-72">
                      <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-3.5 font-mono text-[11px] text-slate-300">
                        <div className="flex justify-between">
                          <span className="text-slate-400">Asset</span>
                          <span className="font-bold text-white">
                            {session.evidence.symbol}
                          </span>
                        </div>
                        <div className="mt-1.5 flex justify-between">
                          <span className="text-slate-400">SHA-256 Proof</span>
                          <span>
                            {session.evidence.evidenceHash.slice(0, 14)}…
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={!publicKey || committing || Boolean(verdictTx)}
                        onClick={handleCommitVerdictOnChain}
                        className="inline-flex items-center justify-center gap-1.5 rounded-full bg-white px-4 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-slate-100 disabled:opacity-50"
                      >
                        <ShieldCheck className="size-4 text-emerald-600" />
                        {verdictTx
                          ? "Verdict Committed On-Chain"
                          : committing
                          ? "Signing Solana Tx…"
                          : publicKey
                          ? "Commit Verdict On-Chain"
                          : "Connect Wallet to Log On-Chain"}
                      </button>

                      {verdictTx && (
                        <a
                          href={`https://solscan.io/tx/${verdictTx}?cluster=devnet`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center gap-1 text-xs font-medium text-emerald-400 underline"
                        >
                          View Anchor PDA Tx on Solscan Devnet{" "}
                          <ExternalLink className="size-3" />
                        </a>
                      )}
                      <p className="text-center font-mono text-[10px] text-slate-400">
                        Anchor Program: {DEB8_PROGRAM_ID.toBase58().slice(0, 6)}…
                        {DEB8_PROGRAM_ID.toBase58().slice(-4)} (Devnet)
                      </p>
                      {verdictErr && (
                        <p className="text-[11px] text-rose-400">{verdictErr}</p>
                      )}
                    </div>
                  </div>
                </section>

                {/* BULL VS BEAR SIDE-BY-SIDE DEBATE */}
                <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  {/* BULL AGENT */}
                  <div className="rounded-xl border border-emerald-200 bg-white p-5">
                    <div className="flex items-center justify-between border-b border-emerald-100 pb-3">
                      <div className="flex items-center gap-2">
                        <span className="flex size-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                          <TrendingUp className="size-4" />
                        </span>
                        <div>
                          <h3 className="text-sm font-bold text-slate-950">
                            {session.bull.name}
                          </h3>
                          <p className="text-xs text-emerald-700">
                            {session.bull.stance}
                          </p>
                        </div>
                      </div>
                      <span className="rounded-md bg-emerald-50 px-2.5 py-1 font-mono text-xs font-bold text-emerald-800">
                        {session.bull.score}/100
                      </span>
                    </div>

                    <p className="mt-3 text-sm text-slate-700">
                      {session.bull.summary}
                    </p>

                    <ul className="mt-4 space-y-3">
                      {session.bull.claims.map((claim, idx) => (
                        <li
                          key={idx}
                          className="rounded-lg border border-slate-100 bg-slate-50/70 p-3 text-xs leading-relaxed text-slate-800"
                        >
                          <p>{claim.point}</p>
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {claim.citationIds.map((cid) => {
                              const c = citationById(cid);
                              if (!c) return null;
                              return (
                                <button
                                  key={cid}
                                  type="button"
                                  onClick={() => setHighlightedCitation(cid)}
                                  className="rounded border border-emerald-200 bg-white px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-800 hover:bg-emerald-50"
                                >
                                  [CG: {c.label} {c.value}]
                                </button>
                              );
                            })}
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* BEAR AGENT */}
                  <div className="rounded-xl border border-rose-200 bg-white p-5">
                    <div className="flex items-center justify-between border-b border-rose-100 pb-3">
                      <div className="flex items-center gap-2">
                        <span className="flex size-8 items-center justify-center rounded-lg bg-rose-50 text-rose-700">
                          <TrendingDown className="size-4" />
                        </span>
                        <div>
                          <h3 className="text-sm font-bold text-slate-950">
                            {session.bear.name}
                          </h3>
                          <p className="text-xs text-rose-700">
                            {session.bear.stance}
                          </p>
                        </div>
                      </div>
                      <span className="rounded-md bg-rose-50 px-2.5 py-1 font-mono text-xs font-bold text-rose-800">
                        {session.bear.score}/100
                      </span>
                    </div>

                    <p className="mt-3 text-sm text-slate-700">
                      {session.bear.summary}
                    </p>

                    <ul className="mt-4 space-y-3">
                      {session.bear.claims.map((claim, idx) => (
                        <li
                          key={idx}
                          className="rounded-lg border border-slate-100 bg-slate-50/70 p-3 text-xs leading-relaxed text-slate-800"
                        >
                          <p>{claim.point}</p>
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {claim.citationIds.map((cid) => {
                              const c = citationById(cid);
                              if (!c) return null;
                              return (
                                <button
                                  key={cid}
                                  type="button"
                                  onClick={() => setHighlightedCitation(cid)}
                                  className="rounded border border-rose-200 bg-white px-2 py-0.5 font-mono text-[10px] font-semibold text-rose-800 hover:bg-rose-50"
                                >
                                  [CG: {c.label} {c.value}]
                                </button>
                              );
                            })}
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                </section>

                {/* RISK & ON-CHAIN AGENT + SAFETY-GATED JUPITER EXECUTION */}
                <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                  <div className="rounded-xl border border-amber-200 bg-white p-5 lg:col-span-7">
                    <div className="flex items-center justify-between border-b border-amber-100 pb-3">
                      <div className="flex items-center gap-2">
                        <span className="flex size-8 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
                          <ShieldAlert className="size-4" />
                        </span>
                        <div>
                          <h3 className="text-sm font-bold text-slate-950">
                            {session.risk.name}
                          </h3>
                          <p className="text-xs text-amber-700">
                            {session.risk.stance}
                          </p>
                        </div>
                      </div>
                      <span className="rounded-md bg-amber-50 px-2.5 py-1 font-mono text-xs font-bold text-amber-900">
                        Safety {session.risk.score}/100
                      </span>
                    </div>

                    <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {session.risk.claims.map((c, idx) => (
                        <div
                          key={idx}
                          className="rounded-lg border border-slate-100 bg-slate-50/70 p-3 text-xs text-slate-800"
                        >
                          {c.point}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Auto-Pilot Conditional Execution & Take-Profit Agent */}
                  <AutoPilotPanel session={session} />
                </section>

                {/* ROUND 2: CROSS-AGENT REBUTTALS & DECISIVE RULING */}
                {session.rebuttals && (
                  <section className="rounded-xl border border-slate-200 bg-white p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Gavel className="size-4 text-emerald-700" />
                        <h3 className="text-sm font-bold text-slate-950">
                          Round 2 · Cross-Agent Rebuttals
                        </h3>
                      </div>
                      <span className="rounded-md bg-slate-900 px-2.5 py-0.5 font-mono text-[11px] font-bold text-emerald-400 uppercase">
                        Prevailing: {session.rebuttals.winningArgument}
                      </span>
                    </div>

                    <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                      <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-3.5 text-xs leading-relaxed text-slate-800">
                        <p className="mb-1 font-bold text-emerald-800">
                          Bull Rebuttal to Bear
                        </p>
                        {session.rebuttals.bullRebutsBear}
                      </div>
                      <div className="rounded-lg border border-rose-200 bg-rose-50/50 p-3.5 text-xs leading-relaxed text-slate-800">
                        <p className="mb-1 font-bold text-rose-800">
                          Bear Rebuttal to Bull
                        </p>
                        {session.rebuttals.bearRebutsBull}
                      </div>
                    </div>

                    <p className="mt-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700">
                      <strong className="text-slate-950">
                        Judge&apos;s Decisive Factor:
                      </strong>{" "}
                      {session.rebuttals.decisiveFactor}
                    </p>
                  </section>
                )}

                {/* INTERACTIVE CROSS-EXAMINATION */}
                <section className="rounded-xl border border-slate-200 bg-white p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <MessageSquare className="size-4 text-slate-700" />
                      <h3 className="text-sm font-bold text-slate-950">
                        Cross-Examine an Agent
                      </h3>
                    </div>
                    <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs font-semibold">
                      {(["bull", "bear", "risk", "quant"] as const).map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setTargetRole(r)}
                          className={`rounded-md px-3 py-1 capitalize ${
                            targetRole === r
                              ? "bg-slate-900 text-white"
                              : "text-slate-600 hover:text-slate-900"
                          }`}
                        >
                          {r}
                        </button>
                      ))}
                    </div>
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleCrossExamine();
                    }}
                    className="mt-3 flex flex-col gap-2 sm:flex-row"
                  >
                    <input
                      type="text"
                      value={question}
                      onChange={(e) => setQuestion(e.target.value)}
                      placeholder={`Challenge the ${targetRole} agent (e.g. "Is whale concentration or slippage a threat?")`}
                      className="flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-900 outline-none focus:border-slate-900 focus:bg-white"
                    />
                    <button
                      type="submit"
                      disabled={asking || !question.trim()}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                    >
                      <Send className="size-3.5" />
                      Ask
                    </button>
                  </form>

                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {[
                      "Is slippage or liquidity a threat?",
                      "Are whales or freeze authority risky?",
                      "Why shouldn't I buy this dip?",
                    ].map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => handleCrossExamine(prompt)}
                        className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>

                  {crossExamErr && (
                    <p className="mt-2 text-xs font-medium text-rose-600">
                      {crossExamErr}
                    </p>
                  )}

                  {crossExams.length > 0 && (
                    <div className="mt-4 space-y-2.5">
                      {crossExams.map((cx) => (
                        <div
                          key={cx.id}
                          className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs"
                        >
                          <p className="font-semibold text-slate-500">
                            You → <span className="uppercase">{cx.role}</span>:{" "}
                            &ldquo;{cx.question}&rdquo;
                          </p>
                          <p className="mt-1.5 leading-relaxed text-slate-900">
                            {cx.answer}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* QUANT AGENT + ON-CHAIN VERDICT REGISTRY */}
                <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                  {session.activeAgents.includes("quant") && session.quant && (
                    <div className="rounded-xl border border-sky-200 bg-white p-5 lg:col-span-6">
                      <div className="flex items-center justify-between border-b border-sky-100 pb-3">
                        <div className="flex items-center gap-2">
                          <span className="flex size-8 items-center justify-center rounded-lg bg-sky-50 text-sky-700">
                            <Activity className="size-4" />
                          </span>
                          <div>
                            <h3 className="text-sm font-bold text-slate-950">
                              {session.quant.name}
                            </h3>
                            <p className="text-xs text-sky-700">
                              {session.quant.stance}
                            </p>
                          </div>
                        </div>
                        <span className="rounded-md bg-sky-50 px-2.5 py-1 font-mono text-xs font-bold text-sky-900">
                          {session.quant.score}/100
                        </span>
                      </div>
                      <p className="mt-3 text-xs text-slate-700">
                        {session.quant.summary}
                      </p>
                      <ul className="mt-3 space-y-2">
                        {session.quant.claims.map((c, idx) => (
                          <li
                            key={idx}
                            className="rounded-lg border border-slate-100 bg-slate-50/70 p-2.5 text-xs text-slate-800"
                          >
                            {c.point}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Real On-Chain Devnet Verdict Track Record */}
                  <div
                    className={`rounded-xl border border-slate-200 bg-white p-5 ${
                      session.activeAgents.includes("quant")
                        ? "lg:col-span-6"
                        : "lg:col-span-12"
                    }`}
                  >
                    <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                      <div>
                        <h3 className="text-sm font-bold text-slate-950">
                          On-Chain Verdict Accountability Log
                        </h3>
                        <p className="font-mono text-[11px] text-slate-500">
                          Live Devnet PDAs · {onChainVerdicts.length} committed
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={loadOnChainVerdicts}
                        className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                      >
                        Refresh
                      </button>
                    </div>

                    {onChainVerdicts.length === 0 ? (
                      <p className="py-6 text-center text-xs text-slate-500">
                        No verdicts committed to the Devnet registry yet.
                        Connect a Devnet wallet and click{" "}
                        <strong>Commit Verdict On-Chain</strong> above to record
                        the first immutable AI call!
                      </p>
                    ) : (
                      <div className="mt-3 max-h-56 divide-y divide-slate-100 overflow-y-auto">
                        {onChainVerdicts.map((rec) => (
                          <div
                            key={rec.pda}
                            className="flex items-center justify-between gap-2 py-2 text-xs"
                          >
                            <div>
                              <span className="font-mono font-bold text-slate-900">
                                {rec.symbol}
                              </span>{" "}
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold">
                                {rec.verdict} {rec.conviction}%
                              </span>{" "}
                              {typeof rec.pnlSinceCallPct === "number" && (
                                <span
                                  className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                                    rec.pnlSinceCallPct >= 0
                                      ? "bg-emerald-50 text-emerald-700"
                                      : "bg-rose-50 text-rose-700"
                                  }`}
                                >
                                  {rec.pnlSinceCallPct >= 0 ? "+" : ""}
                                  {rec.pnlSinceCallPct}% live
                                </span>
                              )}
                              <p className="font-mono text-[10px] text-slate-500">
                                Call: {fmtUsd(rec.priceUsdAtCall)}
                                {rec.livePriceUsd
                                  ? ` → Now: ${fmtUsd(rec.livePriceUsd)}`
                                  : ""}{" "}
                                · SHA: {rec.evidenceHash.slice(0, 10)}…
                              </p>
                            </div>
                            <a
                              href={`https://solscan.io/account/${rec.pda}?cluster=devnet`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold text-emerald-700 underline"
                            >
                              PDA <ExternalLink className="size-3" />
                            </a>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </section>

                {/* EVIDENCE LEDGER (RAW COINGECKO CITATIONS) */}
                <section className="rounded-xl border border-slate-200 bg-white p-5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-slate-950">
                      Grounded CoinGecko Evidence Ledger
                    </h3>
                    <span className="font-mono text-[11px] text-slate-400">
                      Data by CoinGecko API
                    </span>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
                    {session.evidence.citations.map((c) => (
                      <div
                        key={c.id}
                        className={`rounded-lg border p-2.5 font-mono text-[11px] transition ${
                          highlightedCitation === c.id
                            ? "border-slate-900 bg-slate-900 text-white"
                            : "border-slate-200 bg-slate-50 text-slate-800"
                        }`}
                      >
                        <p
                          className={`text-[10px] ${
                            highlightedCitation === c.id
                              ? "text-slate-300"
                              : "text-slate-500"
                          }`}
                        >
                          {c.label}
                        </p>
                        <p className="mt-0.5 font-bold">{c.value}</p>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            )}
          </div>
        )}

        {/* ================= AUTONOMOUS SCOUT TAB ================= */}
        {tab === "scout" && (
          <div className="space-y-5">
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-xl font-bold text-slate-950">
                    Autonomous Solana Pool Scout
                  </h1>
                  <p className="mt-0.5 text-sm text-slate-600">
                    Independently scans live trending Solana DEX pools via
                    CoinGecko API and runs full 4-agent debates without human
                    prompting.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={scouting}
                  onClick={runAutonomousScout}
                  className="inline-flex items-center gap-2 rounded-lg bg-slate-950 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  <RefreshCw
                    className={`size-3.5 ${scouting ? "animate-spin" : ""}`}
                  />
                  {scouting ? "Scouting Live Pools…" : "Run Autonomous Scan"}
                </button>
              </div>
              {scoutedAt && (
                <p className="mt-2 font-mono text-[11px] text-slate-400">
                  Last autonomous sweep: {new Date(scoutedAt).toLocaleTimeString()}
                </p>
              )}
            </section>

            {scouting ? (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div className="h-56 animate-pulse rounded-xl bg-white" />
                <div className="h-56 animate-pulse rounded-xl bg-white" />
                <div className="h-56 animate-pulse rounded-xl bg-white" />
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                {scoutSessions.map((s) => (
                  <div
                    key={s.id}
                    className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-sm font-bold text-slate-950">
                          {s.evidence.symbol}
                        </span>
                        <span
                          className={`rounded px-2 py-0.5 font-mono text-[11px] font-bold ${
                            s.judge.verdict === "BUY"
                              ? "bg-emerald-100 text-emerald-800"
                              : s.judge.verdict === "WATCH"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-rose-100 text-rose-800"
                          }`}
                        >
                          {s.judge.verdict} · {s.judge.conviction}%
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        {s.evidence.name} · {fmtUsd(s.evidence.priceUsd)}
                      </p>
                      <p className="mt-3 text-xs leading-relaxed text-slate-700">
                        {s.judge.rationale}
                      </p>
                      <div className="mt-3 flex justify-between border-t border-slate-100 pt-2.5 font-mono text-[11px]">
                        <span className="text-emerald-700">
                          Bull {s.bull.score}
                        </span>
                        <span className="text-rose-700">
                          Bear {s.bear.score}
                        </span>
                        <span className="text-amber-700">
                          Risk {s.judge.riskClearance}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setSession(s);
                        setMintInput(s.evidence.mint);
                        setTab("court");
                      }}
                      className="mt-4 w-full rounded-lg border border-slate-200 bg-slate-50 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                    >
                      Open Full Courtroom Debate →
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ================= SMART MONEY TAB ================= */}
        {tab === "wallet" && (
          <SmartMoneyTab
            onDebateMint={(mint) => {
              setMintInput(mint);
              setTab("court");
              runDebate(mint);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          />
        )}

        {/* ================= MCP SERVER TAB ================= */}
        {tab === "mcp" && (
          <div className="space-y-5">
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <h1 className="text-xl font-bold text-slate-950">
                deb8 MCP Server (JSON-RPC 2.0)
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                Plug <strong className="text-slate-900">deb8</strong> directly
                into Claude Code, Cursor, or any autonomous Solana trading agent
                so it runs a grounded Bull vs Bear vs Risk debate before
                allocating capital.
              </p>

              <div className="mt-4 rounded-lg bg-slate-950 p-4 font-mono text-xs text-slate-200">
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span>Claude Code CLI Setup</span>
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(
                        `claude mcp add --transport http deb8 ${window.location.origin}/api/mcp`
                      );
                      setCopiedMcp(true);
                      setTimeout(() => setCopiedMcp(false), 2000);
                    }}
                    className="inline-flex items-center gap-1 text-emerald-400 hover:underline"
                  >
                    {copiedMcp ? (
                      <Check className="size-3" />
                    ) : (
                      <Copy className="size-3" />
                    )}
                    {copiedMcp ? "Copied" : "Copy"}
                  </button>
                </div>
                <pre className="mt-2 overflow-x-auto text-emerald-300">
                  claude mcp add --transport http deb8{" "}
                  {typeof window !== "undefined"
                    ? `${window.location.origin}/api/mcp`
                    : "https://your-deb8-url.vercel.app/api/mcp"}
                </pre>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={mcpRunning}
                  onClick={() => testMcpCall("tools/list")}
                  className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  Test MCP: tools/list
                </button>
                <button
                  type="button"
                  disabled={mcpRunning}
                  onClick={() => testMcpCall("tools/call")}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-50 disabled:opacity-50"
                >
                  Test MCP: deb8_run_debate(JUP)
                </button>
              </div>

              {mcpOutput && (
                <pre className="mt-4 max-h-96 overflow-auto rounded-lg border border-slate-200 bg-slate-50 p-4 font-mono text-[11px] text-slate-800">
                  {mcpOutput}
                </pre>
              )}
            </section>
          </div>
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white pt-4 pb-24 md:py-4">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 text-xs text-slate-500 sm:px-6">
          <span>
            <strong className="font-semibold text-slate-900">deb8</strong> ·
            Long Tail AI Agents Hackathon on Solana
          </span>
          <a
            href="https://www.coingecko.com/en/api"
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-emerald-700 hover:underline"
          >
            Market &amp; onchain data by CoinGecko API
          </a>
        </div>
      </footer>

      {/* Fixed Bottom Mobile Tab Bar */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 gap-1 border-t border-slate-200 bg-white/95 px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-md md:hidden"
      >
        {[
          { id: "court" as const, label: "Courtroom", icon: Gavel },
          { id: "scout" as const, label: "Auto Scout", icon: Radar },
          { id: "wallet" as const, label: "Smart Money", icon: Wallet },
          { id: "mcp" as const, label: "MCP API", icon: Terminal },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id);
                if (item.id === "scout" && scoutSessions.length === 0) {
                  runAutonomousScout();
                }
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              className={`flex flex-col items-center justify-center gap-0.5 rounded-lg py-1.5 text-[11px] font-semibold transition active:scale-95 ${
                active
                  ? "bg-slate-900 text-white"
                  : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              <Icon className="size-4" />
              {item.label}
            </button>
          );
        })}
      </nav>
      <DemoTourModal
        open={tourOpen}
        onClose={closeTour}
        onNavigateTab={(nextTab) => {
          setTab(nextTab);
          if (nextTab === "scout" && scoutSessions.length === 0) {
            runAutonomousScout();
          }
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
      />
    </div>
  );
}
