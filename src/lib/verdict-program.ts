/**
 * Lightweight Anchor client for `deb8_verdicts` on Solana Devnet.
 * Builds `record_verdict` PDA transactions and decodes real on-chain VerdictRecord accounts.
 */

import {
  Connection,
  PublicKey,
  SystemProgram,
  TransactionInstruction,
} from "@solana/web3.js";
import type { JudgeVerdict, RiskClearance } from "./debate-engine";

export const DEB8_PROGRAM_ID = new PublicKey(
  process.env.NEXT_PUBLIC_DEB8_PROGRAM_ID ||
    "5WDYnoR7sUgJG1oBtpHt7xW75Q3Zf27TrPisXvXL3muA"
);

export const DEVNET_RPC_URL =
  process.env.NEXT_PUBLIC_SOLANA_DEVNET_RPC_URL ||
  "https://api.devnet.solana.com";

async function sha256First8(input: string): Promise<Uint8Array> {
  const encoded = new TextEncoder().encode(input);
  const hashBuf = await crypto.subtle.digest("SHA-256", encoded);
  return new Uint8Array(hashBuf).slice(0, 8);
}

function hexToBytes32(hex: string): Uint8Array {
  const out = new Uint8Array(32);
  const clean = hex.replace(/^0x/, "").slice(0, 64).padEnd(64, "0");
  for (let i = 0; i < 32; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16) || 0;
  }
  return out;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function verdictToU8(v: JudgeVerdict): number {
  if (v === "BUY") return 2;
  if (v === "WATCH") return 1;
  return 0;
}

export function u8ToVerdict(n: number): JudgeVerdict {
  if (n === 2) return "BUY";
  if (n === 1) return "WATCH";
  return "AVOID";
}

export function riskToU8(r: RiskClearance): number {
  if (r === "PASS") return 2;
  if (r === "CAUTION") return 1;
  return 0;
}

export function u8ToRisk(n: number): RiskClearance {
  if (n === 2) return "PASS";
  if (n === 1) return "CAUTION";
  return "BLOCK";
}

export function deriveVerdictPda(
  authority: PublicKey,
  assetMint: PublicKey
): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("verdict"), authority.toBuffer(), assetMint.toBuffer()],
    DEB8_PROGRAM_ID
  );
}

export async function buildRecordVerdictInstruction(params: {
  authority: PublicKey;
  assetMint: PublicKey;
  symbol: string;
  verdict: JudgeVerdict;
  conviction: number;
  riskClearance: RiskClearance;
  priceUsd: number;
  evidenceHashHex: string;
}): Promise<TransactionInstruction> {
  const sym = (params.symbol.trim() || "TOKEN").slice(0, 16);
  const symBytes = new TextEncoder().encode(sym);
  const disc = await sha256First8("global:record_verdict");

  // Layout: 8 disc + 32 mint + 4 symLen + sym + 1 verdict + 1 conviction + 1 risk + 8 priceMicro + 32 hash
  const totalLen = 8 + 32 + 4 + symBytes.length + 1 + 1 + 1 + 8 + 32;
  const buf = new Uint8Array(totalLen);
  const view = new DataView(buf.buffer);

  let offset = 0;
  buf.set(disc, offset);
  offset += 8;

  buf.set(params.assetMint.toBytes(), offset);
  offset += 32;

  view.setUint32(offset, symBytes.length, true);
  offset += 4;
  buf.set(symBytes, offset);
  offset += symBytes.length;

  view.setUint8(offset, verdictToU8(params.verdict));
  offset += 1;

  view.setUint8(
    offset,
    Math.max(0, Math.min(100, Math.round(params.conviction)))
  );
  offset += 1;

  view.setUint8(offset, riskToU8(params.riskClearance));
  offset += 1;

  const priceMicro = BigInt(
    Math.max(0, Math.round(params.priceUsd * 1_000_000))
  );
  view.setBigUint64(offset, priceMicro, true);
  offset += 8;

  buf.set(hexToBytes32(params.evidenceHashHex), offset);

  const [verdictPda] = deriveVerdictPda(params.authority, params.assetMint);

  return new TransactionInstruction({
    programId: DEB8_PROGRAM_ID,
    keys: [
      { pubkey: verdictPda, isSigner: false, isWritable: true },
      { pubkey: params.authority, isSigner: true, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data: Buffer.from(buf),
  });
}

export interface OnChainVerdictRecord {
  pda: string;
  authority: string;
  assetMint: string;
  symbol: string;
  verdict: JudgeVerdict;
  conviction: number;
  riskClearance: RiskClearance;
  priceUsdAtCall: number;
  evidenceHash: string;
  recordedAt: string;
}

export function decodeVerdictRecord(
  pda: PublicKey,
  data: Buffer
): OnChainVerdictRecord | null {
  try {
    if (data.length < 8 + 32 + 32 + 4 + 1 + 1 + 1 + 8 + 32 + 8 + 1) return null;
    const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
    let offset = 8;

    const authority = new PublicKey(
      data.subarray(offset, offset + 32)
    ).toBase58();
    offset += 32;

    const assetMint = new PublicKey(
      data.subarray(offset, offset + 32)
    ).toBase58();
    offset += 32;

    const symLen = view.getUint32(offset, true);
    offset += 4;
    if (symLen > 32 || offset + symLen + 52 > data.length) return null;
    const symbol = new TextDecoder().decode(
      data.subarray(offset, offset + symLen)
    );
    offset += symLen;

    const verdict = u8ToVerdict(view.getUint8(offset));
    offset += 1;
    const conviction = view.getUint8(offset);
    offset += 1;
    const riskClearance = u8ToRisk(view.getUint8(offset));
    offset += 1;
    const priceMicro = Number(view.getBigUint64(offset, true));
    offset += 8;
    const evidenceHash = bytesToHex(data.subarray(offset, offset + 32));
    offset += 32;
    const recordedTs = Number(view.getBigInt64(offset, true));

    return {
      pda: pda.toBase58(),
      authority,
      assetMint,
      symbol,
      verdict,
      conviction,
      riskClearance,
      priceUsdAtCall: priceMicro / 1_000_000,
      evidenceHash,
      recordedAt: new Date(recordedTs * 1000).toISOString(),
    };
  } catch {
    return null;
  }
}

export async function fetchOnChainVerdicts(): Promise<OnChainVerdictRecord[]> {
  try {
    const conn = new Connection(DEVNET_RPC_URL, "confirmed");
    const accounts = await conn.getProgramAccounts(DEB8_PROGRAM_ID);
    const out: OnChainVerdictRecord[] = [];
    for (const acc of accounts) {
      const dec = decodeVerdictRecord(acc.pubkey, acc.account.data);
      if (dec) out.push(dec);
    }
    return out.sort(
      (a, b) =>
        new Date(b.recordedAt).getTime() - new Date(a.recordedAt).getTime()
    );
  } catch {
    return [];
  }
}
