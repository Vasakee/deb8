/**
 * Server-side CoinGecko Analyst API Evidence Collector for deb8.
 * Gathers verifiable market, pool, OHLCV, holder, security, and trade data
 * so every agent argument cites an exact, traceable CoinGecko metric.
 */

import crypto from "node:crypto";

const PRO_BASE = "https://pro-api.coingecko.com/api/v3";
const PUBLIC_BASE = "https://api.coingecko.com/api/v3";

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

const cache = new Map<string, CacheEntry<unknown>>();

export function hasAnalystKey(): boolean {
  const key = process.env.COINGECKO_API_KEY?.trim();
  return Boolean(key && key !== "your_coingecko_analyst_api_key_here");
}

export async function cgFetch<T>(
  path: string,
  ttlSeconds = 60
): Promise<{ data: T; source: "coingecko-analyst" | "coingecko-public" }> {
  const usePro = hasAnalystKey();
  const cacheKey = `${usePro ? "pro" : "pub"}:${path}`;
  const now = Date.now();
  const hit = cache.get(cacheKey);
  if (hit && hit.expiresAt > now) {
    return {
      data: hit.data as T,
      source: usePro ? "coingecko-analyst" : "coingecko-public",
    };
  }

  const headers: Record<string, string> = { Accept: "application/json" };
  if (usePro && process.env.COINGECKO_API_KEY) {
    headers["x-cg-pro-api-key"] = process.env.COINGECKO_API_KEY.trim();
  }

  const res = await fetch(`${usePro ? PRO_BASE : PUBLIC_BASE}${path}`, {
    headers,
    next: { revalidate: ttlSeconds },
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`CoinGecko ${res.status} on ${path}: ${body.slice(0, 160)}`);
  }

  const data = (await res.json()) as T;
  cache.set(cacheKey, { data, expiresAt: now + ttlSeconds * 1000 });
  return {
    data,
    source: usePro ? "coingecko-analyst" : "coingecko-public",
  };
}

export interface EvidenceCitation {
  id: string;
  label: string;
  value: string;
  endpoint: string;
}

export interface AssetEvidenceBundle {
  mint: string;
  name: string;
  symbol: string;
  imageUrl: string | null;
  priceUsd: number;
  fdvUsd: number | null;
  change1hPct: number | null;
  change24hPct: number | null;
  change7dPct: number | null;
  liquidityUsd: number;
  volume24hUsd: number;
  volumeToLiquidityRatio: number;
  poolAddress: string | null;
  dexName: string | null;
  poolAgeDays: number | null;
  buys24h: number;
  sells24h: number;
  buySellRatio: number;
  top10HolderPct: number | null;
  mintAuthorityActive: boolean;
  freezeAuthorityActive: boolean;
  gtScore: number | null;
  isCanonical: boolean;
  ohlcvCloses: number[];
  volatilityPct: number | null;
  citations: EvidenceCitation[];
  evidenceHash: string;
  dataSource: "coingecko-analyst" | "coingecko-public";
  fetchedAt: string;
}

export interface TrendingPoolCandidate {
  mint: string;
  poolAddress: string;
  symbol: string;
  name: string;
  imageUrl: string | null;
  liquidityUsd: number;
  volume24hUsd: number;
  change24hPct: number | null;
  buys24h: number;
  sells24h: number;
}

const CANONICAL_ASSETS: Record<
  string,
  { name: string; symbol: string; cgId: string }
> = {
  So11111111111111111111111111111111111111112: {
    name: "Solana",
    symbol: "SOL",
    cgId: "solana",
  },
  JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN: {
    name: "Jupiter",
    symbol: "JUP",
    cgId: "jupiter-exchange-solana",
  },
  DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263: {
    name: "Bonk",
    symbol: "BONK",
    cgId: "bonk",
  },
  HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3: {
    name: "Pyth Network",
    symbol: "PYTH",
    cgId: "pyth-network",
  },
  jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL: {
    name: "Jito",
    symbol: "JTO",
    cgId: "jito-governance-token",
  },
  EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm: {
    name: "dogwifhat",
    symbol: "WIF",
    cgId: "dogwifcoin",
  },
  rndrizKT3MK1iimdxRdWabcF7Zg7AR5T4nud4EkHBof: {
    name: "Render",
    symbol: "RENDER",
    cgId: "render-token",
  },
};

