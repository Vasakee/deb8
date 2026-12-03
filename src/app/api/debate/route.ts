import { NextRequest, NextResponse } from "next/server";
import { collectAssetEvidence } from "@/lib/coingecko";
import {
  runAdversarialDebate,
  type PanelAgentRole,
} from "@/lib/debate-engine";

const BASE58_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const VALID_ROLES = new Set<PanelAgentRole>(["bull", "bear", "risk", "quant"]);

export async function GET(req: NextRequest) {
  try {
    const mint = req.nextUrl.searchParams.get("mint")?.trim() ?? "";
    if (!mint || !BASE58_RE.test(mint)) {
      return NextResponse.json(
        { error: "Provide a valid Solana token mint address (32–44 base58 chars)." },
        { status: 400 }
      );
    }

    const agentsParam = req.nextUrl.searchParams.get("agents");
    const activeAgents = agentsParam
      ? agentsParam
          .split(",")
          .map((a) => a.trim() as PanelAgentRole)
          .filter((a) => VALID_ROLES.has(a))
      : undefined;

    const humanRoleParam = req.nextUrl.searchParams.get("humanRole");
    const humanRole =
      humanRoleParam === "bull" || humanRoleParam === "bear"
        ? humanRoleParam
        : null;
    const humanThesis =
      req.nextUrl.searchParams.get("humanThesis")?.trim() || undefined;

    const evidence = await collectAssetEvidence(mint);
    const session = await runAdversarialDebate(evidence, {
      activeAgents,
      humanRole,
      humanThesis,
    });

    return NextResponse.json(session, {
      headers: {
        "Cache-Control": humanThesis
          ? "no-store"
          : "public, s-maxage=30, stale-while-revalidate=60",
      },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to run multi-agent debate";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
