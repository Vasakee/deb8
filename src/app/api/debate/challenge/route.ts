import { NextRequest, NextResponse } from "next/server";
import type { AssetEvidenceBundle } from "@/lib/coingecko";
import { crossExamineAgentAsync } from "@/lib/debate-engine";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const role = body?.role;
    const question = String(body?.question ?? "").trim();
    const evidence = body?.evidence as AssetEvidenceBundle | undefined;

    if (
      (role !== "bull" && role !== "bear" && role !== "risk") ||
      !question ||
      !evidence?.mint
    ) {
      return NextResponse.json(
        { error: "role (bull|bear|risk), question, and evidence are required." },
        { status: 400 }
      );
    }

    const rebuttal = await crossExamineAgentAsync({ role, question, evidence });
    return NextResponse.json({
      role,
      question,
      ...rebuttal,
      answeredAt: new Date().toISOString(),
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Cross-examination failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
