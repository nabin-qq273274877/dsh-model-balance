/**
 * dsh-model-balance host half.
 *
 * Registers `GET /model-balance/query?provider=<id>[&refresh=1]` on the DSH
 * web server.  Resolves the provider's credential from the host credential
 * store and queries its official balance/usage endpoint.
 *
 * Account providers (e.g. `deepseek-account`, the route behind an official
 * sign-in) hold no API key: their balance comes from the Host account service
 * (`ctx.get("deepseekAccount").getBalance`), which reads the DeepSeek Platform
 * wallet API with the stored sign-in grant.
 *
 * Providers without a known API-key-level billing endpoint answer
 * `{queryable:false}` so the client pill can show the appropriate state.
 *
 * Results are cached briefly (15 s success / 15 s error) per provider, only to
 * collapse concurrent reads: the client asks for fresh data on every refresh
 * trigger, and a one-minute-old answer is exactly what made the pill look
 * stale after a turn.
 * `refresh=1` bypasses the cache read (manual retry and end-of-turn refresh).
 */

import type { BalanceQueryResult, BalanceResponse, CurrencyResult } from "../types.js"
import { matchStrategy, matchLoginRequired, matchAccountProvider } from "./strategies.js"
import {
  healthUrlOf,
  isWorkbuddyHealth,
  isWorkbuddyStatus,
  parseWorkbuddyStatus,
  statusUrlOf,
} from "./workbuddy.js"

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** Cordis plugin name used by loader diagnostics. */
export const name = "model-balance"

/** Services required by the host half. */
export const inject = ["webServer", "settings", "credentials"] as const

/** Route path the client pill queries. */
const ROUTE_PATH = "/model-balance/query"

/** How long a successful provider answer is reused (ms). Short on purpose: it only dedupes concurrent reads. */
const OK_TTL_MS = 15_000
/** How long a failed provider answer is reused (ms). */
const ERROR_TTL_MS = 15_000
/** Provider request timeout (ms). */
const PROVIDER_TIMEOUT_MS = 15_000

/**
 * Console URL offered when an account provider has no stored sign-in grant.
 * The pill turns it into a "click to sign in" button.
 */
const ACCOUNT_LOGIN_URL = "https://platform.deepseek.com/"

/**
 * Client identity sent with an account balance query.  The Host only needs a
 * well-formed identity to build Platform request headers; the account UI sends
 * its own build version here.
 */
const ACCOUNT_CLIENT_VERSION = "1.0.0"

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function parseQuery(reqUrl: string): {
  provider: string | null
  refresh: boolean
} {
  const url = new URL(reqUrl, "http://localhost")
  const provider = url.searchParams.get("provider")
  return {
    provider: provider === null || provider === "" ? null : provider,
    refresh: url.searchParams.get("refresh") === "1",
  }
}

/**
 * Answer with one JSON document.
 *
 * The route is registered as a **resource** (Fetch `Request` → `Response`), not
 * as a Node `(req, res)` handler: the desktop app reaches plugin routes through
 * its `dsh-app://` protocol, which reads resources in Fetch form. A Node-style
 * handler answers plain HTTP but looks absent from that protocol (HTTP 404 in
 * the pill).
 */
function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  })
}

/** Read a settings namespace defensively (never throws). */
function readSection(settings: any, ns: string): Record<string, unknown> | undefined {
  try {
    const value = settings.get(ns)
    if (value === undefined || value === null || typeof value !== "object") return undefined
    return value as Record<string, unknown>
  } catch {
    return undefined
  }
}

/** Fetch one JSON document, optionally with bearer auth, and a hard timeout. */
async function fetchProviderJson(
  url: string,
  apiKey?: string,
  timeoutMs: number = PROVIDER_TIMEOUT_MS,
): Promise<{ status: number; body: unknown }> {
  const headers: Record<string, string> = { accept: "application/json" }
  if (apiKey !== undefined && apiKey !== "") headers.authorization = `Bearer ${apiKey}`
  const response = await fetch(url, {
    headers,
    signal: AbortSignal.timeout(timeoutMs),
  })
  const text = await response.text()
  let body: unknown
  try {
    body = JSON.parse(text)
  } catch {
    body = undefined
  }
  return { status: response.status, body }
}

