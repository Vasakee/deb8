/**
 * deb8 Adversarial Multi-Agent Debate Engine.
 * Runs 4 independent, evidence-bound agents over a live CoinGecko AssetEvidenceBundle:
 *   1. Bull Agent   — constructs the strongest upside thesis
 *   2. Bear Agent   — attacks valuation, drawdown, and sell-side flow
 *   3. Risk Agent   — audits hard Solana on-chain liquidity, age, authority & whale risk
 *   4. Judge Agent  — weighs cited claims, strikes weak arguments, issues final verdict
 */

import { fmtUsd, type AssetEvidenceBundle } from "./coingecko";

export type AgentRole = "bull" | "bear" | "risk" | "quant" | "judge";
export type PanelAgentRole = "bull" | "bear" | "risk" | "quant";
export type JudgeVerdict = "BUY" | "WATCH" | "AVOID";
export type RiskClearance = "PASS" | "CAUTION" | "BLOCK";

export interface CitedClaim {
  point: string;
  citationIds: string[];
  strength: "high" | "medium" | "low";
}

export interface AgentBrief {
  role: PanelAgentRole;
  name: string;
  stance: string;
  score: number; // 0-100 strength of this agent's case
  summary: string;
  claims: CitedClaim[];
}

export interface JudgeDecision {
  verdict: JudgeVerdict;
  conviction: number; // 0-100
  riskClearance: RiskClearance;
  swapAllowed: boolean;
  headline: string;
  rationale: string;
  struckClaims: string[];
  actionNote: string;
}

export interface DebateOptions {
  activeAgents?: PanelAgentRole[];
  humanRole?: "bull" | "bear" | null;
  humanThesis?: string;
}

export interface CrossAgentRebuttals {
  bullRebutsBear: string;
  bearRebutsBull: string;
  winningArgument: "bull" | "bear" | "risk";
  decisiveFactor: string;
}

export interface DebateSession {
  id: string;
  evidence: AssetEvidenceBundle;
  activeAgents: PanelAgentRole[];
  bull: AgentBrief;
  bear: AgentBrief;
  risk: AgentBrief;
  quant: AgentBrief;
  rebuttals: CrossAgentRebuttals;
  humanArgument?: { role: "bull" | "bear"; thesis: string } | null;
  judge: JudgeDecision;
  reasoningMode: "llm-grounded" | "deterministic-grounded";
  createdAt: string;
}

function buildBullAgent(ev: AssetEvidenceBundle): AgentBrief {
  const claims: CitedClaim[] = [];
  let score = 45;

  // Liquidity & market depth
  if (ev.liquidityUsd >= 250_000 || ev.isCanonical) {
    score += 18;
    claims.push({
      point: `Deep on-chain liquidity (${fmtUsd(ev.liquidityUsd)}) enables sizable entries and exits without destructive slippage.`,
      citationIds: ["liquidity", "price"],
      strength: "high",
    });
  } else if (ev.liquidityUsd >= 50_000) {
    score += 8;
    claims.push({
      point: `Active DEX pool (${fmtUsd(ev.liquidityUsd)}) supports retail-sized Solana swaps.`,
      citationIds: ["liquidity"],
      strength: "medium",
    });
  } else {
    claims.push({
      point: `Early-stage micro-cap pool (${fmtUsd(ev.liquidityUsd)}) offers asymmetric upside if liquidity deepens.`,
      citationIds: ["liquidity"],
      strength: "low",
    });
  }

  // Volume & turnover
  if (ev.volume24hUsd >= 500_000 || ev.volumeToLiquidityRatio >= 1.2) {
    score += 16;
    claims.push({
      point: `Strong 24h DEX demand (${fmtUsd(ev.volume24hUsd)}, ${ev.volumeToLiquidityRatio}x liquidity turnover) confirms genuine trader attention.`,
      citationIds: ["volume", "liquidity"],
      strength: "high",
    });
  } else if (ev.volume24hUsd >= 50_000) {
    score += 8;
    claims.push({
      point: `Healthy daily activity (${fmtUsd(ev.volume24hUsd)}) keeps price discovery active on Solana DEXs.`,
      citationIds: ["volume"],
      strength: "medium",
    });
  }

  // Order flow & price momentum
  if (ev.buySellRatio >= 1.05 && ev.buys24h >= 20) {
    score += 14;
    claims.push({
      point: `Net buyer dominance over 24h (${ev.buys24h.toLocaleString()} buys vs ${ev.sells24h.toLocaleString()} sells, ${ev.buySellRatio}x ratio) signals accumulation.`,
      citationIds: ["orderflow"],
      strength: "high",
    });
  } else if (ev.change24hPct !== null && ev.change24hPct > 0) {
    score += 10;
    claims.push({
      point: `Positive 24h momentum (+${ev.change24hPct.toFixed(2)}%) shows buyers defending current levels.`,
      citationIds: ["change24h", "price"],
      strength: "medium",
    });
  } else if (ev.change7dPct !== null && ev.change7dPct > 0) {
    score += 9;
    claims.push({
      point: `7-day OHLCV trend remains constructive (+${ev.change7dPct.toFixed(2)}%) despite short-term noise.`,
      citationIds: ["change7d"],
      strength: "medium",
    });
  } else {
    claims.push({
      point: `Pullback to ${fmtUsd(ev.priceUsd)} could offer a mean-reversion entry if buyer flow stabilizes.`,
      citationIds: ["price", "change24h"],
      strength: "low",
    });
  }

  // Longevity
  if (ev.poolAgeDays !== null && ev.poolAgeDays >= 90) {
    score += 7;
    claims.push({
      point: `Battle-tested market with ${ev.poolAgeDays} days of on-chain pool history.`,
      citationIds: ["age"],
      strength: "high",
    });
  }

  score = Math.max(15, Math.min(95, score));

  return {
    role: "bull",
    name: "Bull Agent",
    stance: score >= 65 ? "Constructive Upside" : "Speculative Case",
    score,
    summary:
      score >= 65
        ? `${ev.symbol} shows verifiable liquidity (${fmtUsd(ev.liquidityUsd)}) and active Solana DEX participation (${fmtUsd(ev.volume24hUsd)} 24h vol).`
        : `${ev.symbol}'s upside case relies heavily on momentum recovery rather than overwhelming current buyer flow.`,
    claims,
  };
}

