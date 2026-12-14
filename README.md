# deb8 — Adversarial Multi-Agent Crypto Research Court on Solana

> **Long Tail: A CoinGecko API Hackathon on Solana (AI Agents Track)**  
> Bull vs. Bear vs. Risk vs. Quant vs. Judge — autonomous AI agents that argue over live **CoinGecko API** market data, cite every figure, commit verdicts permanently on **Solana**, execute safety-gated **Jupiter** trades with 8-second Take-Profit / Stop-Loss monitoring, and expose a live **MCP Server** for other AI agents.

---

## Why deb8?

Most crypto AI agents are single-prompt chatbots that agree with whatever the user wants to hear and hallucinate market statistics.

**deb8** replaces single-agent sycophancy with an **adversarial multi-agent courtroom** strictly bound to live **CoinGecko Analyst API** data:
- **Zero invented numbers:** Every agent claim attaches clickable CoinGecko citation pills (`[CG: Top Pool Liquidity $1.65M]`, `[CG: 24h Order Flow 688/679]`, `[CG: Top-10 Holders 28.4%]`) tied to a deterministic **SHA-256 Evidence Hash**.
- **Hard Risk Veto:** If the **Risk & On-Chain Agent** detects thin liquidity, active freeze authority, or extreme whale concentration, it **blocks** autonomous trade execution regardless of hype.
- **Autonomous & Composable:** Runs on its own via **Autonomous Scout** (scanning live trending Solana DEX pools), manages open positions with **8-second live CoinGecko TP/SL polling**, and exposes a **JSON-RPC 2.0 MCP Server** (`/api/mcp`) so Claude Code, Cursor, or any Solana trading bot can call `deb8` before deploying capital.
- **On-Chain Accountability:** Commits the Judge's verdict, conviction score, call-time price, and 32-byte SHA-256 evidence hash to a custom **Anchor Rust program** deployed live on **Solana Devnet**.

---

## Screenshots

| Adversarial Courtroom (Judge Verdict + Bull vs. Bear) | Risk Audit, 8s Auto-Pilot TP/SL & Cross-Examination |
| :---: | :---: |
| ![deb8 Courtroom](docs/screenshots/01-courtroom.png) | ![deb8 Risk & Auto-Pilot](docs/screenshots/02-risk-autopilot.png) |

| Autonomous Solana Pool Scout | Live JSON-RPC 2.0 MCP Server & Tester |
| :---: | :---: |
| ![deb8 Autonomous Scout](docs/screenshots/03-scout.png) | ![deb8 MCP Server](docs/screenshots/04-mcp.png) |

---

## Core Features

### 1. User-Configurable Multi-Agent Courtroom (`Courtroom`)
Paste any Solana token mint address (or select presets like `JUP`, `BONK`, `PYTH`, `JTO`, `WIF`, `SOL`) and customize your courtroom panel:
- **Bull Agent:** Builds the strongest upside thesis using liquidity depth, 24h volume turnover, buyer dominance, and pool longevity.
- **Bear Agent:** Attacks the bull thesis using 24h/7d drawdowns, seller pressure, 14-day OHLCV volatility, and shallow-pool exit risk.
- **Risk & On-Chain Agent:** Audits hard Solana safety gates (`PASS`, `CAUTION`, `BLOCK`) across pool liquidity, mint/freeze authority status, top-10 holder concentration, and pool age.
- **Quant & Historian Agent:** Evaluates volume-to-liquidity capital efficiency, 14-day peak-to-trough volatility vs. 7-day trend, and order-flow skew.
- **Round-2 Cross-Agent Rebuttals:** After opening statements, agents directly cross-attack each other's specific CoinGecko metrics (Bull vs. Bear, Risk vs. Bull, Quant vs. Bear) before the Judge rules.
- **Executive Judge's Bench:** Weighs all cited arguments and rebuttals, explicitly **strikes down weak or generic claims**, and issues a structured **`BUY` | `WATCH` | `AVOID`** ruling with a `0–100%` conviction meter and telemetry strip.
- **Human Counsel Mode:** Users can toggle which agents sit on the panel and step into the courtroom as **Argue Bull** or **Argue Bear** to submit their own thesis for the Judge to weigh against live CoinGecko data.
- **Light & Midnight Obsidian Dark Mode + 6-Step Platform Tour:** Instant theme switcher and an interactive walkthrough modal explaining every agent, Auto-Pilot, Smart Money, and MCP.