/**
 * Reduce the requesting UI's `Accept-Language` to the Platform wire locale.
 * Only the language of Platform-authored messages depends on it.
 *
 * Accepts both a Fetch `Request` (Headers object) and a Node request (plain
 * header record), because the same route is reachable through both carriers.
 */
function wireLocale(request: any): string {
  const raw =
    typeof request?.headers?.get === "function"
      ? request.headers.get("accept-language")
      : request?.headers?.["accept-language"]
  return typeof raw === "string" && raw.trim().toLowerCase().startsWith("zh")
    ? "zh_CN"
    : "en_US"
}

/** Sum one wallet list (`[{ currency, balance }]`) into an amount. */
function walletTotal(wallets: unknown): number {
  if (!Array.isArray(wallets)) return 0
  let total = 0
  for (const wallet of wallets) {
    const value = Number((wallet as Record<string, unknown> | null)?.balance)
    if (Number.isFinite(value)) total += value
  }
  return total
}

/** Read the first currency a wallet list declares. */
function walletCurrency(wallets: unknown): string | undefined {
  if (!Array.isArray(wallets)) return undefined
  for (const wallet of wallets) {
    const currency = (wallet as Record<string, unknown> | null)?.currency
    if (typeof currency === "string" && currency !== "") return currency
  }
  return undefined
}

/** Round an amount to the two decimals the pill displays. */
function round2(value: number): number {
  return Number(value.toFixed(2))
}

/**
 * Project the Host account service's balance outcome onto a currency result.
 *
 * The Platform wallet API splits a recharge wallet (`value`) from granted
 * bonuses (`bonusWallets`); the pill shows their sum, and the detail fields
 * keep both parts inspectable.
 */
export function parseAccountBalance(outcome: any): CurrencyResult {
  const toppedUp = round2(walletTotal(outcome?.value))
  const granted = round2(walletTotal(outcome?.bonusWallets))
  return {
    queryable: true,
    kind: "currency",
    currency:
      walletCurrency(outcome?.value) ?? walletCurrency(outcome?.bonusWallets) ?? "CNY",
    balance: round2(toppedUp + granted),
    toppedUp,
    granted,
  }
}

// ---------------------------------------------------------------------------
// Pooled gateway detection (workbuddy2api)
// ---------------------------------------------------------------------------

/**
 * Credential names tried, in order, when the provider has no `apiKeyEnv` of its
 * own.  An explicit DSH `apiKeyEnv` always wins over these defaults.
 */
const WORKBUDDY_KEY_ENVS: readonly string[] = [
  "WORKBUDDY_API_KEY",
  "WORKBUDDY_MAC_MINI_API_KEY",
]

/** Gateway endpoints answer from memory: cap the probe well below the default. */
const GATEWAY_PROBE_TIMEOUT_MS = 8_000

/** Resolve the first credential whose name yields a non-empty value. */
async function resolveAnyCredential(
  ctx: any,
  keyEnvs: readonly string[],
): Promise<string | undefined> {
  for (const keyEnv of keyEnvs) {
    try {
      const credential = await ctx.credentials.resolve(keyEnv)
      if (credential !== undefined && credential.value) {
        return credential.value as string
      }
    } catch {
      /* unknown credential name: keep trying the remaining candidates */
    }
  }
  return undefined
}

/**
 * Identify a workbuddy2api gateway behind a provider's base URL and read its
 * pooled credits.
 *
 * Returns `undefined` when the URL is not such a gateway, so the caller falls
 * through to the ordinary "no balance API" answer.  Throws only when the
 * gateway IS identified but the query cannot succeed — the pill then names the
 * real problem (missing or rejected API key) instead of claiming the provider
 * has no balance endpoint.
 */