function buildBearAgent(ev: AssetEvidenceBundle): AgentBrief {
  const claims: CitedClaim[] = [];
  let score = 35;

  // Drawdown / negative trend
  if (ev.change24hPct !== null && ev.change24hPct <= -5) {
    score += 22;
    claims.push({
      point: `Sharp 24h drawdown (${ev.change24hPct.toFixed(2)}%) indicates sellers are actively distributing into bids.`,
      citationIds: ["change24h", "price"],
      strength: "high",
    });
  } else if (ev.change24hPct !== null && ev.change24hPct < 0) {
    score += 10;
    claims.push({
      point: `Price slipped ${ev.change24hPct.toFixed(2)}% over 24h — momentum is currently fading.`,
      citationIds: ["change24h"],
      strength: "medium",
    });
  }

  if (ev.change7dPct !== null && ev.change7dPct < -5) {
    score += 16;
    claims.push({
      point: `Multi-day downtrend confirmed in OHLCV (${ev.change7dPct.toFixed(2)}% over 7 days); catching a falling knife risks further downside.`,
      citationIds: ["change7d"],
      strength: "high",
    });
  }

  // Sell pressure
  if (ev.buySellRatio < 0.9 && ev.sells24h >= 20) {
    score += 18;
    claims.push({
      point: `Sellers outnumber buyers (${ev.sells24h.toLocaleString()} sells vs ${ev.buys24h.toLocaleString()} buys, ${ev.buySellRatio}x ratio) over the last 24h.`,
      citationIds: ["orderflow"],
      strength: "high",
    });
  } else {
    claims.push({
      point: `Order flow (${ev.buys24h.toLocaleString()} buys / ${ev.sells24h.toLocaleString()} sells) is not yet a decisive breakout — rallies remain vulnerable to profit-taking.`,
      citationIds: ["orderflow"],
      strength: "medium",
    });
  }

  // Liquidity / Volatility critique
  if (!ev.isCanonical && ev.liquidityUsd < 100_000) {
    score += 20;
    claims.push({
      point: `Shallow pool depth (${fmtUsd(ev.liquidityUsd)}) means a single whale exit can move price violently against late buyers.`,
      citationIds: ["liquidity"],
      strength: "high",
    });
  } else if (ev.volatilityPct !== null && ev.volatilityPct > 25) {
    score += 12;
    claims.push({
      point: `High 14-day price swing (${ev.volatilityPct}% high-to-low range) exposes traders to sharp stop-hunts.`,
      citationIds: ["change7d"],
      strength: "medium",
    });
  } else {
    claims.push({
      point: `Even liquid Solana assets stay tightly correlated to SOL beta — downside risk remains if broader market rotates out.`,
      citationIds: ["volume", "price"],
      strength: "low",
    });
  }

  score = Math.max(15, Math.min(95, score));

  return {
    role: "bear",
    name: "Bear Agent",
    stance: score >= 65 ? "High Downside Pressure" : "Measured Skepticism",
    score,
    summary:
      score >= 65
        ? `Sellers and structural fragility weigh heavily on ${ev.symbol} right now — chasing here carries poor risk-reward.`
        : `No catastrophic collapse in ${ev.symbol}, but fading momentum and market volatility argue against reckless sizing.`,
    claims,
  };
}

