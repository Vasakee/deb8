"use client";

import React, { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  CheckCircle2,
  Gavel,
  MessageSquare,
  Radar,
  ShieldCheck,
  Terminal,
  X,
} from "lucide-react";

type TabId = "court" | "scout" | "mcp";

interface DemoTourModalProps {
  open: boolean;
  onClose: () => void;
  onNavigateTab: (tab: TabId) => void;
}

interface AgentRoleCard {
  name: string;
  tag: string;
  summary: string;
  badgeClass: string;
}

interface TourStep {
  badge: string;
  title: string;
  description: string;
  highlights: string[];
  agentCards?: AgentRoleCard[];
  icon: React.ComponentType<{ className?: string }>;
  targetTab: TabId;
  targetLabel: string;
}

const TOUR_STEPS: TourStep[] = [
  {
    badge: "Step 1 of 6 · Courtroom",
    title: "Convene Your Adversarial AI Panel",
    description:
      "Pick any Solana token (JUP, BONK, PYTH, or paste any mint address) and choose which agents argue the case — or step in as Human Counsel with your own thesis.",
    highlights: [
      "Toggle individual agents on or off before running a trial",
      "Every trial pulls fresh market, pool, and holder metrics live from CoinGecko Analyst API",
      "Judge synthesizes all arguments into a clear BUY, WATCH, or AVOID verdict with confidence score",
    ],
    icon: Gavel,
    targetTab: "court",
    targetLabel: "Open Courtroom",
  },
  {
    badge: "Step 2 of 6 · The Panel",
    title: "Meet the Agents & Their Roles",
    description:
      "Each agent investigates the exact same live CoinGecko dataset from a strict, opposing mandate so you never get one-sided hype:",
    highlights: [
      "Presiding Judge weighs all cited briefs impartially to issue the final BUY, WATCH, or AVOID ruling.",
    ],
    agentCards: [
      {
        name: "Bull Counsel",
        tag: "Upside",
        summary:
          "Argues the strongest growth case — momentum, buy-side demand, volume expansion, and market catalysts.",
        badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-800",
      },
      {
        name: "Bear Counsel",
        tag: "Downside",
        summary:
          "Stress-tests every weakness — overextension, sell pressure, drawdowns, and fading liquidity.",
        badgeClass: "border-rose-200 bg-rose-50 text-rose-800",
      },
      {
        name: "Risk Officer",
        tag: "Safety",
        summary:
          "Audits structural hazards — pool age, thin liquidity, slippage risk, and top-10 whale concentration.",
        badgeClass: "border-amber-200 bg-amber-50 text-amber-800",
      },
      {
        name: "Quant Analyst",
        tag: "Metrics",
        summary:
          "Evaluates pure numbers — volume-to-liquidity ratio, 24h buy/sell order flow, volatility, and FDV discipline.",
        badgeClass: "border-sky-200 bg-sky-50 text-sky-800",
      },
    ],
    icon: Bot,
    targetTab: "court",
    targetLabel: "Configure Panel",
  },
  {
    badge: "Step 3 of 6 · Evidence & Q&A",
    title: "Verify Live Citations & Cross-Examine Agents",
    description:
      "Zero ungrounded hype. Every agent argument references numbered evidence tags ([C1], [C2]...) pulled directly from live CoinGecko endpoints.",
    highlights: [
      "Click any [C#] citation chip to highlight the exact underlying CoinGecko data point",
      "Ask follow-up questions in Cross-Examination targeting Bull, Bear, or Risk Counsel",
      "Challenge liquidity depth, whale concentration, or momentum shifts in real time",
    ],
    icon: MessageSquare,
    targetTab: "court",
    targetLabel: "Try Cross-Exam",
  },
  {
    badge: "Step 4 of 6 · On-Chain & Auto-Pilot",
    title: "Lock Verdicts On-Chain & Arm 8s Auto-Pilot",
    description:
      "Once the Judge rules, commit the verdict permanently to Solana Devnet — and optionally execute via Jupiter or arm Auto-Pilot to take profits and cut losses automatically.",
    highlights: [
      "Commit Verdict On-Chain writes a verifiable PDA to our deployed Solana Devnet Anchor program",
      "Auto-Pilot polls live CoinGecko prices every 8 seconds against your confidence threshold, TP, and SL",
      "Connect Phantom or Solflare in the top right to sign on-chain verdicts and swaps",
    ],
    icon: ShieldCheck,
    targetTab: "court",
    targetLabel: "See Verdict & Auto-Pilot",
  },
  {
    badge: "Step 5 of 6 · Autonomous Discovery",
    title: "Watch the Autonomous Solana Pool Scout",
    description:
      "Don't know which long-tail token to check next? Autonomous Scout continuously discovers trending and newly launched Solana pools on CoinGecko and runs full courtroom trials automatically.",
    highlights: [
      "Surfaces live BUY, WATCH, and AVOID verdicts across fresh Solana pools",
      "Click any scouted token to open its full courtroom dossier and cross-examine it",
      "Zero manual prompts required — built for continuous long-tail market surveillance",
    ],
    icon: Radar,
    targetTab: "scout",
    targetLabel: "Open Autonomous Scout",
  },
  {
    badge: "Step 6 of 6 · Agent-to-Agent MCP",
    title: "Connect External AI Agents via MCP",
    description:
      "deb8 exposes a live JSON-RPC 2.0 Model Context Protocol (MCP) server at /api/mcp so Claude Desktop, Cursor, or autonomous trading bots can call deb8 as a real-time research court.",
    highlights: [
      "Test tools/list and deb8_run_debate live right inside the MCP Server tab",
      "Copy the ready-to-use MCP endpoint config for Claude Desktop or Cursor in one click",
      "Built for both human researchers and autonomous Solana agents",
    ],
    icon: Terminal,
    targetTab: "mcp",
    targetLabel: "Open MCP Server",
  },
];