async function queryWorkbuddyGateway(
  ctx: any,
  baseURL: string | undefined,
  configuredKeyEnv: string | undefined,
): Promise<BalanceQueryResult | undefined> {
  const statusUrl = statusUrlOf(baseURL)
  if (statusUrl === undefined) return undefined

  const candidates = [
    ...(configuredKeyEnv === undefined ? [] : [configuredKeyEnv]),
    ...WORKBUDDY_KEY_ENVS,
  ]
  const apiKey = await resolveAnyCredential(ctx, candidates)

  const { status, body } = await fetchProviderJson(
    statusUrl,
    apiKey,
    GATEWAY_PROBE_TIMEOUT_MS,
  )
  if (status === 200 && isWorkbuddyStatus(body)) {
    return parseWorkbuddyStatus(body)
  }

  // `/status` is API-key protected, so a credential problem and "not this
  // gateway" look identical from here.  `/healthz` is unauthenticated and names
  // the service, which disambiguates the two.
  const healthUrl = healthUrlOf(baseURL)
  if (healthUrl !== undefined) {
    const health = await fetchProviderJson(healthUrl, undefined, GATEWAY_PROBE_TIMEOUT_MS)
    if (health.status === 200 && isWorkbuddyHealth(health.body)) {
      if (apiKey === undefined) {
        throw new Error(
          "workbuddy2api 需要 API key：请为该 provider 配置 apiKeyEnv（如 WORKBUDDY_API_KEY）",
        )
      }
      if (status === 401 || status === 403) {
        throw new Error(`workbuddy2api 拒绝了 API key（HTTP ${status}）`)
      }
      throw new Error(`workbuddy2api /status 返回 HTTP ${status}`)
    }
  }

  return undefined
}

// ---------------------------------------------------------------------------
// Per-provider cache
// ---------------------------------------------------------------------------

interface CacheEntry {
  at: number
  ok: boolean
  envelope: BalanceResponse
}

// ---------------------------------------------------------------------------
// Plugin apply
// ---------------------------------------------------------------------------

/**
 * Read an optional Host service without letting an un-injected key throw.
 *
 * Cordis exposes a service through a getter that rejects access when the plugin
 * did not declare it in `inject` ("cannot get property X without inject"), so
 * `ctx.someService` is not a safe feature probe; `ctx.get(name)` returns
 * undefined instead.  Balance queries must degrade, never fail, when a service
 * is absent.
 */
function optionalService(ctx: any, key: string): any {
  try {
    const direct = ctx?.[key]
    if (direct !== undefined) return direct
  } catch {
    /* the service is not injected into this context */
  }
  try {
    return typeof ctx?.get === "function" ? ctx.get(key) : undefined
  } catch {
    return undefined
  }
}

/** Set once per process: a missing profile is reported through the log, not the pill. */
let profileMissReported = false

/** Emit one diagnostic through the Host logger when that logger is available. */
function logDiagnostic(ctx: any, message: string): void {
  try {
    const logger = ctx?.logger
    if (typeof logger?.warn === "function") logger.warn(`[model-balance] ${message}`)
  } catch {
    /* logging must never break the balance route */
  }
}

/** The per-provider facts this plugin needs: where the provider lives and which key it uses. */
interface ProviderProfile {
  readonly baseURL?: string
  readonly apiKeyEnv?: string
}

/** How long one settings snapshot is reused before re-reading it (ms). */
const SETTINGS_SNAPSHOT_TTL_MS = 30_000

let providerProfiles: { at: number; byId: Map<string, ProviderProfile> } | undefined

/** Merge one `providers` dict into the index, keeping only the fields used here. */
function indexProviderProfiles(into: Map<string, ProviderProfile>, providers: unknown): void {
  if (providers === null || typeof providers !== "object") return
  for (const [id, raw] of Object.entries(providers as Record<string, unknown>)) {
    if (raw === null || typeof raw !== "object") continue
    const entry = raw as Record<string, unknown>
    into.set(id, {
      ...(typeof entry.baseURL === "string" && entry.baseURL !== ""
        ? { baseURL: entry.baseURL }
        : {}),
      ...(typeof entry.apiKeyEnv === "string" && entry.apiKeyEnv !== ""
        ? { apiKeyEnv: entry.apiKeyEnv }
        : {}),
    })
  }
}

