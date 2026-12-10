/**
 * Model Context Protocol (MCP) JSON-RPC 2.0 HTTP endpoint for deb8.
 * Allows Claude Code, Cursor, and autonomous Solana trading agents to invoke:
 *   - deb8_run_debate(mint)
 *   - deb8_autonomous_scout()
 */

import { NextRequest, NextResponse } from "next/server";
import {
  collectAssetEvidence,
  fetchSolanaWalletIntelligence,
  fetchTrendingSolanaCandidates,
} from "@/lib/coingecko";
import { runAdversarialDebate } from "@/lib/debate-engine";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

const TOOLS = [
  {
    name: "deb8_run_debate",
    description:
      "Run a grounded 4-agent adversarial debate (Bull, Bear, Risk, Judge) on any Solana token mint using live CoinGecko Analyst API data. Returns verdict (BUY|WATCH|AVOID), conviction score, risk clearance, and SHA-256 evidence hash.",
    inputSchema: {
      type: "object",
      properties: {
        mint: {
          type: "string",
          description: "Solana SPL token mint address (e.g. JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN)",
        },
      },
      required: ["mint"],
    },
  },
  {
    name: "deb8_autonomous_scout",
    description:
      "Autonomously scan trending Solana DEX pools via CoinGecko API and run full Bull vs Bear vs Risk vs Judge debates on the top 3 active tokens.",
    inputSchema: {
      type: "object",
      properties: {},
    },
  },
  {
    name: "deb8_analyze_wallet",
    description:
      "Analyze any Solana wallet using CoinGecko's Solana Wallet Data API (balances, pool liquidity reserves, realized/unrealized PnL, and Smart Money classification).",
    inputSchema: {
      type: "object",
      properties: {
        address: {
          type: "string",
          description: "Solana wallet public address (Base58)",
        },
      },
      required: ["address"],
    },
  },
];

export async function OPTIONS() {
  return new NextResponse(null, { headers: CORS_HEADERS });
}

export async function GET() {
  return NextResponse.json(
    {
      name: "deb8-mcp-server",
      version: "1.0.0",
      protocol: "MCP JSON-RPC 2.0 (Streamable HTTP)",
      tools: TOOLS,
    },
    { headers: CORS_HEADERS }
  );
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const id = body?.id ?? null;
    const method = body?.method;
    const params = body?.params ?? {};

    if (method === "initialize") {
      return NextResponse.json(
        {
          jsonrpc: "2.0",
          id,
          result: {
            protocolVersion: "2024-11-05",
            serverInfo: { name: "deb8-mcp-server", version: "1.0.0" },
            capabilities: { tools: {} },
          },
        },
        { headers: CORS_HEADERS }
      );
    }

    if (method === "tools/list") {
      return NextResponse.json(
        {
          jsonrpc: "2.0",
          id,
          result: { tools: TOOLS },
        },
        { headers: CORS_HEADERS }
      );
    }

    if (method === "tools/call") {
      const toolName = params?.name;
      const args = params?.arguments ?? {};

      if (toolName === "deb8_run_debate") {
        const mint = String(args?.mint ?? "").trim();
        if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(mint)) {
          return NextResponse.json(
            {
              jsonrpc: "2.0",
              id,
              error: {
                code: -32602,
                message: "Valid Base58 Solana mint address is required",
              },
            },
            { status: 400, headers: CORS_HEADERS }
          );
        }
        const evidence = await collectAssetEvidence(mint);
        const session = await runAdversarialDebate(evidence);
        return NextResponse.json(
          {
            jsonrpc: "2.0",
            id,
            result: {
              content: [
                {
                  type: "text",
                  text: JSON.stringify(
                    {
                      asset: `${session.evidence.name} (${session.evidence.symbol})`,
                      mint: session.evidence.mint,
                      verdict: session.judge.verdict,
                      conviction: session.judge.conviction,
                      riskClearance: session.judge.riskClearance,
                      swapAllowed: session.judge.swapAllowed,
                      headline: session.judge.headline,
                      rationale: session.judge.rationale,
                      bullScore: session.bull.score,
                      bearScore: session.bear.score,
                      safetyScore: session.risk.score,
                      evidenceHash: session.evidence.evidenceHash,
                      citations: session.evidence.citations,
                      attribution: "Data by CoinGecko API",
                    },
                    null,
                    2
                  ),
                },
              ],
            },
          },
          { headers: CORS_HEADERS }
        );
      }

      if (toolName === "deb8_autonomous_scout") {
        const candidates = await fetchTrendingSolanaCandidates(3);
        const sessions = await Promise.all(
          candidates.map(async (c) =>
            runAdversarialDebate(await collectAssetEvidence(c.mint))
          )
        );
        return NextResponse.json(
          {
            jsonrpc: "2.0",
            id,
            result: {
              content: [
                {
                  type: "text",
                  text: JSON.stringify(
                    sessions.map((s) => ({
                      symbol: s.evidence.symbol,
                      mint: s.evidence.mint,
                      verdict: s.judge.verdict,
                      conviction: s.judge.conviction,
                      riskClearance: s.judge.riskClearance,
                      headline: s.judge.headline,
                      evidenceHash: s.evidence.evidenceHash,
                    })),
                    null,
                    2
                  ),
                },
              ],
            },
          },
          { headers: CORS_HEADERS }
        );
      }

      if (toolName === "deb8_analyze_wallet") {
        const address = String(args?.address ?? "").trim();
        if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address)) {
          return NextResponse.json(
            {
              jsonrpc: "2.0",
              id,
              error: {
                code: -32602,
                message: "Valid Base58 Solana wallet address is required",
              },
            },
            { status: 400, headers: CORS_HEADERS }
          );
        }
        const intel = await fetchSolanaWalletIntelligence(address);
        return NextResponse.json(
          {
            jsonrpc: "2.0",
            id,
            result: {
              content: [
                {
                  type: "text",
                  text: JSON.stringify(intel, null, 2),
                },
              ],
            },
          },
          { headers: CORS_HEADERS }
        );
      }

      return NextResponse.json(
        {
          jsonrpc: "2.0",
          id,
          error: { code: -32601, message: `Unknown tool: ${toolName}` },
        },
        { status: 404, headers: CORS_HEADERS }
      );
    }

    return NextResponse.json(
      {
        jsonrpc: "2.0",
        id,
        error: { code: -32601, message: `Method not found: ${method}` },
      },
      { status: 404, headers: CORS_HEADERS }
    );
  } catch (err) {
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        id: null,
        error: {
          code: -32000,
          message: err instanceof Error ? err.message : "MCP internal error",
        },
      },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}