export function DemoTourModal({
  open,
  onClose,
  onNavigateTab,
}: DemoTourModalProps) {
  const [stepIdx, setStepIdx] = useState(0);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const step = TOUR_STEPS[stepIdx];
  const Icon = step.icon;
  const isFirst = stepIdx === 0;
  const isLast = stepIdx === TOUR_STEPS.length - 1;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="How to navigate deb8"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Banner */}
        <div className="flex items-center justify-between border-b border-slate-100 bg-slate-950 px-5 py-3.5 text-white">
          <div className="flex items-center gap-2">
            <span className="flex size-7 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-400">
              <Bot className="size-4" />
            </span>
            <div>
              <p className="text-xs font-extrabold tracking-wide text-emerald-400 uppercase">
                Quick Platform Tour
              </p>
              <p className="text-[11px] text-slate-300">{step.badge}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close tour"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Step Progress Bar */}
        <div className="grid grid-cols-6 gap-1 bg-slate-100 px-5 py-2">
          {TOUR_STEPS.map((s, idx) => (
            <button
              key={s.title}
              type="button"
              onClick={() => setStepIdx(idx)}
              aria-label={`Go to step ${idx + 1}`}
              className={`h-1.5 rounded-full transition ${
                idx <= stepIdx ? "bg-emerald-600" : "bg-slate-300 hover:bg-slate-400"
              }`}
            />
          ))}
        </div>

        {/* Body */}
        <div className="max-h-[75vh] overflow-y-auto p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700">
              <Icon className="size-5" />
            </span>
            <div>
              <h2 className="text-lg font-black tracking-tight text-slate-950">
                {step.title}
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-slate-600">
                {step.description}
              </p>
            </div>
          </div>

          {step.agentCards && (
            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {step.agentCards.map((agent) => (
                <div
                  key={agent.name}
                  className="rounded-xl border border-slate-200 bg-white p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-slate-950">
                      {agent.name}
                    </span>
                    <span
                      className={`rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${agent.badgeClass}`}
                    >
                      {agent.tag}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600">
                    {agent.summary}
                  </p>
                </div>
              ))}
            </div>
          )}

          <ul className="mt-4 space-y-2 rounded-xl border border-slate-200 bg-slate-50/80 p-3.5">
            {step.highlights.map((item) => (
              <li
                key={item}
                className="flex items-start gap-2 text-xs leading-relaxed text-slate-700"
              >
                <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-emerald-600" />
                <span>{item}</span>
              </li>
            ))}
          </ul>

          {/* Footer Controls */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => {
                onNavigateTab(step.targetTab);
                onClose();
              }}
              className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100"
            >
              {step.targetLabel} →
            </button>

            <div className="flex items-center gap-2">
              {!isFirst && (
                <button
                  type="button"
                  onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  <ArrowLeft className="size-3.5" />
                  Back
                </button>
              )}

              {isLast ? (
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-bold text-white transition hover:bg-slate-800"
                >
                  Start Using deb8
                  <CheckCircle2 className="size-3.5 text-emerald-400" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    setStepIdx((i) => Math.min(TOUR_STEPS.length - 1, i + 1))
                  }
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-bold text-white transition hover:bg-slate-800"
                >
                  Next
                  <ArrowRight className="size-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