/**
 * Index every provider profile DSH currently has configured.
 *
 * Three sources, in order of directness:
 *  1. `settings.describe()` — each profile entry's **volatile** Config
 *     projection. `providers` is declared volatile on the `llm-pi-ai` row, so
 *     its full dict (baseURL, apiKeyEnv, models, …) survives that projection.
 *  2. `config.resolveConfigByPackage('@deepseek-ai/dsh-llm-pi-ai')` — the live
 *     Config object that activation received, where `providers` is a volatile
 *     reference read through `get()`.
 *  3. The older `settings.get(ns)` section accessor.
 *
 * The snapshot is reused for `SETTINGS_SNAPSHOT_TTL_MS` because `describe()`
 * walks every mounted entry, while a balance answer is cached far longer.
 */
export function providerProfileIndex(settings: any, config?: any): Map<string, ProviderProfile> {
  const now = Date.now()
  if (providerProfiles !== undefined && now - providerProfiles.at <= SETTINGS_SNAPSHOT_TTL_MS) {
    return providerProfiles.byId
  }

  const byId = new Map<string, ProviderProfile>()

  if (typeof settings?.describe === "function") {
    try {
      for (const descriptor of settings.describe() ?? []) {
        indexProviderProfiles(byId, (descriptor as Record<string, any> | null)?.value?.providers)
      }
    } catch {
      /* one broken entry schema must not take the balance route down */
    }
  }

  if (byId.size === 0 && typeof config?.resolveConfigByPackage === "function") {
    try {
      const synced = config.resolveConfigByPackage("@deepseek-ai/dsh-llm-pi-ai") as
        | Record<string, any>
        | undefined
      const providers = synced?.providers
      indexProviderProfiles(
        byId,
        typeof providers?.get === "function" ? providers.get() : providers,
      )
    } catch {
      /* no activation of that package right now */
    }
  }

  if (typeof settings?.get === "function") {
    for (const ns of ["llm-pi-ai", "llm"]) {
      try {
        indexProviderProfiles(byId, readSection(settings, ns)?.providers)
      } catch {
        /* namespace not present on this composition */
      }
    }
  }

  providerProfiles = { at: now, byId }
  return byId
}

/** Drop the cached profile snapshot (tests, and after settings reloads). */
export function resetProviderProfileCache(): void {
  providerProfiles = undefined
}

/**
 * Host plugin body: mount the query route with its per-provider cache.
 */
