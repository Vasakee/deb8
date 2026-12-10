"use client";

import React, { useState } from "react";
import {
  Gavel,
  Search,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { useWallet } from "@solana/wallet-adapter-react";
import type { SolanaWalletIntelligence } from "@/lib/coingecko";
import { fmtUsd } from "@/lib/coingecko";

interface SmartMoneyTabProps {
  onDebateMint: (mint: string) => void;
}

const SAMPLE_PUBLIC_WALLETS = [
  {
    label: "Active Solana Wallet",
    address: "vines1vzrYbzLMRdu58ou5XTby4qAqVRLmqo36NKPTg",
  },
];

export function SmartMoneyTab({ onDebateMint }: SmartMoneyTabProps) {
  const { publicKey } = useWallet();
  const [address, setAddress] = useState(SAMPLE_PUBLIC_WALLETS[0].address);
  const [intel, setIntel] = useState<SolanaWalletIntelligence | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runAnalysis = async (target: string) => {
    const clean = target.trim();
    if (!clean) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/wallet?address=${encodeURIComponent(clean)}`
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Wallet analysis failed");
      setIntel(json as SolanaWalletIntelligence);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to analyze wallet");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                NEW · CoinGecko Solana Wallet API
              </span>
            </div>
            <h1 className="mt-1.5 text-xl font-bold tracking-tight text-slate-950">
              Smart Money &amp; Whale Wallet Profiler
            </h1>
            <p className="mt-0.5 text-sm text-slate-600">
              Audit any Solana wallet&apos;s live holdings, pool liquidity
              discipline, realized/unrealized PnL, and escalate any token
              straight into a 4-agent courtroom trial.
            </p>
          </div>
          {publicKey && (
            <button
              type="button"
              onClick={() => {
                const mine = publicKey.toBase58();
                setAddress(mine);
                runAnalysis(mine);
              }}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
            >
              <Wallet className="size-3.5" />
              Analyze My Wallet
            </button>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            runAnalysis(address);
          }}
          className="mt-4 flex flex-col gap-2 sm:flex-row"
        >
          <input
            type="text"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Paste any Solana wallet address (Base58)…"
            className="flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2.5 font-mono text-xs text-slate-900 outline-none focus:border-emerald-600 focus:bg-white"
          />
          <button
            type="submit"
            disabled={loading || !address.trim()}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-5 py-2.5 text-xs font-bold text-white transition hover:bg-slate-800 disabled:opacity-50"
          >
            <Search className="size-3.5" />
            {loading ? "Profiling…" : "Profile Wallet"}
          </button>
        </form>
      </section>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs font-medium text-rose-700">
          {error}
        </div>
      )}

      {intel && (
        <div className="space-y-5">
          {/* Smart Money Verdict Banner */}
          <div className="rounded-xl border border-slate-200 bg-slate-950 p-5 text-white shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded-md bg-emerald-500/20 px-2.5 py-0.5 text-xs font-extrabold text-emerald-300">
                    {intel.classification}
                  </span>
                  <span className="font-mono text-xs text-slate-400">
                    {intel.address.slice(0, 6)}…{intel.address.slice(-4)}
                  </span>
                </div>
                <p className="mt-2 max-w-2xl text-sm text-slate-200">
                  {intel.summary}
                </p>
              </div>
              <div className="text-left sm:text-right">
                <p className="text-[11px] font-semibold text-slate-400 uppercase">
                  Smart Money Score
                </p>
                <p className="text-3xl font-black text-emerald-400">
                  {intel.smartMoneyScore}
                  <span className="text-sm font-semibold text-slate-400">
                    /100
                  </span>
                </p>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-800 pt-4 sm:grid-cols-4">
              <div>
                <p className="text-[11px] text-slate-400">Tracked Value</p>
                <p className="text-base font-bold text-white">
                  {fmtUsd(intel.totalValueUsd)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-400">Realized PnL</p>
                <p
                  className={`text-base font-bold ${
                    intel.realizedPnlUsd >= 0
                      ? "text-emerald-400"
                      : "text-rose-400"
                  }`}
                >
                  {intel.realizedPnlUsd >= 0 ? "+" : "-"}
                  {fmtUsd(Math.abs(intel.realizedPnlUsd))}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-400">Unrealized PnL</p>
                <p
                  className={`text-base font-bold ${
                    intel.unrealizedPnlUsd >= 0
                      ? "text-emerald-400"
                      : "text-rose-400"
                  }`}
                >
                  {intel.unrealizedPnlUsd >= 0 ? "+" : "-"}
                  {fmtUsd(Math.abs(intel.unrealizedPnlUsd))}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-400">
                  Safe Pool Discipline
                </p>
                <p className="text-base font-bold text-emerald-300">
                  {intel.safeLiquidityPct}%
                </p>
              </div>
            </div>
          </div>

          {/* Holdings with 1-Click Convene Court */}
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-950">
                Top Solana Holdings ({intel.holdings.length} shown of{" "}
                {intel.totalHoldings})
              </h2>
              <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                <ShieldCheck className="size-3.5 text-emerald-600" />
                Live CoinGecko Wallet Data
              </span>
            </div>

            {intel.holdings.length === 0 ? (
              <p className="py-4 text-xs text-slate-500">
                No active Solana holdings found for this address.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {intel.holdings.map((h) => (
                  <div
                    key={h.mint}
                    className="flex flex-wrap items-center justify-between gap-3 py-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-slate-950">
                          {h.symbol}
                        </span>
                        <span className="text-xs text-slate-500">{h.name}</span>
                        <span
                          className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                            h.safety === "safe"
                              ? "bg-emerald-50 text-emerald-700"
                              : h.safety === "caution"
                              ? "bg-amber-50 text-amber-700"
                              : "bg-rose-50 text-rose-700"
                          }`}
                        >
                          {h.safety}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {h.balance.toLocaleString("en-US", {
                          maximumFractionDigits: 4,
                        })}{" "}
                        {h.symbol} · Pool Reserve:{" "}
                        {h.poolReserveUsd > 0 ? fmtUsd(h.poolReserveUsd) : "N/A"}
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <p className="text-sm font-bold text-slate-950">
                          {fmtUsd(h.valueUsd)}
                        </p>
                        {h.change24hPct !== null && (
                          <p
                            className={`inline-flex items-center gap-0.5 text-[11px] font-semibold ${
                              h.change24hPct >= 0
                                ? "text-emerald-600"
                                : "text-rose-600"
                            }`}
                          >
                            {h.change24hPct >= 0 ? (
                              <TrendingUp className="size-3" />
                            ) : (
                              <TrendingDown className="size-3" />
                            )}
                            {h.change24hPct >= 0 ? "+" : ""}
                            {h.change24hPct.toFixed(2)}%
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => onDebateMint(h.mint)}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-slate-800"
                      >
                        <Gavel className="size-3 text-emerald-400" />
                        Debate
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