### 2. 4-Agent Interactive Cross-Examination (`/api/debate/challenge`)
Challenge the **Bull**, **Bear**, **Risk**, or **Quant** agent with custom follow-up questions (or quick prompts like *"Are whales or freeze authority risky?"* or *"Why shouldn't I buy this dip?"*) and get strictly cited CoinGecko rebuttals — powered by live **Gemini / OpenAI** when configured, with a topic-aware grounded CoinGecko fallback.

### 3. Full E2E Auto-Pilot Trade & 8-Second Take-Profit / Stop-Loss Agent (`AutoPilotPanel`)
Configure your execution rules directly after any debate:
- **Min Judge Conviction (%)**, **Position Size (SOL)**, **Take Profit (+%)**, and **Stop Loss (-%)** — displaying exact **TP Target ($)** and **SL Floor ($)** prices.
- **Two Real Execution Modes:**
  - **Auto Paper (Hands-Free):** Automatically enters if Judge Conviction meets your threshold and Risk Gate is cleared, polls live CoinGecko spot prices **every 8 seconds** (`/api/price`) with **2-tick confirmation** to filter wicks, and autonomously closes on TP or SL with a live terminal log.
  - **Live Jupiter (Non-Custodial):** Verifies your real SOL wallet balance before entry, routes real `SOL → Token` swaps via Jupiter (with Base58 mint validation & `priceImpactPct <= 5%` safety cap), tracks live CoinGecko PnL against your TP/SL targets, and builds **real reverse `Token → SOL` Jupiter exit swaps** (checking your live SPL token balance on-chain) when closing or taking profit.
- **Persistent Positions & Closed Trade History:** Open/closed positions and recent trade history persist across page reloads in `localStorage`, with clickable Solscan Entry & Exit transaction links.
- **Risk Agent Veto:** Auto-Pilot automatically locks if the Risk Agent returns `BLOCK`.

### 4. Smart Money Solana Wallet Profiler (`Smart Money` tab & `/api/wallet`)
Powered by **CoinGecko's brand-new Solana Wallet Data API** (`/onchain/wallets/{address}/balances?networks=solana` + `/pnl?networks=solana`):
- Paste any Solana wallet address (or pick curated whale presets) to inspect real SPL token holdings, USD valuations, 24h changes, pool liquidity depth, realized/unrealized PnL, and concentration risk.
- Click any holding in a whale's portfolio to immediately put that token on trial in the **Courtroom**.

### 5. Autonomous Solana Pool Scout (`/api/scout`)
Independently fetches live trending Solana DEX pools from CoinGecko's Analyst API and runs full multi-agent debates on the top active markets without human prompting — clicking any card opens the full courtroom transcript.

### 6. Live MCP Server (`/api/mcp` — JSON-RPC 2.0 Streamable HTTP)
Connect `deb8` directly to **Claude Code**, **Cursor**, or any autonomous Solana trading agent:

```bash
claude mcp add --transport http deb8 https://your-deb8-url.vercel.app/api/mcp
```

Exposed MCP tools:
- `deb8_run_debate(mint)` — Runs a full Bull/Bear/Risk/Quant/Judge debate (including Round-2 rebuttals) on any Solana token mint and returns verdict, conviction, risk clearance, `swapAllowed`, SHA-256 evidence hash, and CoinGecko citations.
- `deb8_autonomous_scout()` — Autonomously scans trending Solana pools and returns grounded verdicts for the top 3 active tokens.
- `deb8_analyze_wallet(address)` — Profiles any Solana wallet via CoinGecko's Solana Wallet Data API, returning top holdings, total USD value, PnL, and Smart Money risk signals.

---

## How CoinGecko API Is Used

All CoinGecko requests execute **server-side** through Next.js Route Handlers (`src/lib/coingecko.ts`) with the `x-cg-pro-api-key` header, 8-second `AbortSignal` timeouts, and bounded TTL caching so API keys are never exposed to the client.