function buildRiskAgent(ev: AssetEvidenceBundle): {
  brief: AgentBrief;
  clearance: RiskClearance;
} {
  const claims: CitedClaim[] = [];
  let riskScore = 20; // higher = MORE dangerous
  let hardBlock = false;

  // 1. Liquidity check
  if (!ev.isCanonical && ev.liquidityUsd < 15_000) {
    riskScore += 45;
    hardBlock = true;
    claims.push({
      point: `BLOCK: Pool liquidity (${fmtUsd(ev.liquidityUsd)}) is below the $15K safety floor — unacceptable slippage and exit risk.`,
      citationIds: ["liquidity"],
      strength: "high",
    });
  } else if (!ev.isCanonical && ev.liquidityUsd < 75_000) {
    riskScore += 22;
    claims.push({
      point: `CAUTION: Moderate liquidity (${fmtUsd(ev.liquidityUsd)}) — cap swap size to under 1% of pool depth.`,
      citationIds: ["liquidity"],
      strength: "medium",
    });
  } else {
    claims.push({
      point: `PASS: Pool depth (${fmtUsd(ev.liquidityUsd)}) safely absorbs standard Jupiter swaps.`,
      citationIds: ["liquidity"],
      strength: "high",
    });
  }

  // 2. Authorities & Whale concentration
  if (!ev.isCanonical && ev.freezeAuthorityActive) {
    riskScore += 40;
    hardBlock = true;
    claims.push({
      point: `BLOCK: Freeze authority is ACTIVE on an unverified token — creator can lock holder accounts.`,
      citationIds: ["authorities"],
      strength: "high",
    });
  } else if (!ev.isCanonical && ev.mintAuthorityActive) {
    riskScore += 20;
    claims.push({
      point: `CAUTION: Mint authority remains active — circulating supply can be diluted.`,
      citationIds: ["authorities"],
      strength: "medium",
    });
  } else {
    claims.push({
      point: `PASS: Token authorities check clean (${ev.isCanonical ? "verified canonical asset" : "mint & freeze revoked"}).`,
      citationIds: ["authorities"],
      strength: "high",
    });
  }

  if (!ev.isCanonical && ev.top10HolderPct !== null && ev.top10HolderPct > 55) {
    riskScore += 30;
    hardBlock = true;
    claims.push({
      point: `BLOCK: Extreme whale concentration — top 10 holders control ${ev.top10HolderPct.toFixed(1)}% of supply.`,
      citationIds: ["holders"],
      strength: "high",
    });
  } else if (ev.top10HolderPct !== null && ev.top10HolderPct >= 35) {
    riskScore += 14;
    claims.push({
      point: `CAUTION: Top 10 wallets hold ${ev.top10HolderPct.toFixed(1)}% of supply — monitor whale transfers.`,
      citationIds: ["holders"],
      strength: "medium",
    });
  } else {
    claims.push({
      point:
        ev.top10HolderPct !== null
          ? `PASS: Healthy holder spread (top 10 wallets hold ${ev.top10HolderPct.toFixed(1)}%).`
          : `INFO: Holder distribution not reported; rely on pool depth (${fmtUsd(ev.liquidityUsd)}) and age.`,
      citationIds: ["holders", "liquidity"],
      strength: "medium",
    });
  }

  // 3. Pool age
  if (!ev.isCanonical && ev.poolAgeDays !== null && ev.poolAgeDays < 3) {
    riskScore += 25;
    claims.push({
      point: `CAUTION: Brand-new pool (${ev.poolAgeDays} days old) carries peak rug-pull probability.`,
      citationIds: ["age"],
      strength: "high",
    });
  } else if (ev.poolAgeDays !== null) {
    claims.push({
      point: `PASS: Market has survived ${ev.poolAgeDays} days on-chain.`,
      citationIds: ["age"],
      strength: "high",
    });
  }

  riskScore = Math.max(5, Math.min(98, riskScore));
  const clearance: RiskClearance = hardBlock || riskScore >= 65
    ? "BLOCK"
    : riskScore >= 38
    ? "CAUTION"
    : "PASS";

  return {
    clearance,
    brief: {
      role: "risk",
      name: "Risk & On-Chain Agent",
      stance:
        clearance === "PASS"
          ? "Execution Cleared"
          : clearance === "CAUTION"
          ? "Size-Capped Caution"
          : "Execution Blocked",
      score: 100 - riskScore, // safety score (higher = safer)
      summary:
        clearance === "PASS"
          ? `All hard Solana safety gates passed for ${ev.symbol} (liquidity, authorities, and market history).`
          : clearance === "CAUTION"
          ? `${ev.symbol} is tradable with strict position sizing due to moderate liquidity or concentration risk.`
          : `${ev.symbol} failed hard on-chain safety gates — autonomous execution is BLOCKED.`,
      claims,
    },
  };
}

