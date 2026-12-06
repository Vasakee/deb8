import { NextResponse } from "next/server";
import {
  collectAssetEvidence,
  fetchTrendingSolanaCandidates,
} from "@/lib/coingecko";
import {
  runAdversarialDebate,
  type DebateSession,
} from "@/lib/debate-engine";

const FALLBACK_MINTS = [
  "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
  "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
  "HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3",
];

const SCOUT_TTL_MS = 60_000;
const globalScout = globalThis as unknown as {
  __deb8ScoutCache?: {
    expiresAt: number;
    payload: { scoutedAt: string; scannedCount: number; sessions: DebateSession[] };
  };
};

export async function GET() {
  try {
    const cached = globalScout.__deb8ScoutCache;
    if (cached && cached.expiresAt > Date.now()) {
      return NextResponse.json(cached.payload, {
        headers: { "Cache-Control": "public, s-maxage=60" },
      });
    }
    let targetMints: string[] = [];
    try {
      const candidates = await fetchTrendingSolanaCandidates(6);
      // Prioritize pools with real activity; keep 3 distinct mints for fast autonomous run
      targetMints = candidates
        .filter((c) => c.mint && c.mint !== "So11111111111111111111111111111111111111112")
        .slice(0, 3)
        .map((c) => c.mint);
    } catch {
      targetMints = [];
    }

    if (targetMints.length === 0) {
      targetMints = FALLBACK_MINTS;
    }

    const settled = await Promise.allSettled(
      targetMints.map(async (mint) => {
        const evidence = await collectAssetEvidence(mint);
        return runAdversarialDebate(evidence);
      })
    );

    const sessions: DebateSession[] = [];
    for (const r of settled) {
      if (r.status === "fulfilled") sessions.push(r.value);
    }

    const payload = {
      scoutedAt: new Date().toISOString(),
      scannedCount: targetMints.length,
      sessions,
    };
    globalScout.__deb8ScoutCache = {
      expiresAt: Date.now() + SCOUT_TTL_MS,
      payload,
    };

    return NextResponse.json(payload, {
      headers: { "Cache-Control": "public, s-maxage=60" },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Autonomous scout failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
