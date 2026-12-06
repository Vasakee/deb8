import { NextRequest, NextResponse } from "next/server";
import { cgFetch } from "@/lib/coingecko";

const BASE58_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export async function GET(req: NextRequest) {
  try {
    const mint = req.nextUrl.searchParams.get("mint")?.trim() ?? "";
    if (!mint || !BASE58_RE.test(mint)) {
      return NextResponse.json({ error: "Invalid mint" }, { status: 400 });
    }

    const res = await cgFetch<{
      data?: {
        attributes?: {
          token_prices?: Record<string, string>;
          h24_price_change_percentage?: Record<string, string>;
        };
      };
    }>(
      `/onchain/simple/networks/solana/token_price/${encodeURIComponent(mint)}?include_24hr_price_change=true`,
      8
    );

    const priceStr = res.data?.data?.attributes?.token_prices?.[mint];
    const priceUsd = priceStr ? Number(priceStr) : 0;

    if (!Number.isFinite(priceUsd) || priceUsd <= 0) {
      return NextResponse.json(
        { error: "Live price unavailable for this mint" },
        { status: 502, headers: { "Cache-Control": "no-store" } }
      );
    }

    return NextResponse.json(
      {
        mint,
        priceUsd,
        source: res.source,
        checkedAt: new Date().toISOString(),
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Price fetch failed" },
      { status: 500 }
    );
  }
}
