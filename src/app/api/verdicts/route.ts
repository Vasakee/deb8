import { NextResponse } from "next/server";
import { cgFetch } from "@/lib/coingecko";
import { DEB8_PROGRAM_ID, fetchOnChainVerdicts } from "@/lib/verdict-program";

export async function GET() {
  try {
    const records = await fetchOnChainVerdicts();

    // Enrich each on-chain verdict with live CoinGecko price & PnL since call!
    const uniqueMints = Array.from(new Set(records.map((r) => r.assetMint))).slice(
      0,
      20
    );
    let livePrices: Record<string, string> = {};
    if (uniqueMints.length > 0) {
      try {
        const res = await cgFetch<{
          data?: { attributes?: { token_prices?: Record<string, string> } };
        }>(
          `/onchain/simple/networks/solana/token_price/${encodeURIComponent(
            uniqueMints.join(",")
          )}`,
          30
        );
        livePrices = res.data?.data?.attributes?.token_prices ?? {};
      } catch {
        livePrices = {};
      }
    }

    const enriched = records.map((r) => {
      const livePriceUsd = livePrices[r.assetMint]
        ? Number(livePrices[r.assetMint])
        : null;
      const pnlSinceCallPct =
        livePriceUsd && r.priceUsdAtCall > 0
          ? Number(
              (
                ((livePriceUsd - r.priceUsdAtCall) / r.priceUsdAtCall) *
                100
              ).toFixed(2)
            )
          : null;
      return {
        ...r,
        livePriceUsd,
        pnlSinceCallPct,
      };
    });

    return NextResponse.json(
      {
        programId: DEB8_PROGRAM_ID.toBase58(),
        cluster: "devnet",
        count: enriched.length,
        records: enriched,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to fetch on-chain verdict records",
      },
      { status: 500 }
    );
  }
}
