// src/host/custom-providers.ts
import { readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";
function getByPath(obj, path) {
  const keys = path.split(".");
  let current = obj;
  for (const key of keys) {
    if (current === null || current === void 0 || typeof current !== "object") {
      return void 0;
    }
    if (Array.isArray(current) && /^\d+$/.test(key)) {
      current = current[Number(key)];
    } else {
      current = current[key];
    }
  }
  return current;
}
function resolvePath(body, config) {
  if (typeof config === "string") {
    return getByPath(body, config);
  }
  if ("path" in config && !("find" in config) && !("expr" in config)) {
    return getByPath(body, config.path);
  }
  if ("find" in config) {
    const arrConfig = config;
    const arr = getByPath(body, arrConfig.path);
    if (!Array.isArray(arr)) return void 0;
    const item = arr.find((entry) => {
      if (entry === null || entry === null || typeof entry !== "object") return false;
      const fieldValue = entry[arrConfig.find.field];
      return fieldValue === arrConfig.find.equals;
    });
    if (item === void 0) return void 0;
    return item[arrConfig.value];
  }
  if ("expr" in config) {
    const exprConfig = config;
    return evaluateExpr(body, exprConfig.expr);
  }
  return void 0;
}
function evaluateExpr(body, expr) {
  const resolved = expr.replace(/([a-zA-Z_][\w.]*)/g, (match) => {
    if (["true", "false", "null", "undefined", "NaN", "Infinity"].includes(match)) {
      return match;
    }
    const value = getByPath(body, match);
    if (value === void 0 || value === null) return "NaN";
    if (typeof value === "string") return JSON.stringify(value);
    return String(value);
  });
  try {
    const fn = new Function(`"use strict"; return (${resolved})`);
    return fn();
  } catch {
    return void 0;
  }
}
function buildCurrencyParser(config) {
  return (body) => {
    const balance = Number(resolvePath(body, config.balance));
    if (!Number.isFinite(balance)) {
      throw new Error(`balance is not numeric`);
    }
    const available = config.available ? Boolean(getByPath(body, config.available)) : void 0;
    return {
      queryable: true,
      kind: "currency",
      currency: config.currency ?? "CNY",
      balance,
      ...available !== void 0 ? { available } : {}
    };
  };
}
function buildQuotaParser(config) {
  return (body) => {
    const limit = Number(resolvePath(body, config.limit));
    const used = Number(resolvePath(body, config.used));
    const remaining = Number(resolvePath(body, config.remaining));
    if (!Number.isFinite(limit) || !Number.isFinite(used) || !Number.isFinite(remaining)) {
      throw new Error(`quota values are not numeric`);
    }
    const resetTime = config.resetTime ? getByPath(body, config.resetTime) : void 0;
    return {
      queryable: true,
      kind: "quota",
      unit: "requests",
      limit,
      used,
      remaining,
      ...typeof resetTime === "string" ? { resetTime } : {}
    };
  };
}
function buildParser(response) {
  if (response.type === "currency") {
    return buildCurrencyParser(response);
  }
  return buildQuotaParser(response);
}
var USER_CONFIG_FILE = "model-balance-providers.json";
var BUNDLED_CONFIG_FILE = "providers.json";
function getBundledConfigPath() {
  try {
    const currentDir = typeof __dirname !== "undefined" ? __dirname : dirname(fileURLToPath(import.meta.url));
    return join(currentDir, "..", "..", BUNDLED_CONFIG_FILE);
  } catch {
    return join(process.cwd(), BUNDLED_CONFIG_FILE);
  }
}
function getUserConfigPath() {
  const envPath = process.env.DSH_MODEL_BALANCE_CONFIG;
  if (envPath) return envPath;
  return join(homedir(), ".dsh", USER_CONFIG_FILE);
}
var cachedCustomStrategies = null;
function parseConfigFile(configPath) {
  if (!existsSync(configPath)) return {};
  try {
    const raw = readFileSync(configPath, "utf-8");
    const file = JSON.parse(raw);
    if (!file.providers || typeof file.providers !== "object") return {};
    const result = {};
    for (const [id, config] of Object.entries(file.providers)) {
      if (id.startsWith("_")) continue;
      if (!config.baseURL || !config.endpoint || !config.keyEnv || !config.response) {
        console.warn(`[dsh-model-balance] Skipping invalid provider "${id}": missing required fields`);
        continue;
      }
      result[id] = {
        suffix: config.endpoint,
        defaultBaseURL: config.baseURL,
        defaultKeyEnv: config.keyEnv,
        parse: buildParser(config.response),
        ...config.aliases ? { aliases: config.aliases } : {}
      };
    }
    return result;
  } catch (err) {
    console.error(`[dsh-model-balance] Failed to load config from ${configPath}:`, err);
    return {};
  }
}
function loadCustomProviders() {
  if (cachedCustomStrategies !== null) return cachedCustomStrategies;
  const bundled = parseConfigFile(getBundledConfigPath());
  const user = parseConfigFile(getUserConfigPath());
  cachedCustomStrategies = { ...bundled, ...user };
  return cachedCustomStrategies;
}

// src/host/strategies.ts
function parseDeepSeek(body) {
  const infos = body?.balance_infos;
  if (!Array.isArray(infos) || infos.length === 0) {
    throw new Error("unexpected deepseek balance response");
  }
  const entry = infos.find(
    (i) => i?.currency === "CNY"
  ) ?? infos[0];
  const balance = Number(entry?.total_balance);
  if (!Number.isFinite(balance)) {
    throw new Error("deepseek balance is not numeric");
  }
  return {
    queryable: true,
    kind: "currency",
    currency: typeof entry.currency === "string" ? entry.currency : "CNY",
    balance,
    granted: Number(entry.granted_balance) || 0,
    toppedUp: Number(entry.topped_up_balance) || 0,
    available: body.is_available !== false
  };
}
function parseStepFun(body) {
  const b = body;
  const balance = Number(b?.balance);
  if (!Number.isFinite(balance)) {
    throw new Error("unexpected stepfun accounts response");
  }
  return {
    queryable: true,
    kind: "currency",
    currency: "CNY",
    balance,
    cash: Number(b?.total_cash_balance) || 0,
    voucher: Number(b?.total_voucher_balance) || 0
  };
}
function parseKimiCoding(body) {
  const root = body ?? {};
  const usage = root.usage;
  const limit = Number(usage?.limit);
  const used = Number(usage?.used);
  const remaining = Number(usage?.remaining);
  if (!Number.isFinite(limit) || !Number.isFinite(used) || !Number.isFinite(remaining)) {
    throw new Error("unexpected kimi usages response");
  }
  const dims = [
    {
      window: "weekly",
      limit,
      used,
      remaining,
      ...typeof usage?.resetTime === "string" ? { resetTime: usage.resetTime } : {}
    }
  ];
  const limits = root.limits;
  if (Array.isArray(limits) && limits.length > 0) {
    const detail = limits[0]?.detail;
    const hLimit = Number(detail?.limit);
    const hUsed = Number(detail?.used);
    const hRemaining = Number(detail?.remaining);
    if (Number.isFinite(hLimit) && Number.isFinite(hUsed) && Number.isFinite(hRemaining)) {
      dims.push({
        window: "hourly",
        limit: hLimit,
        used: hUsed,
        remaining: hRemaining,
        ...typeof detail?.resetTime === "string" ? { resetTime: detail.resetTime } : {}
      });
    }
  }
  return {
    queryable: true,
    kind: "quota",
    unit: "requests",
    limit,
    used,
    remaining,
    ...typeof usage?.resetTime === "string" ? { resetTime: usage.resetTime } : {},
    dims
  };
}
function parseOpenRouter(body) {
  const data = body?.data;
  if (!data) throw new Error("unexpected openrouter auth/key response");
  const limitCents = Number(data.limit);
  const usageCents = Number(data.usage);
  if (!Number.isFinite(limitCents)) throw new Error("openrouter limit is not numeric");
  const balance = limitCents > 0 ? (limitCents - usageCents) / 100 : 0;
  return {
    queryable: true,
    kind: "currency",
    currency: "USD",
    balance
  };
}
function parseMiniMax(body) {
  const b = body;
  const remaining = Number(b?.data ?? b?.remaining);
  const total = Number(b?.total ?? b?.limit);
  if (!Number.isFinite(remaining)) throw new Error("unexpected minimax remains response");
  return {
    queryable: true,
    kind: "quota",
    unit: "requests",
    limit: Number.isFinite(total) ? total : 0,
    used: Number.isFinite(total) && Number.isFinite(remaining) ? total - remaining : 0,
    remaining
  };
}
function parseXai(body) {
  const b = body;
  const balance = Number(b?.balance ?? b?.total_granted);
  if (!Number.isFinite(balance)) throw new Error("unexpected xai credit response");
  return {
    queryable: true,
    kind: "currency",
    currency: "USD",
    balance
  };
}
var STRATEGIES = {
  deepseek: {
    suffix: "/user/balance",
    defaultBaseURL: "https://api.deepseek.com",
    defaultKeyEnv: "DEEPSEEK_API_KEY",
    parse: parseDeepSeek,
    aliases: ["deepseek-official"]
  },
  stepfun: {
    suffix: "/accounts",
    defaultBaseURL: "https://api.stepfun.com/v1",
    defaultKeyEnv: "STEPFUN_API_KEY",
    parse: parseStepFun
  },
  "kimi-coding": {
    suffix: "/v1/usages",
    defaultBaseURL: "https://api.kimi.com/coding",
    defaultKeyEnv: "KIMI_API_KEY",
    parse: parseKimiCoding
  },
  openrouter: {
    suffix: "/api/v1/auth/key",
    defaultBaseURL: "https://openrouter.ai",
    defaultKeyEnv: "OPENROUTER_API_KEY",
    parse: parseOpenRouter
  },
  minimax: {
    suffix: "/v1/token_plan/remains",
    defaultBaseURL: "https://api.minimax.chat",
    defaultKeyEnv: "MINIMAX_API_KEY",
    parse: parseMiniMax
  },
  xai: {
    suffix: "/v1/dashboard/billing/credit_grants",
    defaultBaseURL: "https://api.x.ai",
    defaultKeyEnv: "XAI_API_KEY",
    parse: parseXai,
    aliases: ["xai", "grok"]
  }
};
var KNOWN_IDS = /* @__PURE__ */ new Map();
for (const [canonical, strategy] of Object.entries(STRATEGIES)) {
  KNOWN_IDS.set(canonical.toLowerCase(), canonical);
  for (const alias of strategy.aliases ?? []) {
    KNOWN_IDS.set(alias.toLowerCase(), canonical);
  }
}
var URL_MATCHERS = [
  [/api\.deepseek\.com/i, "deepseek"],
  [/api\.stepfun\.com/i, "stepfun"],
  [/api\.kimi\.com/i, "kimi-coding"],
  [/openrouter\.ai/i, "openrouter"],
  [/api\.minimax\.chat/i, "minimax"],
  [/api\.x\.ai/i, "xai"],
  [/platform\.stepfun\.com/i, "stepfun"]
];
var ADAPTER_PREFIXES = [
  "vision-toolkit-"
];
var ACCOUNT_PROVIDER_IDS = {
  "deepseek-account": "deepseek-account"
};
var LOGIN_REQUIRED_BY_ID = {
  // Tencent TokenHub exposes only OpenAI-compatible inference routes on
  // tokenhub.tencentmaas.com (`/v1/models`, `/v1/chat/completions`); every
  // balance/usage path there answers 404. Spend and quota live behind the
  // Tencent Cloud console (and the TC3-signed management API, which needs a
  // SecretId/SecretKey rather than the `sk-` model key), so guide the user to
  // the monitoring page instead of reporting a failed query.
  "tencent-tokenhub": "https://console.cloud.tencent.com/tokenhub/monitor",
  tokenhub: "https://console.cloud.tencent.com/tokenhub/monitor",
  "qwen-token-plan-cn": "https://bailian.console.aliyun.com/cn-beijing?tab=plan#/efm/subscription/token-plan/personal",
  "qwen-token-plan": "https://bailian.console.aliyun.com/cn-beijing?tab=plan#/efm/subscription/token-plan/personal",
  "qwen-coding-plan": "https://bailian.console.aliyun.com/cn-beijing?tab=plan#/efm/subscription/token-plan/personal",
  xiaomi: "https://platform.xiaomimimo.com/console/balance"
};
var LOGIN_REQUIRED_URLS = [
  [
    /bailian\.console\.aliyun\.com|dashscope|aliyuncs\.com/i,
    "https://bailian.console.aliyun.com/cn-beijing?tab=plan#/efm/subscription/token-plan/personal"
  ],
  [/xiaomimimo\.com/i, "https://platform.xiaomimimo.com/console/balance"],
  [
    /tokenhub\.tencentmaas\.com|tencentmaas\.com/i,
    "https://console.cloud.tencent.com/tokenhub/monitor"
  ]
];
function getAllStrategies() {
  const custom = loadCustomProviders();
  return { ...custom, ...STRATEGIES };
}
function buildKnownIds() {
  const map = /* @__PURE__ */ new Map();
  const all = getAllStrategies();
  for (const [canonical, strategy] of Object.entries(all)) {
    map.set(canonical.toLowerCase(), canonical);
    for (const alias of strategy.aliases ?? []) {
      map.set(alias.toLowerCase(), canonical);
    }
  }
  return map;
}
function resolveKnown(allStrategies, allKnownIds, providerId, configuredBaseURL, configuredKeyEnv) {
  const canonical = allKnownIds.get(providerId.toLowerCase());
  if (canonical === void 0) return void 0;
  const s = allStrategies[canonical];
  if (s === void 0) return void 0;
  return {
    url: `${stripSlash(configuredBaseURL ?? s.defaultBaseURL)}${s.suffix}`,
    keyEnv: configuredKeyEnv ?? s.defaultKeyEnv,
    canonical,
    parse: s.parse
  };
}
function matchStrategy(providerId, configuredBaseURL, configuredKeyEnv) {
  const allStrategies = getAllStrategies();
  const allKnownIds = buildKnownIds();
  const exact = resolveKnown(
    allStrategies,
    allKnownIds,
    providerId,
    configuredBaseURL,
    configuredKeyEnv
  );
  if (exact !== void 0) return exact;
  const lower = providerId.toLowerCase();
  for (const prefix of ADAPTER_PREFIXES) {
    if (!lower.startsWith(prefix)) continue;
    const stripped = providerId.slice(prefix.length);
    const wrapped = resolveKnown(allStrategies, allKnownIds, stripped);
    if (wrapped !== void 0) return wrapped;
    break;
  }
  const baseURL = configuredBaseURL;
  if (baseURL !== void 0) {
    for (const [pattern, key] of URL_MATCHERS) {
      if (pattern.test(baseURL)) {
        const s = allStrategies[key];
        if (s !== void 0) {
          return {
            url: `${stripSlash(baseURL)}${s.suffix}`,
            keyEnv: configuredKeyEnv ?? s.defaultKeyEnv,
            canonical: key,
            parse: s.parse
          };
        }
      }
    }
  }
  return void 0;
}
function matchAccountProvider(providerId) {
  const lower = providerId.toLowerCase();
  const direct = ACCOUNT_PROVIDER_IDS[lower];
  if (direct !== void 0) return direct;
  for (const prefix of ADAPTER_PREFIXES) {
    if (!lower.startsWith(prefix)) continue;
    const wrapped = ACCOUNT_PROVIDER_IDS[providerId.slice(prefix.length).toLowerCase()];
    if (wrapped !== void 0) return wrapped;
    break;
  }
  return void 0;
}
function matchLoginRequired(providerId, configuredBaseURL) {
  const byId = LOGIN_REQUIRED_BY_ID[providerId.toLowerCase()];
  if (byId !== void 0) return byId;
  const lower = providerId.toLowerCase();
  for (const prefix of ADAPTER_PREFIXES) {
    if (lower.startsWith(prefix)) {
      const stripped = providerId.slice(prefix.length);
      const wrapped = LOGIN_REQUIRED_BY_ID[stripped.toLowerCase()];
      if (wrapped !== void 0) return wrapped;
      break;
    }
  }
  if (configuredBaseURL !== void 0) {
    for (const [pattern, url] of LOGIN_REQUIRED_URLS) {
      if (pattern.test(configuredBaseURL)) return url;
    }
  }
  return void 0;
}
function stripSlash(url) {
  return url.replace(/\/+$/, "");
}

// src/host/workbuddy.ts
var VERSION_SEGMENT = /\/v\d+$/i;
function gatewayRootOf(baseURL) {
  if (baseURL === void 0) return void 0;
  let base = baseURL.trim().replace(/\/+$/, "");
  if (base === "" || !/^https?:\/\//i.test(base)) return void 0;
  base = base.replace(VERSION_SEGMENT, "").replace(/\/+$/, "");
  if (base === "") return void 0;
  return base;
}
function statusUrlOf(baseURL) {
  const root = gatewayRootOf(baseURL);
  return root === void 0 ? void 0 : `${root}/status`;
}
function healthUrlOf(baseURL) {
  const root = gatewayRootOf(baseURL);
  return root === void 0 ? void 0 : `${root}/healthz`;
}
function isWorkbuddyStatus(body) {
  if (body === null || typeof body !== "object") return false;
  const root = body;
  if (!Array.isArray(root.accounts)) return false;
  for (const raw of root.accounts) {
    if (raw === null || typeof raw !== "object") return false;
    const account = raw;
    if (typeof account.uid !== "string" || typeof account.credits !== "number") {
      return false;
    }
  }
  const budget = root.daily_budget;
  if (budget === null || typeof budget !== "object") return false;
  if (typeof budget.used !== "number") return false;
  return typeof root.total === "number" && typeof root.healthy === "number";
}
function isWorkbuddyHealth(body) {
  if (body === null || typeof body !== "object") return false;
  return body.service === "workbuddy2api";
}
function parseWorkbuddyStatus(body) {
  if (!isWorkbuddyStatus(body)) {
    throw new Error("unexpected workbuddy2api /status response");
  }
  const root = body;
  let balance = 0;
  const accounts = [];
  for (const account of root.accounts) {
    balance += account.credits;
    const nickname = typeof account.nickname === "string" ? account.nickname.trim() : "";
    accounts.push({
      // Unnamed pooled accounts fall back to a short uid so the row stays identifiable.
      name: nickname === "" ? account.uid.slice(0, 8) : nickname,
      ...typeof account.realm === "string" && account.realm !== "" ? { realm: account.realm } : {},
      credits: Math.max(0, Math.round(account.credits))
    });
  }
  accounts.sort((a, b) => b.credits - a.credits);
  return {
    queryable: true,
    kind: "credits",
    unit: "\u5206",
    balance: Math.max(0, Math.round(balance)),
    todayUsed: Math.max(0, Math.round(root.daily_budget.used)),
    accounts
  };
}

// src/host/index.ts
var name = "model-balance";
var inject = ["webServer", "settings", "credentials"];
var ROUTE_PATH = "/model-balance/query";
var OK_TTL_MS = 15e3;
var ERROR_TTL_MS = 15e3;
var PROVIDER_TIMEOUT_MS = 15e3;
var ACCOUNT_LOGIN_URL = "https://platform.deepseek.com/";
var ACCOUNT_CLIENT_VERSION = "1.0.0";
function parseQuery(reqUrl) {
  const url = new URL(reqUrl, "http://localhost");
  const provider = url.searchParams.get("provider");
  return {
    provider: provider === null || provider === "" ? null : provider,
    refresh: url.searchParams.get("refresh") === "1"
  };
}
function jsonResponse(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store"
    }
  });
}
function readSection(settings, ns) {
  try {
    const value = settings.get(ns);
    if (value === void 0 || value === null || typeof value !== "object") return void 0;
    return value;
  } catch {
    return void 0;
  }
}
async function fetchProviderJson(url, apiKey, timeoutMs = PROVIDER_TIMEOUT_MS) {
  const headers = { accept: "application/json" };
  if (apiKey !== void 0 && apiKey !== "") headers.authorization = `Bearer ${apiKey}`;
  const response = await fetch(url, {
    headers,
    signal: AbortSignal.timeout(timeoutMs)
  });
  const text = await response.text();
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    body = void 0;
  }
  return { status: response.status, body };
}
function wireLocale(request) {
  const raw = typeof request?.headers?.get === "function" ? request.headers.get("accept-language") : request?.headers?.["accept-language"];
  return typeof raw === "string" && raw.trim().toLowerCase().startsWith("zh") ? "zh_CN" : "en_US";
}
function walletTotal(wallets) {
  if (!Array.isArray(wallets)) return 0;
  let total = 0;
  for (const wallet of wallets) {
    const value = Number(wallet?.balance);
    if (Number.isFinite(value)) total += value;
  }
  return total;
}
function walletCurrency(wallets) {
  if (!Array.isArray(wallets)) return void 0;
  for (const wallet of wallets) {
    const currency = wallet?.currency;
    if (typeof currency === "string" && currency !== "") return currency;
  }
  return void 0;
}
function round2(value) {
  return Number(value.toFixed(2));
}
function parseAccountBalance(outcome) {
  const toppedUp = round2(walletTotal(outcome?.value));
  const granted = round2(walletTotal(outcome?.bonusWallets));
  return {
    queryable: true,
    kind: "currency",
    currency: walletCurrency(outcome?.value) ?? walletCurrency(outcome?.bonusWallets) ?? "CNY",
    balance: round2(toppedUp + granted),
    toppedUp,
    granted
  };
}
var WORKBUDDY_KEY_ENVS = [
  "WORKBUDDY_API_KEY",
  "WORKBUDDY_MAC_MINI_API_KEY"
];
var GATEWAY_PROBE_TIMEOUT_MS = 8e3;
async function resolveAnyCredential(ctx, keyEnvs) {
  for (const keyEnv of keyEnvs) {
    try {
      const credential = await ctx.credentials.resolve(keyEnv);
      if (credential !== void 0 && credential.value) {
        return credential.value;
      }
    } catch {
    }
  }
  return void 0;
}
async function queryWorkbuddyGateway(ctx, baseURL, configuredKeyEnv) {
  const statusUrl = statusUrlOf(baseURL);
  if (statusUrl === void 0) return void 0;
  const candidates = [
    ...configuredKeyEnv === void 0 ? [] : [configuredKeyEnv],
    ...WORKBUDDY_KEY_ENVS
  ];
  const apiKey = await resolveAnyCredential(ctx, candidates);
  const { status, body } = await fetchProviderJson(
    statusUrl,
    apiKey,
    GATEWAY_PROBE_TIMEOUT_MS
  );
  if (status === 200 && isWorkbuddyStatus(body)) {
    return parseWorkbuddyStatus(body);
  }
  const healthUrl = healthUrlOf(baseURL);
  if (healthUrl !== void 0) {
    const health = await fetchProviderJson(healthUrl, void 0, GATEWAY_PROBE_TIMEOUT_MS);
    if (health.status === 200 && isWorkbuddyHealth(health.body)) {
      if (apiKey === void 0) {
        throw new Error(
          "workbuddy2api \u9700\u8981 API key\uFF1A\u8BF7\u4E3A\u8BE5 provider \u914D\u7F6E apiKeyEnv\uFF08\u5982 WORKBUDDY_API_KEY\uFF09"
        );
      }
      if (status === 401 || status === 403) {
        throw new Error(`workbuddy2api \u62D2\u7EDD\u4E86 API key\uFF08HTTP ${status}\uFF09`);
      }
      throw new Error(`workbuddy2api /status \u8FD4\u56DE HTTP ${status}`);
    }
  }
  return void 0;
}
function optionalService(ctx, key) {
  try {
    const direct = ctx?.[key];
    if (direct !== void 0) return direct;
  } catch {
  }
  try {
    return typeof ctx?.get === "function" ? ctx.get(key) : void 0;
  } catch {
    return void 0;
  }
}
var profileMissReported = false;
function logDiagnostic(ctx, message) {
  try {
    const logger = ctx?.logger;
    if (typeof logger?.warn === "function") logger.warn(`[model-balance] ${message}`);
  } catch {
  }
}
var SETTINGS_SNAPSHOT_TTL_MS = 3e4;
var providerProfiles;
function indexProviderProfiles(into, providers) {
  if (providers === null || typeof providers !== "object") return;
  for (const [id, raw] of Object.entries(providers)) {
    if (raw === null || typeof raw !== "object") continue;
    const entry = raw;
    into.set(id, {
      ...typeof entry.baseURL === "string" && entry.baseURL !== "" ? { baseURL: entry.baseURL } : {},
      ...typeof entry.apiKeyEnv === "string" && entry.apiKeyEnv !== "" ? { apiKeyEnv: entry.apiKeyEnv } : {}
    });
  }
}
function providerProfileIndex(settings, config) {
  const now = Date.now();
  if (providerProfiles !== void 0 && now - providerProfiles.at <= SETTINGS_SNAPSHOT_TTL_MS) {
    return providerProfiles.byId;
  }
  const byId = /* @__PURE__ */ new Map();
  if (typeof settings?.describe === "function") {
    try {
      for (const descriptor of settings.describe() ?? []) {
        indexProviderProfiles(byId, descriptor?.value?.providers);
      }
    } catch {
    }
  }
  if (byId.size === 0 && typeof config?.resolveConfigByPackage === "function") {
    try {
      const synced = config.resolveConfigByPackage("@deepseek-ai/dsh-llm-pi-ai");
      const providers = synced?.providers;
      indexProviderProfiles(
        byId,
        typeof providers?.get === "function" ? providers.get() : providers
      );
    } catch {
    }
  }
  if (typeof settings?.get === "function") {
    for (const ns of ["llm-pi-ai", "llm"]) {
      try {
        indexProviderProfiles(byId, readSection(settings, ns)?.providers);
      } catch {
      }
    }
  }
  providerProfiles = { at: now, byId };
  return byId;
}
function resetProviderProfileCache() {
  providerProfiles = void 0;
}
function apply(ctx) {
  const cache = /* @__PURE__ */ new Map();
  async function queryAccountBalance(providerId, locale) {
    const account = ctx.get?.("deepseekAccount");
    if (account === void 0 || typeof account.getBalance !== "function") {
      return { queryable: false, reason: "no-balance-api", provider: providerId };
    }
    const outcome = await account.getBalance({
      version: ACCOUNT_CLIENT_VERSION,
      locale,
      timezoneOffsetSeconds: -(/* @__PURE__ */ new Date()).getTimezoneOffset() * 60
    });
    if (outcome === null || outcome === void 0) {
      return {
        queryable: false,
        reason: "login-required",
        provider: providerId,
        loginUrl: ACCOUNT_LOGIN_URL
      };
    }
    if (outcome.status !== "ready") {
      throw new Error("account balance query failed");
    }
    return parseAccountBalance(outcome);
  }
  async function queryProvider(providerId, locale) {
    if (matchAccountProvider(providerId) !== void 0) {
      return queryAccountBalance(providerId, locale);
    }
    const settings = optionalService(ctx, "settings");
    const config = optionalService(ctx, "config");
    const index = settings === void 0 && config === void 0 ? void 0 : providerProfileIndex(settings, config);
    const profile = index?.get(providerId);
    if (profile === void 0 && !profileMissReported) {
      profileMissReported = true;
      logDiagnostic(
        ctx,
        `provider "${providerId}" \u4E0D\u5728 DSH \u914D\u7F6E\u7D22\u5F15\u4E2D\uFF1B\u5DF2\u7D22\u5F15 ${String(index?.size ?? 0)} \u4E2A\uFF1A${[...index?.keys() ?? []].join(", ") || "(\u7A7A)"}`
      );
    }
    const configuredBaseURL = profile?.baseURL;
    let configuredKeyEnv = profile?.apiKeyEnv;
    if (configuredKeyEnv === void 0) {
      const deepseek = settings === void 0 ? void 0 : readSection(settings, "llm-deepseek");
      if (typeof deepseek?.apiKeyEnv === "string" && deepseek.apiKeyEnv !== "") {
        configuredKeyEnv = deepseek.apiKeyEnv;
      }
    }
    const strategy = matchStrategy(providerId, configuredBaseURL, configuredKeyEnv);
    if (strategy === void 0) {
      const loginUrl = matchLoginRequired(providerId, configuredBaseURL);
      if (loginUrl !== void 0) {
        return {
          queryable: false,
          reason: "login-required",
          provider: providerId,
          loginUrl
        };
      }
      const pooled = await queryWorkbuddyGateway(ctx, configuredBaseURL, configuredKeyEnv);
      if (pooled !== void 0) return pooled;
      return { queryable: false, reason: "no-balance-api", provider: providerId };
    }
    const credential = await ctx.credentials.resolve(strategy.keyEnv);
    if (credential === void 0 || !credential.value) {
      throw new Error(`credential "${strategy.keyEnv}" is not configured`);
    }
    const { status, body } = await fetchProviderJson(strategy.url, credential.value);
    if (status !== 200) {
      const detail = body?.error?.message ?? body?.message ?? "";
      throw new Error(
        `provider answered HTTP ${status}${detail === "" ? "" : `: ${detail}`}`
      );
    }
    return strategy.parse(body);
  }
  const handler = async (request) => {
    try {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return jsonResponse(405, {
          ok: false,
          error: { code: "method-not-allowed", message: "GET only" }
        });
      }
      const { provider, refresh } = parseQuery(request.url ?? "/");
      if (provider === null) {
        return jsonResponse(400, {
          ok: false,
          error: { code: "bad-request", message: "missing provider" }
        });
      }
      const cached = cache.get(provider);
      if (!refresh && cached !== void 0 && Date.now() - cached.at < (cached.ok ? OK_TTL_MS : ERROR_TTL_MS)) {
        return jsonResponse(200, cached.envelope);
      }
      let envelope;
      try {
        const value = await queryProvider(provider, wireLocale(request));
        envelope = { ok: true, value };
      } catch (error) {
        envelope = {
          ok: false,
          error: {
            code: "provider-query-failed",
            message: error instanceof Error ? error.message : String(error)
          }
        };
      }
      cache.set(provider, {
        at: Date.now(),
        ok: envelope.ok === true,
        envelope
      });
      return jsonResponse(200, envelope);
    } catch (error) {
      return jsonResponse(500, {
        ok: false,
        error: {
          code: "internal",
          message: error instanceof Error ? error.message : String(error)
        }
      });
    }
  };
  ctx.effect(
    () => ctx.webServer.register({
      kind: "exact",
      path: ROUTE_PATH,
      resource: handler
    })
  );
  return () => {
    cache.clear();
  };
}
export {
  apply,
  inject,
  name,
  parseAccountBalance,
  providerProfileIndex,
  resetProviderProfileCache
};
//# sourceMappingURL=index.js.map