| Feature | CoinGecko Endpoint | Data Used | Cache TTL |
| :--- | :--- | :--- | :--- |
| **Token Metadata, Holders & Security** | `GET /onchain/networks/solana/tokens/{mint}/info` | Spot price, FDV, mint/freeze authorities, top-10 holder %, GT score | `180s` |
| **Top DEX Pool Liquidity & Order Flow** | `GET /onchain/networks/solana/tokens/{mint}/pools?include=base_token,quote_token` | Top pool reserves (USD), pool creation date, 24h volume, 1h/24h price change, 24h buys/sells | `60s` |
| **Historical OHLCV & Volatility** | `GET /onchain/networks/solana/pools/{pool}/ohlcv/day?limit=14` | 14-day daily closes for 7-day trend & peak-to-trough volatility | `180s` |
| **Smart Money Solana Wallet Balances** | `GET /onchain/wallets/{address}/balances?networks=solana` | Live SPL & SOL balances, USD valuation, 24h delta, top pool reserves | `60s` |
| **Smart Money Solana Wallet PnL** | `GET /onchain/wallets/{address}/pnl?networks=solana` | Realized & unrealized wallet PnL metrics | `60s` |
| **Autonomous Pool Scout** | `GET /onchain/networks/solana/trending_pools?include=base_token,quote_token` | Live trending Solana DEX pools & base token mints | `90s` |
| **8-Second Auto-Pilot Price Monitor** | `GET /onchain/simple/networks/solana/token_price/{mint}?include_24hr_price_change=true` | Low-latency live spot price for Take-Profit / Stop-Loss & on-chain verdict PnL | `8s` |

*All market and onchain data is attributed to **CoinGecko API** in the Evidence Ledger, MCP responses, and global footer.*

---

## How Solana Is Used