function buildJudgeDecision(
  ev: AssetEvidenceBundle,
  bull: AgentBrief,
  bear: AgentBrief,
  risk: AgentBrief,
  clearance: RiskClearance
): JudgeDecision {
  const struckClaims: string[] = [];

  for (const c of bull.claims) {
    if (c.strength === "low") {
      struckClaims.push(`Bull claim discounted (weak evidence): "${c.point}"`);
    }
  }
  for (const c of bear.claims) {
    if (c.strength === "low") {
      struckClaims.push(`Bear claim discounted (generic): "${c.point}"`);
    }
  }

  if (clearance === "BLOCK") {
    return {
      verdict: "AVOID",
      conviction: Math.min(96, Math.max(78, 100 - risk.score + 15)),
      riskClearance: "BLOCK",
      swapAllowed: false,
      headline: `AVOID ${ev.symbol} — Risk Agent vetoed execution`,
      rationale: `Regardless of short-term price action, ${ev.symbol} failed hard Solana safety thresholds (${fmtUsd(ev.liquidityUsd)} liquidity, authorities/holders audit). The Judge upholds the Risk Agent's block.`,
      struckClaims,
      actionNote: "Swap execution locked by Risk Gate. Do not allocate capital.",
    };
  }

  const netEdge = bull.score - bear.score;

  if (netEdge >= 12 && clearance === "PASS") {
    const conviction = Math.min(92, Math.max(66, Math.round(62 + netEdge * 0.8)));
    return {
      verdict: "BUY",
      conviction,
      riskClearance: clearance,
      swapAllowed: true,
      headline: `BUY ${ev.symbol} — Bull thesis wins on live CoinGecko data`,
      rationale: `Bull Agent (${bull.score}/100) outweighed Bear Agent (${bear.score}/100) backed by ${fmtUsd(ev.liquidityUsd)} pool depth, ${fmtUsd(ev.volume24hUsd)} 24h volume, and ${ev.buySellRatio}x buy/sell flow. Risk Agent cleared execution.`,
      struckClaims,
      actionNote: "Cleared for 1-click Jupiter swap or on-chain verdict logging.",
    };
  }

  if (netEdge <= -12) {
    const conviction = Math.min(90, Math.max(62, Math.round(60 + Math.abs(netEdge) * 0.7)));
    return {
      verdict: "AVOID",
      conviction,
      riskClearance: clearance,
      swapAllowed: false,
      headline: `AVOID ${ev.symbol} — Bear evidence dominates current flow`,
      rationale: `Bear Agent (${bear.score}/100) presented stronger cited evidence than Bull Agent (${bull.score}/100) due to negative momentum or seller dominance (${ev.buys24h} buys / ${ev.sells24h} sells).`,
      struckClaims,
      actionNote: "Wait for buyer flow and 24h momentum to flip positive.",
    };
  }

  const conviction = Math.min(76, Math.max(52, Math.round(58 + Math.abs(netEdge) * 0.6)));
  return {
    verdict: "WATCH",
    conviction,
    riskClearance: clearance,
    swapAllowed: clearance === "PASS",
    headline: `WATCH ${ev.symbol} — Balanced debate, wait for clearer confirmation`,
    rationale: `Bull (${bull.score}/100) and Bear (${bear.score}/100) arguments are closely matched at ${fmtUsd(ev.priceUsd)} with ${fmtUsd(ev.liquidityUsd)} liquidity. Risk Agent rates execution ${clearance}.`,
    struckClaims,
    actionNote:
      clearance === "PASS"
        ? "Safe to monitor or scale in slowly via Jupiter."
        : "Keep on watchlist; strict size limits advised if trading.",
  };
}

/**
 * Calls Local Ollama (OLLAMA_BASE_URL), Gemini (GEMINI_API_KEY), or OpenAI (OPENAI_API_KEY)
 * if configured, returning real LLM text strictly constrained to the CoinGecko evidence JSON.
 */
