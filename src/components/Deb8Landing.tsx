"use client";

import React, { useState } from "react";
import {
  ArrowRight,
  Gavel,
  Radar,
  ShieldCheck,
  Terminal,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";

type AppTab = "court" | "scout" | "wallet" | "mcp";

interface Deb8LandingProps {
  onOpenApp: (tab?: AppTab) => void;
}

const AGENT_CARDS = [
  {
    num: 1,
    role: "Bull Counsel",
    shortTitle: "Makes the upside case",
    desc: "Audits pool liquidity depth, 24h DEX volume turnover, and buy-side momentum from live CoinGecko endpoints.",
    bullet: "Finds verifiable growth signals — never ungrounded hype.",
    bg: "bg-[#132A1E]",
    text: "text-white",
    muted: "text-emerald-100/75",
    pill: "bg-[#C8F135] text-[#0B110E]",
    metric: "+86/100 Bull Score",
    icon: TrendingUp,
  },
  {
    num: 2,
    role: "Bear Counsel",
    shortTitle: "Exposes the downside",
    desc: "Stress-tests 24h drawdowns, 7-day downtrends, seller dominance, and thin exit depth before you ape.",
    bullet: "Directly rebuts Bull's strongest claim in Round 2.",
    bg: "bg-[#2C1519]",
    text: "text-white",
    muted: "text-rose-100/75",
    pill: "bg-rose-400 text-slate-950",
    metric: "Order Flow Audit",
    icon: TrendingDown,
  },
  {
    num: 3,
    role: "Risk Officer",
    shortTitle: "Audits hard safety gates",
    desc: "Checks Solana mint & freeze authorities, pool age, and top-10 whale holder concentration.",
    bullet: "Can issue a hard BLOCK veto to stop Auto-Pilot trades.",
    bg: "bg-[#E08A1E]",
    text: "text-[#0B110E]",
    muted: "text-[#0B110E]/80",
    pill: "bg-[#0B110E] text-[#C8F135]",
    metric: "PASS / CAUTION / BLOCK",
    icon: ShieldCheck,
  },
  {
    num: 4,
    role: "Quant Analyst",
    shortTitle: "Runs pure on-chain math",
    desc: "Computes volume-to-liquidity ratios, 14-day OHLCV volatility, and Smart Money wallet PnL.",
    bullet: "Zero emotion — pure statistical edge on Solana.",
    bg: "bg-[#313834]",
    text: "text-white",
    muted: "text-slate-200/75",
    pill: "bg-white text-slate-950",
    metric: "14d Volatility & Flow",
    icon: Radar,
  },
];

const HOW_IT_WORKS = [
  {
    num: 1,
    title: "Pick any Solana token or whale wallet",
    desc: "Paste any SPL mint address, pick a preset like JUP or BONK, or profile a Solana wallet via CoinGecko's new Wallet Data API.",
    previewBadge: "LIVE COINGECKO INGEST",
    previewHeadline: "JUP · $0.2007",
    previewSub: "9 live on-chain citations verified in < 1.2s",
    previewRows: [
      { label: "Top Pool Liquidity", value: "$1.57M", dot: "bg-[#C8F135]" },
      { label: "24h DEX Volume", value: "$2.61M (1.66x)", dot: "bg-emerald-400" },
      { label: "Token Authorities", value: "Verified Safe", dot: "bg-slate-400" },
    ],
    ctaLabel: "Convene Courtroom",
    targetTab: "court" as AppTab,
  },
  {
    num: 2,
    title: "4 agents argue, rebut & face cross-exam",
    desc: "Bull, Bear, Risk, and Quant build cited briefs, rebut each other in Round 2, and answer your direct cross-examination questions.",
    previewBadge: "ROUND 2 · REBUTTAL",
    previewHeadline: "Bull vs. Bear Clash",
    previewSub: "Every number locked to live CoinGecko citations",
    previewRows: [
      { label: "Bull Rebuttal", value: "Deep $1.57M exit liquidity", dot: "bg-[#C8F135]" },
      { label: "Bear Rebuttal", value: "Watch 0.66x buy/sell flow", dot: "bg-rose-400" },
      { label: "Human Counsel", value: "Optional thesis weighed", dot: "bg-amber-400" },
    ],
    ctaLabel: "Try Cross-Examination",
    targetTab: "court" as AppTab,
  },
  {
    num: 3,
    title: "Judge rules & commits on Solana Devnet",
    desc: "An impartial Judge weighs every brief, issues BUY, WATCH, or AVOID with conviction %, and locks a tamper-proof PDA on Solana.",
    previewBadge: "SOLANA DEVNET PDA",
    previewHeadline: "BUY · 84% Conviction",
    previewSub: "Anchor Registry 5WDYno…3muA · Live PnL tracked",
    previewRows: [
      { label: "Risk Clearance", value: "PASS", dot: "bg-[#C8F135]" },
      { label: "Call-Time Price", value: "$0.2007 (Locked)", dot: "bg-emerald-400" },
      { label: "SHA-256 Evidence", value: "Immutable on-chain", dot: "bg-slate-400" },
    ],
    ctaLabel: "Inspect On-Chain Verdicts",
    targetTab: "court" as AppTab,
  },
  {
    num: 4,
    title: "Arm 8s Auto-Pilot or connect via MCP",
    desc: "Set your conviction bar, Take-Profit, and Stop-Loss — Auto-Pilot monitors live CoinGecko prices every 8s with 2-tick confirmation.",
    previewBadge: "8S AUTO-PILOT + MCP",
    previewHeadline: "TP +10% / SL -5%",
    previewSub: "2-tick confirmation · JSON-RPC 2.0 MCP Server live",
    previewRows: [
      { label: "CoinGecko Poll", value: "Every 8 seconds", dot: "bg-[#C8F135]" },
      { label: "Jupiter Execution", value: "Slippage <= 3%", dot: "bg-emerald-400" },
      { label: "MCP Endpoint", value: "3 live agent tools", dot: "bg-sky-400" },
    ],
    ctaLabel: "Explore MCP & Auto-Pilot",
    targetTab: "mcp" as AppTab,
  },
];

export function Deb8Landing({ onOpenApp }: Deb8LandingProps) {
  const [activeCard, setActiveCard] = useState(0);
  const [activeStep, setActiveStep] = useState(0);
  const step = HOW_IT_WORKS[activeStep];

  return (
    <div className="min-h-screen bg-[#0B110E] text-white selection:bg-[#C8F135] selection:text-[#0B110E]">
      {/* Minimalist Editorial Navbar */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0B110E]/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-3.5 sm:px-8">
          <div className="flex items-center gap-2.5">
            <span className="flex items-center gap-1">
              <span className="size-1.5 rounded-full bg-white/40" />
              <span className="size-2 rounded-full bg-white/70" />
              <span className="size-2.5 rounded-full bg-[#C8F135]" />
            </span>
            <span className="text-lg font-black tracking-tight text-white">
              deb<span className="text-[#C8F135]">8</span>
            </span>
          </div>

          <nav className="hidden items-center gap-7 text-xs font-medium text-white/70 md:flex">
            <a href="#the-panel" className="transition hover:text-white">
              The Panel
            </a>
            <a href="#how-it-works" className="transition hover:text-white">
              How it works
            </a>
            <a href="#architecture" className="transition hover:text-white">
              Convergence
            </a>
            <button
              type="button"
              onClick={() => onOpenApp("wallet")}
              className="transition hover:text-[#C8F135]"
            >
              Smart Money
            </button>
          </nav>

          <button
            type="button"
            onClick={() => onOpenApp("court")}
            className="rounded-full border border-white/25 px-4 py-2 text-xs font-semibold text-white transition hover:border-[#C8F135] hover:bg-[#C8F135] hover:text-[#0B110E]"
          >
            Open deb8
          </button>
        </div>
      </header>

      {/* SECTION 1: Dark Obsidian Editorial Hero + Expanding 4-Agent Panel */}
      <section id="the-panel" className="mx-auto max-w-6xl px-5 pt-14 pb-20 sm:px-8 sm:pt-20">
        <div className="max-w-3xl">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3.5 py-1 text-[11px] font-semibold text-[#C8F135]">
            <span className="size-1.5 rounded-full bg-[#C8F135]" />
            Solana × CoinGecko Analyst API · AI Agents Track
          </span>

          <h1 className="mt-5 text-4xl leading-[1.06] font-black tracking-tight text-white sm:text-6xl">
            Don&apos;t trust one AI.
            <span className="block text-white/45">
              Put every Solana token on trial.
            </span>
          </h1>

          <p className="mt-5 max-w-2xl text-base leading-relaxed text-white/65 sm:text-lg">
            Most crypto bots tell you what you want to hear and invent numbers.{" "}
            <strong className="font-semibold text-white">deb8</strong> convenes
            four opposing AI agents over live CoinGecko data, forces Round-2
            rebuttals, and commits the Judge&apos;s verdict permanently on
            Solana.
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onOpenApp("court")}
              className="inline-flex items-center gap-2 rounded-full bg-[#C8F135] px-6 py-3.5 text-sm font-black text-[#0B110E] transition hover:bg-[#d8fa5e]"
            >
              Open Courtroom
              <ArrowRight className="size-4" />
            </button>
            <button
              type="button"
              onClick={() => onOpenApp("wallet")}
              className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/5 px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-white/10"
            >
              <Wallet className="size-4 text-[#C8F135]" />
              Smart Money Profiler
            </button>
            <button
              type="button"
              onClick={() => onOpenApp("mcp")}
              className="inline-flex items-center gap-2 rounded-full border border-white/15 px-5 py-3.5 text-sm font-semibold text-white/80 transition hover:border-white/30 hover:text-white"
            >
              <Terminal className="size-4" />
              MCP Server
            </button>
          </div>
        </div>

        {/* Interactive 4-Column Expanding Agent Cards (Editorial Accordion) */}
        <div className="mt-14 grid grid-cols-1 gap-3.5 lg:flex lg:h-[360px]">
          {AGENT_CARDS.map((card, idx) => {
            const Icon = card.icon;
            const expanded = activeCard === idx;
            return (
              <button
                key={card.role}
                type="button"
                onMouseEnter={() => setActiveCard(idx)}
                onClick={() => setActiveCard(idx)}
                className={`group relative flex flex-col justify-between overflow-hidden rounded-[1.75rem] p-6 text-left transition-all duration-300 ${
                  card.bg
                } ${card.text} ${
                  expanded ? "lg:flex-[2.2]" : "lg:flex-1 opacity-90 hover:opacity-100"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="flex size-8 items-center justify-center rounded-full border border-current/25 text-xs font-bold">
                    {card.num}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-extrabold ${card.pill}`}
                  >
                    <Icon className="size-3" />
                    {card.metric}
                  </span>
                </div>

                <div className="mt-8">
                  <p className="text-xs font-bold tracking-wide uppercase opacity-70">
                    {card.role}
                  </p>
                  <h2 className="mt-1 text-xl leading-tight font-black sm:text-2xl">
                    {card.shortTitle}
                  </h2>

                  <div
                    className={`mt-3 space-y-3 transition-opacity duration-200 ${
                      expanded ? "opacity-100" : "lg:opacity-75"
                    }`}
                  >
                    <p className={`text-xs leading-relaxed sm:text-sm ${card.muted}`}>
                      {card.desc}
                    </p>
                    {expanded && (
                      <p className="border-t border-current/15 pt-3 text-xs font-semibold">
                        → {card.bullet}
                      </p>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* SECTION 2: Warm Off-White Interactive 4-Step Walkthrough */}
      <section id="how-it-works" className="bg-[#F4F3EC] py-20 text-[#0B110E]">
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <div className="mb-10 max-w-xl">
            <p className="text-xs font-bold tracking-widest text-emerald-800 uppercase">
              How deb8 Works
            </p>
            <h2 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">
              From live CoinGecko data to an on-chain Solana ruling.
            </h2>
          </div>

          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
            {/* Left: 4 Interactive Numbered Steps */}
            <div className="space-y-3 lg:col-span-5">
              {HOW_IT_WORKS.map((item, idx) => {
                const isActive = activeStep === idx;
                return (
                  <button
                    key={item.num}
                    type="button"
                    onClick={() => setActiveStep(idx)}
                    className={`relative w-full overflow-hidden rounded-2xl p-4 text-left transition ${
                      isActive
                        ? "bg-white shadow-sm ring-1 ring-black/5"
                        : "hover:bg-black/[0.03]"
                    }`}
                  >
                    <div className="flex items-start gap-3.5">
                      <span
                        className={`flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-black transition ${
                          isActive
                            ? "bg-[#0B110E] text-[#C8F135]"
                            : "bg-black/15 text-black/60"
                        }`}
                      >
                        {item.num}
                      </span>
                      <div>
                        <p
                          className={`text-sm font-bold sm:text-base ${
                            isActive ? "text-[#0B110E]" : "text-black/45"
                          }`}
                        >
                          {item.title}
                        </p>
                        {isActive && (
                          <p className="mt-1.5 text-xs leading-relaxed text-black/65">
                            {item.desc}
                          </p>
                        )}
                      </div>
                    </div>
                    {isActive && (
                      <div className="mt-3 h-1 w-2/3 rounded-full bg-[#C8F135]" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Right: Sleek Dark Dotted Preview Stage */}
            <div className="lg:col-span-7">
              <div
                className="relative flex min-h-[380px] items-center justify-center rounded-[2rem] bg-[#0B110E] p-6 sm:p-10"
                style={{
                  backgroundImage:
                    "radial-gradient(rgba(255,255,255,0.09) 1px, transparent 1px)",
                  backgroundSize: "20px 20px",
                }}
              >
                <div className="w-full max-w-sm rounded-[1.75rem] bg-white p-6 text-[#0B110E] shadow-2xl">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-black/45 uppercase">
                      {step.previewBadge}
                    </span>
                    <span className="rounded-full bg-[#C8F135] px-2.5 py-0.5 text-[10px] font-black text-[#0B110E]">
                      Live
                    </span>
                  </div>

                  <p className="mt-2 text-2xl font-black tracking-tight text-[#0B110E]">
                    {step.previewHeadline}
                  </p>
                  <p className="mt-0.5 text-xs text-black/55">
                    {step.previewSub}
                  </p>

                  <div className="mt-4 space-y-2.5 rounded-2xl bg-[#F4F3EC] p-4">
                    {step.previewRows.map((row) => (
                      <div
                        key={row.label}
                        className="flex items-center justify-between text-xs"
                      >
                        <span className="inline-flex items-center gap-2 text-black/65">
                          <span className={`size-2 rounded-full ${row.dot}`} />
                          {row.label}
                        </span>
                        <span className="font-bold text-[#0B110E]">
                          {row.value}
                        </span>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenApp(step.targetTab)}
                    className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#0B110E] px-5 py-3 text-xs font-bold text-white transition hover:bg-[#19412D]"
                  >
                    {step.ctaLabel}
                    <ArrowRight className="size-3.5 text-[#C8F135]" />
                  </button>
                </div>
              </div>
              <p className="mt-2.5 text-[11px] font-medium text-black/45">
                Market &amp; onchain data by CoinGecko API
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 3: Dark Forest Convergence Stage */}
      <section id="architecture" className="bg-[#0B110E] py-20">
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <div className="grid grid-cols-1 items-end justify-between gap-6 md:grid-cols-12">
            <h2 className="text-3xl leading-tight font-black tracking-tight text-white sm:text-4xl md:col-span-7">
              Every live signal converges.{" "}
              <span className="text-white/45">
                One verifiable Solana verdict.
              </span>
            </h2>
            <p className="text-sm leading-relaxed text-white/60 md:col-span-5">
              Instead of guessing from scattered charts, deb8 funnels live
              CoinGecko pools, wallet PnL, and four adversarial agents into one
              accountable decision.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 rounded-[2rem] border border-white/10 bg-[#112219] p-6 sm:p-8 lg:grid-cols-12">
            {/* Left: Visual Signal Convergence Diagram */}
            <div className="flex flex-col justify-between lg:col-span-6">
              <div className="flex items-center justify-between text-[10px] font-bold tracking-widest text-white/45 uppercase">
                <span>LIVE INPUTS &amp; AGENTS</span>
                <span>FINAL RULING</span>
              </div>

              <div className="my-6 flex items-center justify-between gap-4">
                <div className="space-y-2.5">
                  {[
                    { code: "BULL", label: "Upside Counsel" },
                    { code: "BEAR", label: "Downside Counsel" },
                    { code: "RISK", label: "Solana Safety" },
                    { code: "QUANT", label: "Order Flow Math" },
                    { code: "WALLET", label: "Smart Money PnL" },
                  ].map((node) => (
                    <div key={node.code} className="flex items-center gap-2.5">
                      <span className="flex h-8 w-16 items-center justify-center rounded-full border border-white/15 bg-[#0B110E] font-mono text-[10px] font-bold text-[#C8F135]">
                        {node.code}
                      </span>
                      <span className="text-xs text-white/70">{node.label}</span>
                    </div>
                  ))}
                </div>

                <div className="hidden flex-1 border-t-2 border-dashed border-[#C8F135]/40 sm:block" />

                <div className="flex size-32 shrink-0 flex-col items-center justify-center rounded-full border-2 border-[#C8F135]/60 bg-[#0B110E] text-center shadow-[0_0_40px_rgba(200,241,53,0.12)] sm:size-36">
                  <Gavel className="size-6 text-[#C8F135]" />
                  <span className="mt-1.5 text-sm font-black tracking-tight text-white">
                    JUDGE
                  </span>
                  <span className="text-[10px] font-bold text-[#C8F135]">
                    SOLANA PDA
                  </span>
                </div>
              </div>

              <p className="text-xs text-white/50">
                Deployed live on Solana Devnet · Program{" "}
                <span className="font-mono text-white/80">5WDYno…3muA</span>
              </p>
            </div>

            {/* Right: Live Action Summary Card */}
            <div className="flex flex-col justify-between rounded-[1.5rem] border border-white/10 bg-[#0B110E] p-6 lg:col-span-6">
              <div>
                <p className="text-xs font-semibold text-white/50">
                  Live Production Stack
                </p>
                <p className="mt-2 text-3xl font-black tracking-tight text-white">
                  4 Agents · 3 MCP Tools
                </p>

                {/* Proportional Bar */}
                <div className="mt-4 flex h-2 gap-1.5">
                  <div className="w-1/4 rounded-full bg-[#C8F135]" />
                  <div className="w-1/4 rounded-full bg-white" />
                  <div className="w-1/4 rounded-full bg-emerald-500" />
                  <div className="w-1/4 rounded-full bg-amber-400" />
                </div>

                <div className="mt-5 grid grid-cols-2 gap-4 text-xs">
                  <div>
                    <p className="inline-flex items-center gap-1.5 text-white/55">
                      <span className="size-2 rounded-full bg-[#C8F135]" />
                      Courtroom
                    </p>
                    <p className="mt-0.5 font-bold text-white">
                      Round-2 Rebuttals
                    </p>
                  </div>
                  <div>
                    <p className="inline-flex items-center gap-1.5 text-white/55">
                      <span className="size-2 rounded-full bg-white" />
                      Auto-Pilot
                    </p>
                    <p className="mt-0.5 font-bold text-white">
                      8s CoinGecko TP/SL
                    </p>
                  </div>
                  <div>
                    <p className="inline-flex items-center gap-1.5 text-white/55">
                      <span className="size-2 rounded-full bg-emerald-500" />
                      Smart Money
                    </p>
                    <p className="mt-0.5 font-bold text-white">
                      Solana Wallet PnL
                    </p>
                  </div>
                  <div>
                    <p className="inline-flex items-center gap-1.5 text-white/55">
                      <span className="size-2 rounded-full bg-amber-400" />
                      Devnet PDAs
                    </p>
                    <p className="mt-0.5 font-bold text-white">
                      Live PnL Tracked
                    </p>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onOpenApp("court")}
                className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#C8F135] px-6 py-3.5 text-sm font-black text-[#0B110E] transition hover:bg-[#d8fa5e]"
              >
                Launch Live Courtroom
                <ArrowRight className="size-4" />
              </button>
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-white/10 bg-[#0B110E] py-6">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-5 text-xs text-white/45 sm:px-8">
          <span>
            <strong className="font-bold text-white">deb8</strong> · Adversarial
            AI Research Court on Solana
          </span>
          <a
            href="https://www.coingecko.com/en/api"
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-[#C8F135] hover:underline"
          >
            Market &amp; onchain data by CoinGecko API
          </a>
        </div>
      </footer>
    </div>
  );
}