export function fmtUsd(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n) || n <= 0) return "$0";
  if (n >= 1_000_000_000) return `$${(n / 1_000_000_000).toFixed(2)}B`;
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(1)}K`;
  if (n >= 1) return `$${n.toFixed(2)}`;
  if (n >= 0.01) return `$${n.toFixed(4)}`;
  return `$${n.toFixed(6)}`;
}

function num(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export async function collectAssetEvidence(
  mint: string
): Promise<AssetEvidenceBundle> {
  const cleanMint = mint.trim();
  const canonical = CANONICAL_ASSETS[cleanMint];

  const [infoRes, poolsRes] = await Promise.allSettled([
    cgFetch<{
      data?: {
        attributes?: {
          name?: string;
          symbol?: string;
          image_url?: string;
          price_usd?: string;
          fdv_usd?: string;
          total_reserve_in_usd?: string;
          volume_usd?: { h24?: string };
          gt_score?: number;
          holders?: { distribution_percentage?: { top_10?: string | number } };
          mint_authority?: string | boolean | null;
          freeze_authority?: string | boolean | null;
        };
      };
    }>(`/onchain/networks/solana/tokens/${encodeURIComponent(cleanMint)}/info`, 180),
    cgFetch<{
      data?: Array<{
        attributes: {
          address: string;
          name: string;
          base_token_price_usd?: string;
          reserve_in_usd?: string;
          pool_created_at?: string;
          volume_usd?: { h24?: string };
          price_change_percentage?: { h1?: string; h24?: string };
          transactions?: { h24?: { buys?: number; sells?: number } };
        };
        relationships?: { dex?: { data?: { id?: string } } };
      }>;
      included?: Array<{
        attributes?: {
          address?: string;
          name?: string;
          symbol?: string;
          image_url?: string;
        };
      }>;
    }>(
      `/onchain/networks/solana/tokens/${encodeURIComponent(cleanMint)}/pools?include=base_token,quote_token`,
      60
    ),
  ]);

  let source: "coingecko-analyst" | "coingecko-public" = hasAnalystKey()
    ? "coingecko-analyst"
    : "coingecko-public";

  const info =
    infoRes.status === "fulfilled"
      ? ((source = infoRes.value.source), infoRes.value.data?.data?.attributes)
      : undefined;

  const pools =
    poolsRes.status === "fulfilled"
      ? ((source = poolsRes.value.source), poolsRes.value.data?.data ?? [])
      : [];

  const incToken =
    poolsRes.status === "fulfilled"
      ? (poolsRes.value.data?.included ?? []).find(
          (t) => t.attributes?.address?.toLowerCase() === cleanMint.toLowerCase()
        )
      : undefined;

  const topPool = [...pools].sort(
    (a, b) =>
      (num(b.attributes.reserve_in_usd) ?? 0) -
      (num(a.attributes.reserve_in_usd) ?? 0)
  )[0];

  const name =
    info?.name ||
    incToken?.attributes?.name ||
    canonical?.name ||
    `Token ${cleanMint.slice(0, 4)}…${cleanMint.slice(-4)}`;
  const symbol =
    info?.symbol ||
    incToken?.attributes?.symbol ||
    canonical?.symbol ||
    "TOKEN";
  const imageUrl = info?.image_url || incToken?.attributes?.image_url || null;

  const priceUsd =
    num(info?.price_usd) ?? num(topPool?.attributes.base_token_price_usd) ?? 0;
  const fdvUsd = num(info?.fdv_usd);
  const liquidityUsd =
    num(topPool?.attributes.reserve_in_usd) ??
    num(info?.total_reserve_in_usd) ??
    0;
  const volume24hUsd =
    num(topPool?.attributes.volume_usd?.h24) ??
    num(info?.volume_usd?.h24) ??
    0;
  const change1hPct = num(topPool?.attributes.price_change_percentage?.h1);
  const change24hPct = num(topPool?.attributes.price_change_percentage?.h24);

  const createdAt = topPool?.attributes.pool_created_at;
  const poolAgeDays = createdAt
    ? Math.max(
        0,
        Math.floor((Date.now() - new Date(createdAt).getTime()) / 86_400_000)
      )
    : null;

  const buys24h = topPool?.attributes.transactions?.h24?.buys ?? 0;
  const sells24h = topPool?.attributes.transactions?.h24?.sells ?? 0;
  const buySellRatio = Number((buys24h / Math.max(1, sells24h)).toFixed(2));
  const volumeToLiquidityRatio = Number(
    (volume24hUsd / Math.max(1, liquidityUsd)).toFixed(2)
  );

  const top10HolderPct = num(info?.holders?.distribution_percentage?.top_10);
  const mintAuthorityActive = Boolean(
    info?.mint_authority && info.mint_authority !== "null"
  );
  const freezeAuthorityActive = Boolean(
    info?.freeze_authority && info.freeze_authority !== "null"
  );
  const gtScore = num(info?.gt_score);

  // Fetch 14-day OHLCV for real historical momentum & volatility
  let ohlcvCloses: number[] = [];
  if (topPool?.attributes.address) {
    try {
      const ohlcvRes = await cgFetch<{
        data?: {
          attributes?: {
            ohlcv_list?: Array<[number, number, number, number, number, number]>;
          };
        };
      }>(
        `/onchain/networks/solana/pools/${encodeURIComponent(topPool.attributes.address)}/ohlcv/day?limit=14`,
        180
      );
      const list = ohlcvRes.data?.data?.attributes?.ohlcv_list ?? [];
      ohlcvCloses = [...list].reverse().map((c) => c[4]);
    } catch {
      ohlcvCloses = [];
    }
  }

  let change7dPct: number | null = null;
  let volatilityPct: number | null = null;
  if (ohlcvCloses.length >= 2) {
    const startIdx = Math.max(0, ohlcvCloses.length - 8);
    const startP = ohlcvCloses[startIdx];
    const endP = ohlcvCloses[ohlcvCloses.length - 1];
    if (startP > 0) {
      change7dPct = Number((((endP - startP) / startP) * 100).toFixed(2));
    }
    const minP = Math.min(...ohlcvCloses);
    const maxP = Math.max(...ohlcvCloses);
    if (minP > 0) {
      volatilityPct = Number((((maxP - minP) / minP) * 100).toFixed(1));
    }
  }

  const citations: EvidenceCitation[] = [
    {
      id: "price",
      label: "Spot Price",
      value: fmtUsd(priceUsd),
      endpoint: `/onchain/networks/solana/tokens/${cleanMint.slice(0, 6)}…/info`,
    },
    {
      id: "liquidity",
      label: "Top Pool Liquidity",
      value: fmtUsd(liquidityUsd),
      endpoint: `/onchain/networks/solana/tokens/${cleanMint.slice(0, 6)}…/pools`,
    },
    {
      id: "volume",
      label: "24h DEX Volume",
      value: fmtUsd(volume24hUsd),
      endpoint: `/onchain/networks/solana/tokens/${cleanMint.slice(0, 6)}…/pools`,
    },
    {
      id: "orderflow",
      label: "24h Order Flow",
      value: `${buys24h.toLocaleString()} buys / ${sells24h.toLocaleString()} sells (${buySellRatio}x)`,
      endpoint: `/onchain/networks/solana/tokens/${cleanMint.slice(0, 6)}…/pools`,
    },
    {
      id: "age",
      label: "Pool Age",
      value: poolAgeDays !== null ? `${poolAgeDays} days` : "Unverified",
      endpoint: `/onchain/networks/solana/tokens/${cleanMint.slice(0, 6)}…/pools`,
    },
    {
      id: "change24h",
      label: "24h Price Move",
      value:
        change24hPct !== null
          ? `${change24hPct >= 0 ? "+" : ""}${change24hPct.toFixed(2)}%`
          : "N/A",
      endpoint: `/onchain/networks/solana/tokens/${cleanMint.slice(0, 6)}…/pools`,
    },
    {
      id: "change7d",
      label: "7d OHLCV Trend",
      value:
        change7dPct !== null
          ? `${change7dPct >= 0 ? "+" : ""}${change7dPct.toFixed(2)}%`
          : "N/A",
      endpoint: `/onchain/networks/solana/pools/…/ohlcv/day`,
    },
    {
      id: "holders",
      label: "Top-10 Holders",
      value:
        top10HolderPct !== null ? `${top10HolderPct.toFixed(1)}%` : "Not reported",
      endpoint: `/onchain/networks/solana/tokens/${cleanMint.slice(0, 6)}…/info`,
    },
    {
      id: "authorities",
      label: "Token Authorities",
      value: `Mint: ${mintAuthorityActive ? "Active" : "Revoked"} · Freeze: ${freezeAuthorityActive ? "Active" : "Revoked"}`,
      endpoint: `/onchain/networks/solana/tokens/${cleanMint.slice(0, 6)}…/info`,
    },
  ];

  const fetchedAt = new Date().toISOString();
  const hashPayload = JSON.stringify({
    mint: cleanMint,
    priceUsd,
    liquidityUsd,
    volume24hUsd,
    buys24h,
    sells24h,
    poolAgeDays,
    top10HolderPct,
    mintAuthorityActive,
    freezeAuthorityActive,
    day: fetchedAt.slice(0, 10),
  });
  const evidenceHash = crypto
    .createHash("sha256")
    .update(hashPayload)
    .digest("hex");

  return {
    mint: cleanMint,
    name,
    symbol,
    imageUrl,
    priceUsd,
    fdvUsd,
    change1hPct,
    change24hPct,
    change7dPct,
    liquidityUsd,
    volume24hUsd,
    volumeToLiquidityRatio,
    poolAddress: topPool?.attributes.address ?? null,
    dexName: topPool?.relationships?.dex?.data?.id ?? null,
    poolAgeDays,
    buys24h,
    sells24h,
    buySellRatio,
    top10HolderPct,
    mintAuthorityActive,
    freezeAuthorityActive,
    gtScore,
    isCanonical: Boolean(canonical),
    ohlcvCloses,
    volatilityPct,
    citations,
    evidenceHash,
    dataSource: source,
    fetchedAt,
  };
}

/**
 * Fetches live trending Solana pools for deb8's Autonomous Scout mode.
 */
export async function fetchTrendingSolanaCandidates(
  limit = 6
): Promise<TrendingPoolCandidate[]> {
  const res = await cgFetch<{
    data?: Array<{
      attributes: {
        address: string;
        name: string;
        reserve_in_usd?: string;
        volume_usd?: { h24?: string };
        price_change_percentage?: { h24?: string };
        transactions?: { h24?: { buys?: number; sells?: number } };
      };
      relationships?: { base_token?: { data?: { id?: string } } };
    }>;
    included?: Array<{
      id: string;
      attributes?: {
        address?: string;
        name?: string;
        symbol?: string;
        image_url?: string;
      };
    }>;
  }>("/onchain/networks/solana/trending_pools?include=base_token,quote_token", 90);

  const out: TrendingPoolCandidate[] = [];
  const seenMints = new Set<string>();

  for (const pool of res.data?.data ?? []) {
    const baseId = pool.relationships?.base_token?.data?.id ?? "";
    if (!baseId.startsWith("solana_")) continue;
    const mint = baseId.slice("solana_".length);
    if (seenMints.has(mint)) continue;
    seenMints.add(mint);

    const inc = res.data?.included?.find((t) => t.id === baseId);
    const symbol =
      inc?.attributes?.symbol || pool.attributes.name.split("/")[0]?.trim() || "TOKEN";
    const name = inc?.attributes?.name || symbol;
    out.push({
      mint,
      poolAddress: pool.attributes.address,
      symbol,
      name,
      imageUrl: inc?.attributes?.image_url || null,
      liquidityUsd: num(pool.attributes.reserve_in_usd) ?? 0,
      volume24hUsd: num(pool.attributes.volume_usd?.h24) ?? 0,
      change24hPct: num(pool.attributes.price_change_percentage?.h24),
      buys24h: pool.attributes.transactions?.h24?.buys ?? 0,
      sells24h: pool.attributes.transactions?.h24?.sells ?? 0,
    });
    if (out.length >= limit) break;
  }

  return out;
}