1. **Custom Anchor Rust Program (`anchor/programs/deb8_verdicts/src/lib.rs`):**
   - **Deployed Live on Solana Devnet**
   - **Program ID:** `5WDYnoR7sUgJG1oBtpHt7xW75Q3Zf27TrPisXvXL3muA`
   - **Deploy Transaction:** [View on Solscan Devnet](https://solscan.io/tx/XWhf9FPB9Kp1rTuHCrkPDGVxtwkwARkkCMJbCgyqBpg7NdvpuUXVKGcL4mdehHpzsP9QHVV4BQ41r16YP7i4F2C?cluster=devnet)
   - **Live On-Chain Verdicts Committed on Devnet:**
     - `JUP` (`BUY 84%` @ `$0.2007`): [Solscan Tx](https://solscan.io/tx/4uAZczqx4pWjmHQd4tWWBKuKf6d6nFZugzZRoqvQoCFijKceTURyxQTgeCXAxSnSsP7wdeQ8Ka5RLsqa6THHWvJn?cluster=devnet)
     - `BONK` (`WATCH 68%` @ `$0.00000188`): [Solscan Tx](https://solscan.io/tx/32ruEqxEFYkCbHuTSu9YCwDo46Rt3oCm2NQeDTkQPP6aHHcgg87Us583boWyJYS2V7tUdv9CFbrUVYtkNrJYDZiE?cluster=devnet)
     - `PYTH` (`BUY 79%` @ `$0.0429`): [Solscan Tx](https://solscan.io/tx/2Zrpq3uuepYkLN3wY1g3R25VYFPnGrjRZKgj4qTY1SK1isz2q7swa5QWcuyRrfhz5dtBJbmJJZGbkEYKbsT7EEzY?cluster=devnet)
   - **Instruction:** `record_verdict(asset_mint, symbol, verdict, conviction, risk_clearance, price_micro_usd, evidence_hash)` creates or updates a `VerdictRecord` PDA (`seeds = [b"verdict", authority, asset_mint]`) and emits a `VerdictCommitted` event — permanently recording what the AI agents called and at what exact price.
   - **Live On-Chain Accountability Log (`/api/verdicts`):** Decodes all real `VerdictRecord` PDAs from Solana Devnet via `getProgramAccounts` and computes live **PnL Since Call (%)** by comparing the on-chain call-time price against live CoinGecko spot prices.
2. **Jupiter Swap API (`/api/swap`):** Quotes and builds versioned Solana swap transactions (`SOL → Token` entries and reverse `Token → SOL` exits) gated by the Judge, Risk Agent, Base58 validation, and a `<= 5%` price impact cap.
3. **Solana Wallet Adapter (`@solana/wallet-adapter-react`):** Non-custodial Phantom & Solflare signing for on-chain verdict commits and live Jupiter swaps.

---

## Architecture

```mermaid
flowchart LR
    subgraph Clients ["Users & External AI Agents"]
        UI["deb8 Web / Mobile Courtroom"]
        MCPClient["Claude Code / Cursor / Trading Bots"]
    end

    subgraph Server ["Next.js API Layer (Server-Side)"]
        CG["CoinGecko Evidence Collector"]
        DE["4-Agent Debate + Cross-Exam Engine"]
        SC["Autonomous Pool Scout"]
        MCP["MCP JSON-RPC 2.0 Server (/api/mcp)"]
        PX["8s Spot Price Feed (/api/price)"]
        JUP["Jupiter Swap Builder (/api/swap)"]
        VR["Devnet PDA Reader (/api/verdicts)"]
    end

    subgraph External ["External & On-Chain"]
        CGAPI["CoinGecko Analyst API"]
        SOL["Solana Devnet Anchor Program\n(5WDYno...3muA)"]
        JUPAPI["Jupiter Aggregator"]
    end

    UI --> DE --> CG --> CGAPI
    UI --> SC --> CG
    UI --> PX --> CG
    UI --> JUP --> JUPAPI
    UI --> SOL
    UI --> VR --> SOL
    MCPClient --> MCP --> DE
```

### Repository Structure
```text
deb8/
├── anchor/
│   ├── Anchor.toml
│   └── programs/deb8_verdicts/src/lib.rs      # Rust Anchor program (VerdictRecord PDA)
├── docs/screenshots/                          # 1080p app screenshots
├── public/icon.svg                            # Scales of Justice deb8 mark
├── src/
│   ├── app/api/
│   │   ├── debate/route.ts                    # 4-agent adversarial debate endpoint
│   │   ├── debate/challenge/route.ts          # Interactive cross-examination endpoint
│   │   ├── scout/route.ts                     # Autonomous Solana pool scout
│   │   ├── mcp/route.ts                       # JSON-RPC 2.0 MCP server
│   │   ├── price/route.ts                     # 8-second live CoinGecko price feed
│   │   ├── swap/route.ts                      # Jupiter quote & swap builder
│   │   └── verdicts/route.ts                  # On-chain Devnet VerdictRecord PDA reader
│   ├── components/                            # Deb8App.tsx, AutoPilotPanel.tsx, SolanaProvider.tsx
│   └── lib/                                   # coingecko.ts, debate-engine.ts, verdict-program.ts
├── .env.example
└── README.md
```

---

## Local Setup

### Prerequisites
- Node.js `20+` and `pnpm`
- A **CoinGecko Analyst / Pro API key**
- Optional: `GEMINI_API_KEY` or `OPENAI_API_KEY` for live LLM-generated debate prose (falls back cleanly to the deterministic grounded engine if omitted)
- Optional: Solana RPC URLs (e.g., free [Helius](https://dashboard.helius.dev) Mainnet & Devnet endpoints)

### 1. Clone & Install
```bash
git clone https://github.com/Vasakee/deb8.git
cd deb8
pnpm install
```

### 2. Configure Environment Variables
```bash
cp .env.example .env.local
```

Update `.env.local` (never commit `.env.local` to git):

| Variable | Description |
| :--- | :--- |
| `COINGECKO_API_KEY` | Your CoinGecko Analyst / Pro API key (server-side only) |
| `GEMINI_API_KEY` | *(Optional)* Gemini API key for live LLM debate & cross-exam prose |
| `OPENAI_API_KEY` | *(Optional)* OpenAI API key for live LLM debate & cross-exam prose |
| `NEXT_PUBLIC_SOLANA_RPC_URL` | Solana Mainnet RPC URL (for Jupiter swaps) |
| `NEXT_PUBLIC_SOLANA_DEVNET_RPC_URL` | Solana Devnet RPC URL (for `VerdictRecord` PDAs) |
| `NEXT_PUBLIC_DEB8_PROGRAM_ID` | `5WDYnoR7sUgJG1oBtpHt7xW75Q3Zf27TrPisXvXL3muA` |
| `NEXT_PUBLIC_APP_URL` | Public app URL (`http://localhost:3004` locally or your Vercel URL) |

### 3. Run Locally
```bash
pnpm dev
```

### 4. Build & Deploy the Anchor Rust Program (Optional)
```bash
cd anchor
cargo build-sbf --arch v3 --sbf-out-dir target/deploy
solana program deploy target/deploy/deb8_verdicts.so \
  --program-id target/deploy/deb8_verdicts-keypair.json \
  --url "<YOUR_DEVNET_RPC_URL>" --with-compute-unit-price 50000
```

---

## Attribution
- Market and onchain data powered by **[CoinGecko API](https://www.coingecko.com/en/api)**.
- Built from December 1, 2026 onwards for **Long Tail: A CoinGecko API Hackathon on Solana (AI Agents Track)**.
