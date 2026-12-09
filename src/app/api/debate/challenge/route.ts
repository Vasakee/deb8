import { NextRequest, NextResponse } from "next/server";
import { collectAssetEvidence, type AssetEvidenceBundle } from "@/lib/coingecko";
import { crossExamineAgentAsync } from "@/lib/debate-engine";

const BASE58_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const role = body?.role;
    const rawQuestion = String(body?.question ?? "")
      .replace(/[\u0000-\u001F\u007F]/g, " ")
      .trim()
      .slice(0, 300);
    const clientEvidence = body?.evidence as AssetEvidenceBundle | undefined;
    const mint = String(body?.mint ?? clientEvidence?.mint ?? "").trim();

    if (
      (role !== "bull" && role !== "bear" && role !== "risk" && role !== "quant") ||
      !rawQuestion ||
      !BASE58_RE.test(mint)
    ) {
      return NextResponse.json(
        {
          error:
            "role (bull|bear|risk|quant), question (max 300 chars), and valid Solana mint are required.",
        },
        { status: 400 }
      );
    }

    // Re-fetch authoritative server-side CoinGecko evidence (cached) so client cannot forge numbers
    const evidence = await collectAssetEvidence(mint);
    const rebuttal = await crossExamineAgentAsync({
      role,
      question: rawQuestion,
      evidence,
    });
    return NextResponse.json({
      role,
      question: rawQuestion,
      ...rebuttal,
      answeredAt: new Date().toISOString(),
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Cross-examination failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
