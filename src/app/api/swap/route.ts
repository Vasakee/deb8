import { NextRequest, NextResponse } from "next/server";

const JUP_QUOTE_API = "https://lite-api.jup.ag/swap/v1/quote";
const JUP_SWAP_API = "https://lite-api.jup.ag/swap/v1/swap";
const BASE58_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const POS_INT_RE = /^[1-9]\d{0,18}$/;

export async function GET(req: NextRequest) {
  try {
    const inputMint = req.nextUrl.searchParams.get("inputMint")?.trim() ?? "";
    const outputMint = req.nextUrl.searchParams.get("outputMint")?.trim() ?? "";
    const amount = req.nextUrl.searchParams.get("amount")?.trim() ?? "";
    const rawSlippage = Number(req.nextUrl.searchParams.get("slippageBps") || "100");
    const slippageBps = Number.isFinite(rawSlippage)
      ? Math.max(1, Math.min(300, Math.round(rawSlippage)))
      : 100;

    if (
      !BASE58_RE.test(inputMint) ||
      !BASE58_RE.test(outputMint) ||
      !POS_INT_RE.test(amount)
    ) {
      return NextResponse.json(
        { error: "Valid Base58 inputMint, outputMint, and positive integer amount are required" },
        { status: 400 }
      );
    }

    const url = `${JUP_QUOTE_API}?inputMint=${encodeURIComponent(inputMint)}&outputMint=${encodeURIComponent(outputMint)}&amount=${encodeURIComponent(amount)}&slippageBps=${slippageBps}`;
    const res = await fetch(url, { headers: { Accept: "application/json" } });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      return NextResponse.json(
        { error: `Jupiter quote failed (${res.status}): ${text.slice(0, 140)}` },
        { status: 502 }
      );
    }

    return NextResponse.json(await res.json());
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Swap quote error" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { quoteResponse, userPublicKey } = body ?? {};
    const qInput = typeof quoteResponse?.inputMint === "string" ? quoteResponse.inputMint : "";
    const qOutput = typeof quoteResponse?.outputMint === "string" ? quoteResponse.outputMint : "";
    const impact = Number(quoteResponse?.priceImpactPct ?? 0);

    if (
      !quoteResponse ||
      typeof quoteResponse !== "object" ||
      !BASE58_RE.test(qInput) ||
      !BASE58_RE.test(qOutput) ||
      typeof userPublicKey !== "string" ||
      !BASE58_RE.test(userPublicKey.trim())
    ) {
      return NextResponse.json(
        { error: "Valid quoteResponse and Base58 userPublicKey are required" },
        { status: 400 }
      );
    }

    if (Number.isFinite(impact) && Math.abs(impact) > 5) {
      return NextResponse.json(
        { error: `Swap blocked: price impact (${impact.toFixed(2)}%) exceeds 5% safety cap.` },
        { status: 400 }
      );
    }

    const res = await fetch(JUP_SWAP_API, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        quoteResponse,
        userPublicKey,
        wrapAndUnwrapSol: true,
        dynamicComputeUnitLimit: true,
      }),
    });

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      return NextResponse.json(
        { error: `Jupiter swap build failed (${res.status}): ${text.slice(0, 140)}` },
        { status: 502 }
      );
    }

    return NextResponse.json(await res.json());
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Swap build error" },
      { status: 500 }
    );
  }
}