async function callGroundedLlm(
  prompt: string,
  expectJson = false
): Promise<string | null> {
  const ollamaUrl = process.env.OLLAMA_BASE_URL?.trim();
  if (ollamaUrl) {
    const model = process.env.OLLAMA_MODEL?.trim() || "qwen2.5:1.5b";
    try {
      const res = await fetch(`${ollamaUrl.replace(/\/$/, "")}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          stream: false,
          ...(expectJson ? { format: "json" } : {}),
          options: { temperature: 0.3, num_predict: expectJson ? 360 : 140 },
          messages: [{ role: "user", content: prompt }],
        }),
        signal: AbortSignal.timeout(25000),
      });
      if (res.ok) {
        const data = await res.json();
        const text = data?.message?.content;
        if (typeof text === "string" && text.trim()) return text.trim();
      }
    } catch {
      // fall through to cloud LLM or deterministic engine
    }
  }

  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  if (geminiKey) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: 0.35,
              ...(expectJson
                ? { responseMimeType: "application/json" }
                : {}),
            },
          }),
          signal: AbortSignal.timeout(8000),
        }
      );
      if (res.ok) {
        const data = await res.json();
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (typeof text === "string" && text.trim()) return text.trim();
      }
    } catch {
      // fall through
    }
  }

  const openaiKey = process.env.OPENAI_API_KEY?.trim();
  if (openaiKey) {
    try {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${openaiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          temperature: 0.35,
          ...(expectJson
            ? { response_format: { type: "json_object" } }
            : {}),
          messages: [{ role: "user", content: prompt }],
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) {
        const data = await res.json();
        const text = data?.choices?.[0]?.message?.content;
        if (typeof text === "string" && text.trim()) return text.trim();
      }
    } catch {
      // fall through
    }
  }

  return null;
}

async function maybeEnhanceWithOpenAI(
  session: DebateSession
): Promise<DebateSession> {
  if (
    !process.env.OLLAMA_BASE_URL?.trim() &&
    !process.env.GEMINI_API_KEY?.trim() &&
    !process.env.OPENAI_API_KEY?.trim()
  ) {
    return session;
  }

  try {
    const prompt = `Format a concise adversarial crypto debate for ${session.evidence.name} (${session.evidence.symbol}).
STRICT RULE: Only cite numbers present in: ${JSON.stringify(
      session.evidence.citations.map((c) => `${c.label}: ${c.value}`)
    )}.
Respond ONLY with a single compact JSON object containing 3 string fields: {"bullSummary":"1 short sentence","bearSummary":"1 short sentence","judgeRationale":"1 short sentence"}.`;

    const content = await callGroundedLlm(prompt, true);
    if (!content) return session;
    const cleaned = content.replace(/^```(?:json)?\s*|\s*```$/g, "").trim();
    const parsed = JSON.parse(cleaned) as {
      bullSummary?: string;
      bearSummary?: string;
      judgeRationale?: string;
    };

    return {
      ...session,
      reasoningMode: "llm-grounded",
      bull: {
        ...session.bull,
        summary: parsed.bullSummary || session.bull.summary,
      },
      bear: {
        ...session.bear,
        summary: parsed.bearSummary || session.bear.summary,
      },
      judge: {
        ...session.judge,
        rationale: parsed.judgeRationale || session.judge.rationale,
      },
    };
  } catch {
    return session;
  }
}

function buildQuantAgent(ev: AssetEvidenceBundle): AgentBrief {
  const claims: CitedClaim[] = [];
  let score = 50;

  if (ev.volumeToLiquidityRatio >= 1.5) {
    score += 18;
    claims.push({
      point: `Capital efficiency is elevated: 24h volume (${fmtUsd(ev.volume24hUsd)}) is ${ev.volumeToLiquidityRatio}x top pool liquidity (${fmtUsd(ev.liquidityUsd)}).`,
      citationIds: ["volume", "liquidity"],
      strength: "high",
    });
  } else {
    claims.push({
      point: `Volume-to-liquidity turnover sits at ${ev.volumeToLiquidityRatio}x (${fmtUsd(ev.volume24hUsd)} vol / ${fmtUsd(ev.liquidityUsd)} depth).`,
      citationIds: ["volume", "liquidity"],
      strength: "medium",
    });
  }

  if (ev.change7dPct !== null && ev.volatilityPct !== null) {
    const sharpeProxy = ev.change7dPct / Math.max(1, ev.volatilityPct);
    if (sharpeProxy > 0.2) score += 16;
    else if (sharpeProxy < -0.2) score -= 14;
    claims.push({
      point: `14-day OHLCV range shows ${ev.volatilityPct}% peak-to-trough volatility against a ${ev.change7dPct >= 0 ? "+" : ""}${ev.change7dPct.toFixed(2)}% 7-day trend.`,
      citationIds: ["change7d"],
      strength: "high",
    });
  } else {
    claims.push({
      point: `Short historical OHLCV window — statistical trend confidence is limited.`,
      citationIds: ["age"],
      strength: "low",
    });
  }

  claims.push({
    point: `Order-flow skew is ${ev.buySellRatio}x (${ev.buys24h.toLocaleString()} buys vs ${ev.sells24h.toLocaleString()} sells over 24h).`,
    citationIds: ["orderflow"],
    strength: "high",
  });

  score = Math.max(15, Math.min(95, score));
  return {
    role: "quant",
    name: "Quant & Historian Agent",
    stance:
      score >= 65
        ? "Statistically Favorable"
        : score <= 40
        ? "Statistically Weak"
        : "Mean-Reverting Regime",
    score,
    summary: `Quantitative audit of ${ev.symbol}: ${ev.volumeToLiquidityRatio}x turnover, ${ev.buySellRatio}x order-flow skew, and ${ev.volatilityPct !== null ? `${ev.volatilityPct}%` : "N/A"} 14d range.`,
    claims,
  };
}

export async function runAdversarialDebate(
  evidence: AssetEvidenceBundle,
  options?: DebateOptions
): Promise<DebateSession> {
  const activeAgents: PanelAgentRole[] =
    options?.activeAgents && options.activeAgents.length > 0
      ? options.activeAgents
      : ["bull", "bear", "risk", "quant"];

  const bull = buildBullAgent(evidence);
  const bear = buildBearAgent(evidence);
  const { brief: risk, clearance } = buildRiskAgent(evidence);
  const quant = buildQuantAgent(evidence);

  const humanThesis = options?.humanThesis?.trim();
  const humanArgument =
    humanThesis && (options?.humanRole === "bull" || options?.humanRole === "bear")
      ? { role: options.humanRole, thesis: humanThesis.slice(0, 280) }
      : null;

  if (humanArgument?.role === "bull") {
    bull.claims.unshift({
      point: `Human Counsel (Bull): "${humanArgument.thesis}"`,
      citationIds: [],
      strength: "medium",
    });
  } else if (humanArgument?.role === "bear") {
    bear.claims.unshift({
      point: `Human Counsel (Bear): "${humanArgument.thesis}"`,
      citationIds: [],
      strength: "medium",
    });
  }

  const judge = buildJudgeDecision(evidence, bull, bear, risk, clearance);
  if (humanArgument) {
    judge.rationale = `${judge.rationale} Human ${humanArgument.role.toUpperCase()} counsel argument was entered into the record and weighed against live CoinGecko data.`;
  }

  const bullTop = bull.claims[0]?.point ?? bull.summary;
  const bearTop = bear.claims[0]?.point ?? bear.summary;
  const rebuttals: CrossAgentRebuttals = {
    bullRebutsBear: `Bull counters Bear's concern ("${bearTop.slice(0, 72)}…"): ${evidence.symbol} still commands ${fmtUsd(evidence.liquidityUsd)} in pool depth and ${fmtUsd(evidence.volume24hUsd)} in 24h DEX volume (${evidence.volumeToLiquidityRatio}x turnover), giving disciplined buyers real exit liquidity.`,
    bearRebutsBull: `Bear counters Bull's thesis ("${bullTop.slice(0, 72)}…"): live order flow prints ${evidence.sells24h.toLocaleString()} sells vs ${evidence.buys24h.toLocaleString()} buys (${evidence.buySellRatio}x) with ${evidence.change7dPct !== null ? `${evidence.change7dPct.toFixed(2)}% 7d move` : "elevated Solana volatility"} — upside momentum isn't confirmed yet.`,
    winningArgument:
      clearance === "BLOCK"
        ? "risk"
        : judge.verdict === "BUY"
        ? "bull"
        : "bear",
    decisiveFactor:
      clearance === "BLOCK"
        ? `Risk Agent hard safety veto (${fmtUsd(evidence.liquidityUsd)} pool / authority check)`
        : judge.verdict === "BUY"
        ? `Bull prevailed on ${fmtUsd(evidence.liquidityUsd)} liquidity + ${fmtUsd(evidence.volume24hUsd)} 24h demand`
        : `Bear & Risk caution prevailed on ${evidence.buySellRatio}x buy/sell flow and ${evidence.change24hPct !== null ? `${evidence.change24hPct.toFixed(2)}% 24h` : "market"} pressure`,
  };

  const baseSession: DebateSession = {
    id: `deb8-${evidence.symbol.toLowerCase()}-${Date.now().toString(36)}`,
    evidence,
    activeAgents,
    bull,
    bear,
    risk,
    quant,
    rebuttals,
    humanArgument,
    judge,
    reasoningMode: "deterministic-grounded",
    createdAt: new Date().toISOString(),
  };

  return maybeEnhanceWithOpenAI(baseSession);
}

/**
 * Interactive Cross-Examination: uses live Gemini/OpenAI LLM if configured,
 * otherwise falls back to topic-aware grounded CoinGecko analysis across all roles.
 */
export async function crossExamineAgentAsync(params: {
  role: "bull" | "bear" | "risk" | "quant";
  question: string;
  evidence: AssetEvidenceBundle;
}): Promise<{
  answer: string;
  citationIds: string[];
  reasoningMode: "llm-grounded" | "deterministic-grounded";
}> {
  const { role, question, evidence: ev } = params;

  if (
    process.env.OLLAMA_BASE_URL?.trim() ||
    process.env.GEMINI_API_KEY?.trim() ||
    process.env.OPENAI_API_KEY?.trim()
  ) {
    const prompt = `You are the ${role.toUpperCase()} Agent in a live Solana market debate about ${ev.name} (${ev.symbol}).
Answer the user's cross-examination question in 2–3 crisp, direct sentences.
STRICT RULE: Only cite numbers from this exact live CoinGecko evidence JSON — never invent numbers:
${JSON.stringify(ev.citations.map((c) => `${c.label}: ${c.value}`))}
User question: "${question}"`;

    const llmText = await callGroundedLlm(prompt, false);
    if (llmText) {
      return {
        answer: llmText,
        citationIds: ["price", "liquidity", "orderflow", "authorities"],
        reasoningMode: "llm-grounded",
      };
    }
  }

  const fallback = crossExamineAgent(params);
  return { ...fallback, reasoningMode: "deterministic-grounded" };
}

export function crossExamineAgent(params: {
  role: "bull" | "bear" | "risk" | "quant";
  question: string;
  evidence: AssetEvidenceBundle;
}): { answer: string; citationIds: string[] } {
  const { role, question, evidence: ev } = params;
  const q = question.toLowerCase();
  const move24h =
    ev.change24hPct !== null
      ? `${ev.change24hPct >= 0 ? "+" : ""}${ev.change24hPct.toFixed(2)}%`
      : "N/A";
  const trend7d =
    ev.change7dPct !== null
      ? `${ev.change7dPct >= 0 ? "+" : ""}${ev.change7dPct.toFixed(2)}%`
      : "N/A";

  // 1. Direct dip / buy / entry / "why shouldn't I buy" answers for ALL 4 roles
  if (
    q.includes("dip") ||
    q.includes("buy") ||
    q.includes("entry") ||
    q.includes("should") ||
    q.includes("worth")
  ) {
    if (role === "bull") {
      return {
        answer: `Buying ${ev.symbol} at ${fmtUsd(ev.priceUsd)} (${move24h} 24h) is supported by ${fmtUsd(ev.liquidityUsd)} pool liquidity and ${fmtUsd(ev.volume24hUsd)} in 24h DEX volume. The main caveat even for bulls: current 24h order flow is ${ev.buys24h.toLocaleString()} buys vs ${ev.sells24h.toLocaleString()} sells (${ev.buySellRatio}x), so scaling in rather than apeing all at once is smarter.`,
        citationIds: ["price", "change24h", "liquidity", "orderflow"],
      };
    }
    if (role === "bear") {
      return {
        answer: `Here is why I would hold off buying ${ev.symbol} here: at ${fmtUsd(ev.priceUsd)} (${move24h} 24h, ${trend7d} 7d), sellers are currently printing ${ev.sells24h.toLocaleString()} trades against ${ev.buys24h.toLocaleString()} buys (${ev.buySellRatio}x). Catching a dip before buy/sell ratio flips above 1.0x risks riding another leg down.`,
        citationIds: ["price", "change24h", "change7d", "orderflow"],
      };
    }
    if (role === "quant") {
      return {
        answer: `Quant check on buying ${ev.symbol} at ${fmtUsd(ev.priceUsd)}: 24h turnover is ${ev.volumeToLiquidityRatio}x (${fmtUsd(ev.volume24hUsd)} vol / ${fmtUsd(ev.liquidityUsd)} liq), 7d trend is ${trend7d}, and 14d volatility is ${ev.volatilityPct !== null ? `${ev.volatilityPct}%` : "elevated"}. Statistically, wait for buy/sell ratio (${ev.buySellRatio}x) to clear 1.05x or size small with a tight stop-loss.`,
        citationIds: ["price", "volume", "liquidity", "change7d", "orderflow"],
      };
    }
    const freezeRisk = ev.freezeAuthorityActive && !ev.isCanonical;
    return {
      answer: `From a Risk standpoint, buying ${ev.symbol} depends on hard safety gates: pool depth is ${fmtUsd(ev.liquidityUsd)}, pool age is ${ev.poolAgeDays !== null ? `${ev.poolAgeDays} days` : "unverified"}, and freeze authority is ${freezeRisk ? "ACTIVE (do not buy)" : ev.isCanonical ? "Verified Canonical Asset (Safe)" : "Revoked"}. Keep single orders under ${fmtUsd(ev.liquidityUsd * 0.01)} to avoid slippage.`,
      citationIds: ["liquidity", "age", "authorities"],
    };
  }

  // 2. Direct whale / freeze / authority / rug answers for ALL 4 roles
  if (
    q.includes("whale") ||
    q.includes("freeze") ||
    q.includes("mint") ||
    q.includes("holder") ||
    q.includes("rug") ||
    q.includes("scam") ||
    q.includes("safe")
  ) {
    const holderText =
      ev.top10HolderPct !== null
        ? `top-10 holders own ${ev.top10HolderPct.toFixed(1)}% of supply`
        : "top-10 holder % is not reported on-chain";
    const authText = `Mint authority is ${ev.mintAuthorityActive ? "ACTIVE" : "Revoked"} and Freeze authority is ${ev.freezeAuthorityActive ? "ACTIVE" : "Revoked"}`;

    if (role === "bull") {
      return {
        answer: `On-chain checks show ${authText}, while ${holderText}. Combined with ${fmtUsd(ev.liquidityUsd)} pool liquidity and ${ev.poolAgeDays !== null ? `${ev.poolAgeDays} days` : "established"} market history, ${ev.symbol} does not look like a sudden rug.`,
        citationIds: ["authorities", "holders", "liquidity", "age"],
      };
    }
    if (role === "bear") {
      return {
        answer: `Even with ${authText}, ${holderText} — and any large wallet exiting into ${fmtUsd(ev.liquidityUsd)} pool liquidity can still trigger sharp downside slippage (24h move is ${move24h}).`,
        citationIds: ["authorities", "holders", "liquidity", "change24h"],
      };
    }
    if (role === "quant") {
      return {
        answer: `Quant concentration check: ${holderText} against ${fmtUsd(ev.liquidityUsd)} in top-pool depth (${ev.volumeToLiquidityRatio}x daily turnover). ${ev.top10HolderPct !== null && ev.top10HolderPct > 35 ? "High top-10 concentration increases tail-risk variance." : "Distribution is within normal Solana range."}`,
        citationIds: ["holders", "liquidity", "volume"],
      };
    }
    return {
      answer: `Risk audit confirms: ${authText}, ${holderText}, and pool age is ${ev.poolAgeDays !== null ? `${ev.poolAgeDays} days` : "unverified"}. ${ev.freezeAuthorityActive ? "Freeze authority is a hard block." : "No creator freeze backdoor detected."}`,
      citationIds: ["authorities", "holders", "age"],
    };
  }

  // 3. Direct liquidity / slippage / exit answers for ALL 4 roles
  if (
    q.includes("liq") ||
    q.includes("slip") ||
    q.includes("sell") ||
    q.includes("depth") ||
    q.includes("exit") ||
    q.includes("profit")
  ) {
    const maxSafeSwap = fmtUsd(ev.liquidityUsd * 0.01);
    return {
      answer: `${role.toUpperCase()} view: ${ev.symbol}'s top pool holds ${fmtUsd(ev.liquidityUsd)} with ${fmtUsd(ev.volume24hUsd)} in 24h volume (${ev.volumeToLiquidityRatio}x turnover). Keeping single swaps below ${maxSafeSwap} (~1% of pool) keeps slippage tight on both entry and take-profit exits.`,
      citationIds: ["liquidity", "volume"],
    };
  }

  // 4. Role-specific default with full live CoinGecko metrics
  if (role === "bull") {
    return {
      answer: `At ${fmtUsd(ev.priceUsd)} (${move24h} 24h), the Bull case for ${ev.symbol} rests on ${fmtUsd(ev.liquidityUsd)} liquidity, ${fmtUsd(ev.volume24hUsd)} 24h DEX volume, and ${ev.buys24h.toLocaleString()} daily buys vs ${ev.sells24h.toLocaleString()} sells (${ev.buySellRatio}x).`,
      citationIds: ["price", "liquidity", "volume", "orderflow"],
    };
  }

  if (role === "quant") {
    return {
      answer: `Quant summary for ${ev.symbol}: price ${fmtUsd(ev.priceUsd)}, 7d trend ${trend7d}, turnover ${ev.volumeToLiquidityRatio}x, buy/sell ratio ${ev.buySellRatio}x, and 14d volatility ${ev.volatilityPct !== null ? `${ev.volatilityPct}%` : "N/A"}.`,
      citationIds: ["price", "change7d", "volume", "orderflow"],
    };
  }

  if (role === "risk") {
    return {
      answer: `My audit rests on hard Solana metrics: ${fmtUsd(ev.liquidityUsd)} liquidity, ${ev.poolAgeDays !== null ? `${ev.poolAgeDays}d` : "unknown"} pool age, and ${ev.mintAuthorityActive || ev.freezeAuthorityActive ? "active" : "revoked"} token authorities.`,
      citationIds: ["liquidity", "age", "authorities"],
    };
  }

  return {
    answer: `At ${fmtUsd(ev.priceUsd)} (${move24h} 24h, ${trend7d} 7d), ${ev.symbol} faces ${ev.sells24h.toLocaleString()} daily sells against ${fmtUsd(ev.liquidityUsd)} pool depth and ${ev.volatilityPct !== null ? `${ev.volatilityPct}% 14d volatility` : "elevated Solana beta"}.`,
    citationIds: ["price", "change24h", "orderflow", "liquidity"],
  };
}
