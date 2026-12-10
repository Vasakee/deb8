import { NextRequest, NextResponse } from "next/server";
import { fetchSolanaWalletIntelligence } from "@/lib/coingecko";

const BASE58_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export async function GET(req: NextRequest) {
  try {
    const address = req.nextUrl.searchParams.get("address")?.trim() ?? "";
    if (!address || !BASE58_RE.test(address)) {
      return NextResponse.json(
        { error: "Provide a valid Base58 Solana wallet address." },
        { status: 400 }
      );
    }

    const intel = await fetchSolanaWalletIntelligence(address);
    return NextResponse.json(intel, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to analyze Solana wallet",
      },
      { status: 500 }
    );
  }
}
