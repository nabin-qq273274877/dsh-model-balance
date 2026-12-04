# dsh-model-balance

[![npm](https://img.shields.io/npm/v/dsh-model-balance)](https://www.npmjs.com/package/dsh-model-balance)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

[中文](README.md) | English

Multi-provider **real account balance** display for the [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) Web GUI.

Shows a balance pill **in front of the model selector** in the composer. Switch models → instantly see that provider's balance. Every usage change triggers a refresh.

## Currently Supported Providers

| Provider | API Endpoint | Data | Status |
|----------|-------------|------|--------|
| **DeepSeek** | `GET /user/balance` | Account balance (¥) | ✅ Official API |
| **DeepSeek Account** (official sign-in) | Host account service `get_user_summary` | Recharge + granted balance (¥) | ✅ Official sign-in |
| **StepFun** | `GET /v1/accounts` | Account balance (¥) | ✅ Official API |
| **Kimi Coding** | `GET /v1/usages` | Quota (7-day + 5-hour) | ✅ Official API |
| **OpenRouter** | `GET /api/v1/auth/key` | Credit balance ($) | ✅ Official API |
| **MiniMax** | `GET /v1/token_plan/remains` | Remaining quota | ✅ Official API |
| **xAI / Grok** | `GET /v1/dashboard/billing/credit_grants` | Credit balance ($) | ✅ Official API |
| **WorkBuddy gateway** (workbuddy2api) | `GET /status` (auto-detected by response fingerprint) | Pooled credits + today's spend | ✅ Auto-detected |
| **Qwen Token Plan** | Bailian console | Login to view | 🔗 Login required |
| **Xiaomi MiMo** | Xiaomi platform console | Login to view | 🔗 Login required |
| **Tencent TokenHub** | [Tencent Cloud console monitoring page](https://console.cloud.tencent.com/tokenhub/monitor) | Open console to view | 🔗 Login required |
| Mistral, Groq, Cohere, … | — | — | ⚠️ Not supported |

> **Adding a new provider?** Three ways:
> 1. **Config file** (recommended): Edit `providers.json` in plugin directory or create `~/.dsh/model-balance-providers.json`
> 2. **Submit PR**: See [`src/host/strategies.ts`](src/host/strategies.ts) — add a parser + strategy entry
> 3. **Account-pool gateway**: nothing to configure — a gateway exposing `GET /status` (per-account `credits` plus `daily_budget.used`) is detected automatically; see [`src/host/workbuddy.ts`](src/host/workbuddy.ts)

## Display States

The pill renders four states depending on the provider type:

### Currency balance

<p align="center"><img src="docs/images/currency.png" alt="Currency balance" width="720"></p>

DeepSeek, StepFun, OpenRouter, xAI, etc. show the account balance directly (click to refresh).

### Pooled credits (account-pool gateways)

<p align="center"><img src="docs/images/credits.png" alt="Pooled credits and hover detail" width="720"></p>

Deployments such as [workbuddy2api](https://github.com/nabin-qq273274877/workbuddy2api) put an OpenAI-compatible gateway in front of a pool of upstream accounts. They have no OpenAI-style billing endpoint, but the gateway's own `GET /status` lists the credits every pooled account has left. The plugin recognises such a gateway by **response fingerprint** (`accounts[].uid` + `credits`, `daily_budget.used`, pool counters) and derives `/status` from the provider's DSH `baseURL` (stripping the OpenAI-style `/v1` suffix), so one request yields both figures:

- Pill: total remaining credits, unit 分, e.g. `17,496 分`; amber below 3,000 and red at zero, matching the low-balance tones used for money
- Hover card: `647 分 spent today · 17,496 分 left` on top, then every pooled account sorted by balance, with a 🇨🇳 / 🌏 icon before the name marking the cn or global domain

Detection never depends on the provider ID, so any name (`workbuddy`, `workbuddy-mac-mini`, …) works. The API key comes from that provider's `apiKeyEnv`, falling back to `WORKBUDDY_API_KEY` / `WORKBUDDY_MAC_MINI_API_KEY`. The figures are the gateway's check-in snapshot plus local estimated deduction between check-ins; `daily_budget.used` resets on the CST calendar day, and global accounts that never check in report 0.

### Quota percentage

<p align="center"><img src="docs/images/quota.png" alt="Quota percentage" width="720"></p>

Kimi Coding shows both the 7-day weekly quota and the 5-hour rate-limit as remaining percentages (hover for request counts and reset time).

### Login to view

<p align="center"><img src="docs/images/login-required.png" alt="Login to view" width="720"></p>

Qwen (Bailian Token Plan), Xiaomi MiMo and Tencent TokenHub have no usable API balance endpoint — clicking opens the console in a **new page**. For Tencent TokenHub the link points at the TokenHub monitoring page (`/tokenhub/monitor`): its OpenAI-compatible gateway (`tokenhub.tencentmaas.com`) only serves `/v1/models` and `/v1/chat/completions`, so usage and quota are visible only in the Tencent Cloud console. The same state appears for **DeepSeek Account** while no official sign-in is stored; once signed in it shows the wallet balance.

### Not supported

<p align="center"><img src="docs/images/unqueryable.png" alt="Not supported" width="720"></p>

Providers with neither an API endpoint nor a public console entry.

## How It Works

```
┌─────────┐    GET /model-balance/query    ┌──────────┐   Bearer API key    ┌──────────────┐
│  Browser │ ──────────────────────────────→│ DSH Host │ ──────────────────→│ Provider API │
│  (pill)  │←──────────────────────────────│  (route) │←──────────────────│  (real data) │
└─────────┘    JSON envelope               └──────────┘   balance/quota    └──────────────┘
```

- **Browser**: renders the pill, triggers queries on model switch / turn end / periodic poll / click
- **Host route** (`/model-balance/query`): resolves the provider's credential from DSH Credentials, queries the billing API, caches results (15s success / 15s error, only to dedupe concurrent reads)
- **Official sign-in accounts**: routes such as `deepseek-account` carry no API key (they authenticate with a sign-in grant), so the Host reads the DeepSeek Platform wallet (recharge + granted balance) through the DSH account service instead; the pill asks for a sign-in when no grant is stored
- **No credentials leak**: neither API keys nor sign-in grants reach the browser

## Install

```bash
# Via npm
npx @deepseek-ai/dsh plugin --profile web add dsh-model-balance

# From GitHub
npx @deepseek-ai/dsh plugin --profile web add github:nabin-qq273274877/dsh-model-balance

# Local development (link)
npx @deepseek-ai/dsh plugin --profile web add link:/path/to/dsh-model-balance
```

Or copy this prompt to AI:

```
Please install the dsh-model-balance plugin for me. Repository: https://github.com/nabin-qq273274877/dsh-model-balance
Follow the README instructions for installation and configuration.
```

Then restart `dsh web` and refresh.

## Uninstall

```bash
npx @deepseek-ai/dsh plugin --profile web remove dsh-model-balance
```

## Custom Providers

The plugin includes a `providers.json` with all supported providers. You can:

1. **Edit** the `providers.json` in the plugin directory directly
2. **Or create** `~/.dsh/model-balance-providers.json` (higher priority, overrides same-name providers)

Config file format:

```json
{
  "providers": {
    "your-provider": {
      "name": "Display Name",
      "baseURL": "https://api.example.com",
      "endpoint": "/v1/balance",
      "keyEnv": "YOUR_API_KEY",
      "response": {
        "type": "currency",
        "currency": "USD",
        "balancePath": "data.balance"
      }
    }
  }
}
```

**Field reference**:

| Field | Required | Description |
|-------|----------|-------------|
| `name` | No | Display name |
| `baseURL` | Yes | API base URL |
| `endpoint` | Yes | Balance endpoint path |
| `keyEnv` | Yes | Environment variable name for the API key |
| `response.type` | Yes | `currency` (balance) or `quota` (request count) |
| `response.currency` | No | Currency code, default `"CNY"` |
| `response.balancePath` | Yes* | JSON path, e.g. `"data.balance"` |
| `response.limitPath` | Yes* | JSON path for quota limit |
| `response.usedPath` | Yes* | JSON path for used quota |
| `response.remainingPath` | Yes* | JSON path for remaining quota |
| `aliases` | No | List of alias provider IDs |

Restart `dsh web` after modifying the config.

## Refresh Strategy

| Trigger | Bypass Cache | Description |
|---------|-------------|-------------|
| Model switch | **Yes** | Query the newly selected provider's real balance right away |
| Turn end | **Yes** | Force fresh data at 1.2 s, 5 s and 20 s after a turn ends (billing back-ends post the charge late) |
| Periodic poll | **Yes** | Every minute while the page is visible; skipped for providers with no balance endpoint |
| Back to window | No | Refresh on window focus / page becoming visible (host cache OK) |
| Click pill | **Yes** | Manual force-refresh |

> A balance that does not move right after a turn usually has not been posted
> upstream yet: the pill re-reads within 20 s, and the one-minute poll covers a
> Platform wallet that lags longer.

## Development

```bash
git clone https://github.com/nabin-qq273274877/dsh-model-balance.git
cd dsh-model-balance
pnpm install
pnpm run build
pnpm test

# Link into your DSH profile for live testing
npx @deepseek-ai/dsh plugin --profile web add link:$(pwd)
```

## Architecture

```
src/
├── types.ts              # Shared type definitions
├── host/
│   ├── index.ts          # Host plugin: route registration + caching
│   └── strategies.ts     # Strategy registry + URL matching + parsers
└── client/
    └── index.ts          # Client plugin: BalancePill component + locales

scripts/
└── build.ts              # esbuild: host ESM + client factory bundle

docs/
└── images/               # README screenshots

test/
└── strategies.test.ts    # Unit tests for matching + parsing
```

## License

[MIT](LICENSE)