export function apply(ctx: any): () => void {
  const cache = new Map<string, CacheEntry>()

  async function queryAccountBalance(
    providerId: string,
    locale: string,
  ): Promise<BalanceQueryResult> {
    const account = ctx.get?.("deepseekAccount")
    // No account implementation mounted (e.g. a web-only composition that
    // never signs in): nothing this plugin can read.
    if (account === undefined || typeof account.getBalance !== "function") {
      return { queryable: false as const, reason: "no-balance-api" as const, provider: providerId }
    }

    const outcome = await account.getBalance({
      version: ACCOUNT_CLIENT_VERSION,
      locale,
      timezoneOffsetSeconds: -new Date().getTimezoneOffset() * 60,
    })

    // null: no stored grant, or the grant was rejected and removed.
    if (outcome === null || outcome === undefined) {
      return {
        queryable: false as const,
        reason: "login-required" as const,
        provider: providerId,
        loginUrl: ACCOUNT_LOGIN_URL,
      }
    }

    if (outcome.status !== "ready") {
      throw new Error("account balance query failed")
    }

    return parseAccountBalance(outcome)
  }

  async function queryProvider(
    providerId: string,
    locale: string,
  ): Promise<BalanceQueryResult> {
    // Account providers authenticate with a Host-managed sign-in grant instead
    // of an API key, so they have no key-based billing endpoint to call.
    if (matchAccountProvider(providerId) !== undefined) {
      return queryAccountBalance(providerId, locale)
    }

    // Read the provider's configured profile (baseURL / apiKeyEnv) out of the
    // live settings projection.
    const settings = optionalService(ctx, "settings")
    const config = optionalService(ctx, "config")
    const index =
      settings === undefined && config === undefined
        ? undefined
        : providerProfileIndex(settings, config)
    const profile = index?.get(providerId)

    // One diagnostic per process: an unknown provider id and an empty settings
    // index both look like "no base URL" from the outside, and telling them
    // apart takes a log line (the pill can only show the absence).
    if (profile === undefined && !profileMissReported) {
      profileMissReported = true
      logDiagnostic(
        ctx,
        `provider "${providerId}" 不在 DSH 配置索引中；已索引 ${String(index?.size ?? 0)} 个：${[...(index?.keys() ?? [])].join(", ") || "(空)"}`,
      )
    }
    const configuredBaseURL = profile?.baseURL
    let configuredKeyEnv = profile?.apiKeyEnv

    // For deepseek-official, also check the llm-deepseek namespace
    if (configuredKeyEnv === undefined) {
      const deepseek = settings === undefined ? undefined : readSection(settings, "llm-deepseek")
      if (typeof deepseek?.apiKeyEnv === "string" && deepseek.apiKeyEnv !== "") {
        configuredKeyEnv = deepseek.apiKeyEnv
      }
    }

    const strategy = matchStrategy(providerId, configuredBaseURL, configuredKeyEnv)
    if (strategy === undefined) {
      const loginUrl = matchLoginRequired(providerId, configuredBaseURL)
      if (loginUrl !== undefined) {
        return {
          queryable: false as const,
          reason: "login-required" as const,
          provider: providerId,
          loginUrl,
        }
      }

      // Last resort: the provider may be an OpenAI-compatible pool gateway
      // (workbuddy2api) whose credits live on its own operational endpoint
      // rather than on any OpenAI-style billing path.
      const pooled = await queryWorkbuddyGateway(ctx, configuredBaseURL, configuredKeyEnv)
      if (pooled !== undefined) return pooled

      return { queryable: false as const, reason: "no-balance-api" as const, provider: providerId }
    }

    const credential = await ctx.credentials.resolve(strategy.keyEnv)
    if (credential === undefined || !credential.value) {
      throw new Error(`credential "${strategy.keyEnv}" is not configured`)
    }

    const { status, body } = await fetchProviderJson(strategy.url, credential.value)
    if (status !== 200) {
      const detail =
        (body as any)?.error?.message ?? (body as any)?.message ?? ""
      throw new Error(
        `provider answered HTTP ${status}${detail === "" ? "" : `: ${detail}`}`,
      )
    }

    return strategy.parse(body)
  }

  /** Answer one balance query; the same resource serves HTTP and the app protocol. */
  const handler = async (request: Request): Promise<Response> => {
    try {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return jsonResponse(405, {
          ok: false,
          error: { code: "method-not-allowed", message: "GET only" },
        })
      }

      const { provider, refresh } = parseQuery(request.url ?? "/")
      if (provider === null) {
        return jsonResponse(400, {
          ok: false,
          error: { code: "bad-request", message: "missing provider" },
        })
      }

      // Cache check
      const cached = cache.get(provider)
      if (
        !refresh &&
        cached !== undefined &&
        Date.now() - cached.at < (cached.ok ? OK_TTL_MS : ERROR_TTL_MS)
      ) {
        return jsonResponse(200, cached.envelope)
      }

      let envelope: BalanceResponse
      try {
        const value = await queryProvider(provider, wireLocale(request))
        envelope = { ok: true, value }
      } catch (error: unknown) {
        envelope = {
          ok: false,
          error: {
            code: "provider-query-failed",
            message: error instanceof Error ? error.message : String(error),
          },
        }
      }

      cache.set(provider, {
        at: Date.now(),
        ok: envelope.ok === true,
        envelope,
      })

      return jsonResponse(200, envelope)
    } catch (error: unknown) {
      return jsonResponse(500, {
        ok: false,
        error: {
          code: "internal",
          message: error instanceof Error ? error.message : String(error),
        },
      })
    }
  }

  // Register through ctx.effect so a plugin reload releases the route: calling
  // `register` bare leaves it in the webserver table, and the next activation
  // then fails with `duplicate exact route "/model-balance/query"`.
  // A **resource** route (Fetch Request → Response) rather than a Node handler:
  // the desktop app reaches plugin routes through its `dsh-app://` protocol.
  ctx.effect(() =>
    ctx.webServer.register({
      kind: "exact",
      path: ROUTE_PATH,
      resource: handler,
    }),
  )

  return () => {
    cache.clear()
  }
}
