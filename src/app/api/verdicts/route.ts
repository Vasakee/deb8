import { NextResponse } from "next/server";
import { DEB8_PROGRAM_ID, fetchOnChainVerdicts } from "@/lib/verdict-program";

export async function GET() {
  try {
    const records = await fetchOnChainVerdicts();
    return NextResponse.json({
      programId: DEB8_PROGRAM_ID.toBase58(),
      cluster: "devnet",
      count: records.length,
      records,
    });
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
