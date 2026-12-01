/**
 * dsh-model-balance client half.
 *
 * Renders a balance pill in the composer's `conversation.input.right` slot
 * (immediately beside the model selector).  Fetches the real account
 * balance from the host route registered by the host half.
 *
 * Refresh triggers:
 *  - mount and every provider switch
 *  - session `running` transitions true → false (turn ended, usage changed);
 *    read through the slot's standard `useSession` / `useConversation` hooks
 *  - periodic poll (every 2 minutes)
 *  - click (bypasses host cache)
 */

import * as React from "react"
import { jsx } from "react/jsx-runtime"
import type { BalanceQueryResult } from "../types.js"

/**
 * JSX helper: React 18's `jsx(type, props, key)` takes children via
 * `props.children`, not as extra positional args.  This wrapper matches the
 * common `createElement(type, props, ...children)` calling convention so the
 * icon/pill trees below render their children correctly.
 */
function h(type: any, props: any, ...children: any[]) {
  return jsx(type, { ...props, children })
}

// ---------------------------------------------------------------------------
// Icons (react/jsx-runtime elements)
// ---------------------------------------------------------------------------

function CoinIcon() {
  return h(
    "svg",
    { viewBox: "0 0 14 14", width: 12, height: 12, "aria-hidden": true },
    h("circle", { cx: 7, cy: 7, r: 6.1, fill: "none", stroke: "currentColor", strokeWidth: 1.2 }),
    h("path", {
      d: "M4.7 4.1 7 6.9l2.3-2.8M7 6.9v3.4M5.3 8h3.4M5.3 9.7h3.4",
      fill: "none", stroke: "currentColor", strokeWidth: 1.1,
      strokeLinecap: "round", strokeLinejoin: "round",
    }),
  )
}

function GaugeIcon() {
  return h(
    "svg",
    { viewBox: "0 0 14 14", width: 12, height: 12, "aria-hidden": true },
    h("path", {
      d: "M2.2 10.2a4.8 4.8 0 1 1 9.6 0",
      fill: "none", stroke: "currentColor", strokeWidth: 1.2, strokeLinecap: "round",
    }),
    h("path", {
      d: "M7 10.2 9.4 7.2",
      fill: "none", stroke: "currentColor", strokeWidth: 1.2, strokeLinecap: "round",
    }),
  )
}

function WarnIcon() {
  return h(
    "svg",
    { viewBox: "0 0 14 14", width: 12, height: 12, "aria-hidden": true },
    h("path", {
      d: "M7 2 12.6 11.6H1.4L7 2Z",
      fill: "none", stroke: "currentColor", strokeWidth: 1.2, strokeLinejoin: "round",
    }),
    h("path", { d: "M7 5.8v2.6", stroke: "currentColor", strokeWidth: 1.2, strokeLinecap: "round" }),
    h("circle", { cx: 7, cy: 10, r: 0.7, fill: "currentColor" }),
  )
}

function ExternalIcon() {
  return h(
    "svg",
    { viewBox: "0 0 14 14", width: 12, height: 12, "aria-hidden": true },
    h("path", {
      d: "M8.5 2.5h3v3M11.5 2.5 6.5 7.5M7 3.5H4a.5.5 0 0 0-.5.5v6a.5.5 0 0 0 .5.5h6a.5.5 0 0 0 .5-.5V7",
      fill: "none", stroke: "currentColor", strokeWidth: 1.2, strokeLinecap: "round", strokeLinejoin: "round",
    }),
  )
}

// ---------------------------------------------------------------------------
// Formatting helpers
// ---------------------------------------------------------------------------

function symbolOf(currency: string): string {
  if (currency === "CNY") return "¥"
  if (currency === "USD") return "$"
  return `${currency} `
}

function formatReset(resetTime: string): string {
  const date = new Date(resetTime)
  if (Number.isNaN(date.getTime())) return resetTime
  return date.toLocaleString(undefined, {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
}

function quotaWindowLabel(t: (key: string) => string, window: string): string {
  if (window === "weekly") return t("quota.window.weekly")
  if (window === "hourly") return t("quota.window.hourly")
  return window
}

function quotaPercent(remaining: number, limit: number): number {
  return limit > 0 ? Math.round((remaining / limit) * 100) : 0
}

/** Whole credits with a fixed thousands separator (`17,554`). */
function formatCredits(value: number): string {
  return Math.round(value).toLocaleString("en-US")
}

/**
 * Credits worth flagging, mirroring the currency pill's "low balance" tones.
 *
 * `CREDITS_WARN_BELOW` is a display threshold only: roughly three days at the
 * observed ~700 credits/day, so the pill turns amber before the pool runs dry.
 */
const CREDITS_WARN_BELOW = 3_000

function creditsTone(balance: number): "error" | "warn" | undefined {
  if (balance <= 0) return "error"
  if (balance < CREDITS_WARN_BELOW) return "warn"
  return undefined
}

// ---------------------------------------------------------------------------
// Credits hover card (inline styles: the injected sheet may lag a hot reload)
// ---------------------------------------------------------------------------

const PILL_WRAP_STYLE = { position: "relative" as const, display: "flex", flex: "none" }

const HOVER_CARD_STYLE: Record<string, string | number> = {
  position: "absolute",
  bottom: "calc(100% + 8px)",
  right: 0,
  zIndex: 40,
  minWidth: 200,
  maxWidth: 340,
  padding: "8px 10px",
  borderRadius: 10,
  background: "var(--dsw-alias-bg-overlay, #ffffff)",
  border: "1px solid var(--dsw-alias-border-l1, rgba(0, 0, 0, .12))",
  boxShadow: "0 8px 24px rgba(0, 0, 0, .14)",
  color: "var(--dsw-alias-label-primary, #111111)",
  fontSize: 12,
  fontWeight: 400,
  lineHeight: "18px",
  whiteSpace: "nowrap",
  textAlign: "left",
  pointerEvents: "none",
}

const HOVER_CARD_HEAD_STYLE: Record<string, string | number> = {
  paddingBottom: 6,
  marginBottom: 6,
  borderBottom: "1px solid var(--dsw-alias-border-l1, rgba(0, 0, 0, .12))",
  color: "var(--dsw-alias-label-secondary)",
}

const HOVER_CARD_ROW_STYLE: Record<string, string | number> = {
  display: "flex",
  gap: 12,
  alignItems: "center",
  justifyContent: "space-between",
}

const HOVER_CARD_NAME_STYLE: Record<string, string | number> = {
  display: "flex",
  alignItems: "center",
  overflow: "hidden",
  textOverflow: "ellipsis",
  maxWidth: 210,
}

const HOVER_CARD_VALUE_STYLE: Record<string, string | number> = {
  fontVariantNumeric: "tabular-nums",
  color: "var(--dsw-alias-label-secondary)",
}

const REALM_ICON_STYLE: Record<string, string | number> = {
  marginRight: 4,
  fontSize: 11,
  lineHeight: "1",
}

/** Marks which domain a pooled account belongs to (cn pool vs. global pool). */
const REALM_ICONS: Record<string, string> = { cn: "🇨🇳", global: "🌏" }

function realmIcon(realm: string): string {
  return REALM_ICONS[realm] ?? "🌐"
}

// ---------------------------------------------------------------------------
// DSH CSS injection
// ---------------------------------------------------------------------------

const CSS = `.dshMb_root{height:28px;cursor:pointer;color:var(--dsw-alias-label-secondary);user-select:none;white-space:nowrap;align-items:center;gap:4px;padding:0 8px;font-size:13px;font-weight:500;line-height:20px;font-variant-numeric:tabular-nums;display:flex;flex:none;border:none;background:0 0;border-radius:24px}.dshMb_root:hover{background:var(--dsw-alias-interactive-bg-hover)}.dshMb_icon{display:flex;flex:none}.dshMb_root[data-tone=dim]{color:var(--dsw-alias-label-dimmed)}.dshMb_root[data-tone=warn]{color:var(--dsw-alias-state-warn-label)}.dshMb_root[data-tone=error]{color:var(--dsw-alias-state-error-primary)}.dshMb_root[data-tone=dim] .dshMb_icon{color:var(--dsw-alias-label-dimmed)}.dshMb_root:not([data-tone]) .dshMb_icon{color:var(--dsw-alias-label-caption)}`

const TAG_ID = "dsh-model-balance/BalancePill.module.css"

if (typeof document !== "undefined") {
  const selector = `style[data-plugin-css=${JSON.stringify(TAG_ID)}]`
  const existing = document.querySelector<HTMLStyleElement>(selector)
  if (existing === null) {
    const tag = document.createElement("style")
    tag.dataset.plugin = "dsh-model-balance"
    tag.dataset.pluginCss = TAG_ID
    tag.textContent = CSS
    document.head.appendChild(tag)
  } else if (existing.textContent !== CSS) {
    // Hot reload replaces this module but keeps the page: refresh the sheet so
    // rules added since the first load (the hover card) actually apply.
    existing.textContent = CSS
  }
}

const CLS = {
  root: "dshMb_root",
  icon: "dshMb_icon",
}

// ---------------------------------------------------------------------------
// Balance pill component
// ---------------------------------------------------------------------------

const QUERY_PATH = "/model-balance/query"
const POLL_MS = 120_000
/** Delay between a finished turn and the forced refresh (ms). */
const TURN_END_SETTLE_MS = 1_200

interface QueryState {
  status: "idle" | "loading" | "ready" | "error"
  provider?: string
  value?: BalanceQueryResult
  message?: string
}

/**
 * Fallback selector hook for DSH builds whose slot scope provides neither
 * `useSession` nor `useConversation`.  It calls no hook of its own, so using it
 * keeps this component's hook order stable.
 */
function useNoSessionState(): undefined {
  return undefined
}

/** Selector for the authoritative "a turn is in flight" bit. */
function selectRunning(snapshot: any): boolean {
  return snapshot?.running === true
}

/**
 * Render a `<button>` that displays the real balance of the current model's
 * provider account, or "暂不支持" / "查询失败" when appropriate.
 *
 * Props come from the slot system:
 *  - `directory`: SnapshotStore<ModelDirectoryState> (from inject)
 *  - `t`: locale translator (slot locale)
 *  - `useSession` / `useConversation`: standard session-scope selector hooks
 *    (both snapshots expose the authoritative `running` bit)
 *  - `session`: legacy owner share kept as a fallback for older builds
 */
function BalancePill(props: any) {
  const { directory, t, load } = props
  const { useSyncExternalStore, useState, useRef, useEffect, useCallback } = React

  const subscribe = useCallback(
    (fn: () => void) => directory?.subscribe(fn) ?? (() => {}),
    [directory],
  )
  const getSnapshot = useCallback(() => directory?.getSnapshot(), [directory])
  const state = useSyncExternalStore(subscribe, getSnapshot)

  // The slot renderer injects standard props, not a `session` object: hook
  // sources named `session` / `conversation` arrive as `useSession` /
  // `useConversation`.  Older builds exposed `session` directly, so fall back
  // to it when neither hook is present.
  const useSessionState =
    props.useSession ?? props.useConversation ?? useNoSessionState
  const observedRunning = useSessionState(selectRunning)
  const running =
    typeof observedRunning === "boolean"
      ? observedRunning
      : props.session?.running === true
  const current = state?.current ?? null
  const provider: string | null = current === null ? null : current.provider

  // Load the directory on mount so `current` is populated (host does not push it)
  useEffect(() => {
    load?.()
  }, [load])
  const groupName =
    provider === null
      ? ""
      : (state.groups.find((g: any) => g.id === provider)?.name ?? provider)

  const [query, setQuery] = useState<QueryState>({ status: "idle" })
  // Hover state for the credits hover card. Driven by React events and styled
  // inline on purpose: the injected stylesheet can lag behind a hot reload, and
  // a hover card that silently misses its rules stretches the composer instead.
  const [tipOpen, setTipOpen] = useState(false)
  const seqRef = useRef(0)

  const runQuery = useCallback(
    (prov: string, bypass: boolean) => {
      const seq = ++seqRef.current
      setQuery((prev: QueryState) =>
        prev.status === "idle" || prev.provider !== prov
          ? { status: "loading", provider: prov }
          : prev,
      )
      fetch(
        `${QUERY_PATH}?provider=${encodeURIComponent(prov)}${bypass ? "&refresh=1" : ""}`,
        { headers: { accept: "application/json" } },
      )
        .then((r) =>
          r.json().catch(() => ({
            ok: false,
            error: { code: "bad-response", message: `HTTP ${r.status}` },
          })),
        )
        .then((body: any) => {
          if (seq !== seqRef.current) return
          if (body !== null && typeof body === "object" && body.ok === true) {
            setQuery({ status: "ready", provider: prov, value: body.value })
          } else {
            setQuery({
              status: "error",
              provider: prov,
              message: body?.error?.message ?? String(body),
            })
          }
        })
        .catch((err: unknown) => {
          if (seq !== seqRef.current) return
          setQuery({
            status: "error",
            provider: prov,
            message: err instanceof Error ? err.message : String(err),
          })
        })
    },
    [],
  )

  // On provider change → query
  useEffect(() => {
    if (provider === null) {
      seqRef.current += 1
      setQuery({ status: "idle" })
      return
    }
    runQuery(provider, false)
  }, [provider, runQuery])

  // On turn end (running true→false) → force refresh once the provider's
  // billing endpoint has had a moment to account for the finished turn.
  const prevRunningRef = useRef(running)
  const providerRef = useRef(provider)
  useEffect(() => {
    providerRef.current = provider
  }, [provider])
  useEffect(() => {
    const was = prevRunningRef.current
    prevRunningRef.current = running
    if (!was || running) return
    const timer = setTimeout(() => {
      const prov = providerRef.current
      if (prov !== null) runQuery(prov, true)
    }, TURN_END_SETTLE_MS)
    return () => clearTimeout(timer)
  }, [running, runQuery])

  // Periodic poll
  useEffect(() => {
    if (provider === null) return
    const timer = setInterval(() => runQuery(provider, false), POLL_MS)
    return () => clearInterval(timer)
  }, [provider, runQuery])

  if (provider === null) return null

  // --- Idle / loading ---
  if (query.status === "idle" || query.status === "loading") {
    return h(
      "div",
      {
        className: CLS.root,
        "data-tone": "dim",
        title: t("tooltip.loading", { provider: groupName }),
      },
      h("span", { className: CLS.icon }, h(CoinIcon, {})),
      h("span", {}, t("pill.querying")),
    )
  }

  // --- Error ---
  if (query.status === "error") {
    return h(
      "button",
      {
        type: "button",
        className: CLS.root,
        "data-tone": "error",
        title: t("tooltip.error", { message: query.message }),
        "aria-label": t("aria.error", { provider: groupName, message: query.message }),
        onClick: () => runQuery(provider, true),
      },
      h("span", { className: CLS.icon }, h(WarnIcon, {})),
      h("span", {}, t("pill.error")),
    )
  }

  const value = query.value!

  // --- Unqueryable ---
  if (value.queryable === false) {
    if (value.reason === "login-required" && value.loginUrl !== undefined) {
      const url = value.loginUrl
      return h(
        "button",
        {
          type: "button",
          className: CLS.root,
          "data-tone": "dim",
          title: t("tooltip.login", { provider: groupName, url }),
          "aria-label": t("aria.login", { provider: groupName }),
          onClick: () => {
            window.open(url, "_blank", "noopener,noreferrer")
          },
        },
        h("span", { className: CLS.icon }, h(ExternalIcon, {})),
        h("span", {}, t("pill.login")),
      )
    }
    return h(
      "button",
      {
        type: "button",
        className: CLS.root,
        "data-tone": "error",
        title: t("tooltip.unqueryable", { provider: groupName }),
        "aria-label": t("aria.unqueryable", { provider: groupName }),
        onClick: () => runQuery(provider, true),
      },
      h("span", { className: CLS.icon }, h(WarnIcon, {})),
      h("span", {}, t("pill.unqueryable")),
    )
  }

  // --- Quota ---
  if (value.kind === "quota") {
    const dims =
      value.dims !== undefined && value.dims.length > 1 ? value.dims : undefined
    const toneOf = (remaining: number, limit: number): string | undefined =>
      remaining <= 0
        ? "error"
        : limit > 0 && remaining <= limit * 0.1
          ? "warn"
          : undefined
    const tone =
      dims !== undefined
        ? dims.reduce<string | undefined>(
            (acc, d) =>
              acc === "error" ? acc : toneOf(d.remaining, d.limit) ?? acc,
            undefined,
          )
        : toneOf(value.remaining, value.limit)

    const quotaText =
      dims !== undefined
        ? dims
            .map(
              (d) =>
                `${quotaWindowLabel(t, d.window)} ${quotaPercent(d.remaining, d.limit)}%`,
            )
            .join(" · ")
        : t("quota.value", { remaining: value.remaining, limit: value.limit })

    const title =
      dims !== undefined
        ? t("tooltip.quota.dims", {
            provider: groupName,
            dims: dims
              .map(
                (d) =>
                  `${quotaWindowLabel(t, d.window)} ${quotaPercent(d.remaining, d.limit)}% (${d.remaining}/${d.limit})` +
                  (d.resetTime !== undefined
                    ? ` · ${t("tooltip.quota.resets")} ${formatReset(d.resetTime)}`
                    : ""),
              )
              .join("\n"),
          })
        : t("tooltip.quota", {
            provider: groupName,
            remaining: value.remaining,
            limit: value.limit,
            reset: value.resetTime !== undefined ? formatReset(value.resetTime) : "?",
          })

    const ariaLabel =
      dims !== undefined
        ? t("aria.quota.dims", { provider: groupName, dims: quotaText })
        : t("aria.quota", {
            provider: groupName,
            remaining: value.remaining,
            limit: value.limit,
          })

    return h(
      "button",
      {
        type: "button",
        className: CLS.root,
        ...(tone !== undefined ? { "data-tone": tone } : {}),
        title,
        "aria-label": ariaLabel,
        onClick: () => runQuery(provider, true),
      },
      h("span", { className: CLS.icon }, h(GaugeIcon, {})),
      h("span", {}, quotaText),
    )
  }

  // --- Pooled credits (workbuddy2api and similar gateways) ---
  if (value.kind === "credits") {
    const unit = value.unit === "" ? "分" : value.unit
    const balance = formatCredits(value.balance)
    const todayText = value.todayUsed === undefined ? "—" : formatCredits(value.todayUsed)
    const tone = creditsTone(value.balance)
    // Defensive: a cached answer from an older host half may carry a count
    // instead of rows, and rendering must never throw the pill away.
    const accounts: any[] = Array.isArray(value.accounts) ? value.accounts : []

    return h(
      "div",
      {
        style: PILL_WRAP_STYLE,
        onMouseEnter: () => setTipOpen(true),
        onMouseLeave: () => setTipOpen(false),
      },
      h(
        "button",
        {
          type: "button",
          className: CLS.root,
          ...(tone !== undefined ? { "data-tone": tone } : {}),
          "aria-label": t("aria.credits", {
            provider: groupName,
            today: todayText,
            balance,
            unit,
          }),
          onClick: () => runQuery(provider, true),
        },
        h("span", { className: CLS.icon }, h(CoinIcon, {})),
        h("span", {}, t("credits.value", { balance, unit })),
      ),
      // A self-drawn card rather than a `title`: the desktop shell does not
      // reliably show native tooltips, and the per-account rows need layout.
      tipOpen
        ? h(
            "div",
            { style: HOVER_CARD_STYLE, role: "tooltip" },
            h(
              "div",
              { style: HOVER_CARD_HEAD_STYLE },
              t("tip.credits.head", { today: todayText, balance, unit }),
            ),
            accounts.map((account: any) =>
              h(
                "div",
                { style: HOVER_CARD_ROW_STYLE, key: `${account.realm ?? ""}:${account.name}` },
                h(
                  "span",
                  { style: HOVER_CARD_NAME_STYLE },
                  account.realm === undefined
                    ? null
                    : h(
                        "span",
                        {
                          style: REALM_ICON_STYLE,
                          title: String(account.realm),
                          "aria-label": String(account.realm),
                        },
                        realmIcon(String(account.realm)),
                      ),
                  account.name,
                ),
                h(
                  "span",
                  { style: HOVER_CARD_VALUE_STYLE },
                  t("tip.credits.account", {
                    credits: formatCredits(account.credits),
                    unit,
                  }),
                ),
              ),
            ),
          )
        : null,
    )
  }

  // --- Currency ---
  const symbol = symbolOf(value.currency)
  const balanceText = `${symbol} ${value.balance.toFixed(2)}`
  const tone =
    value.balance <= 0.005 ? "error" : value.balance < 20 ? "warn" : undefined

  return h(
    "button",
    {
      type: "button",
      className: CLS.root,
      ...(tone !== undefined ? { "data-tone": tone } : {}),
      title: t("tooltip.currency", {
        provider: groupName,
        balance: value.balance.toFixed(2),
      }),
      "aria-label": t("aria.currency", {
        provider: groupName,
        balance: value.balance.toFixed(2),
      }),
      onClick: () => runQuery(provider, true),
    },
    h("span", { className: CLS.icon }, h(CoinIcon, {})),
    h("span", {}, balanceText),
  )
}

// ---------------------------------------------------------------------------
// Locales
// ---------------------------------------------------------------------------

const zh: Record<string, string> = {
  "pill.querying": "查询中…",
  "pill.error": "查询失败",
  "pill.unqueryable": "暂不支持",
  "pill.login": "点击登录查看",
  "quota.value": "{remaining}/{limit} 次",
  "quota.window.weekly": "7d",
  "quota.window.hourly": "5h",
  "credits.value": "{balance} {unit}",
  "tip.credits.head": "本日消耗 {today} {unit} · 当前余额 {balance} {unit}",
  "tip.credits.account": "{credits} {unit}",
  "aria.credits": "{provider} 当前余额 {balance} {unit}，本日消耗 {today} {unit}",
  "tooltip.loading": "正在查询 {provider} 余额…",
  "tooltip.currency": "{provider} 账户余额 ¥{balance}（点击刷新）",
  "tooltip.quota":
    "{provider} 配额剩余 {remaining}/{limit} 次 · 重置：{reset}（点击刷新）",
  "tooltip.quota.dims": "{provider} 配额：{dims}（点击刷新）",
  "tooltip.quota.resets": "重置",
  "tooltip.unqueryable": "{provider} 暂不支持余额查询（点击重试）",
  "tooltip.login": "{provider} 余额需在控制台查看（点击打开 {url}）",
  "tooltip.error": "余额查询失败：{message}（点击重试）",
  "aria.currency": "{provider} 账户余额 {balance} 元",
  "aria.quota": "{provider} 配额剩余 {remaining} 次，共 {limit} 次",
  "aria.quota.dims": "{provider} 配额：{dims}",
  "aria.unqueryable": "{provider} 暂不支持余额查询",
  "aria.login": "{provider} 余额需登录查看",
  "aria.error": "{provider} 余额查询失败：{message}",
}

const en: Record<string, string> = {
  "pill.querying": "Checking…",
  "pill.error": "Query failed",
  "pill.unqueryable": "Not supported",
  "pill.login": "Log in to view",
  "quota.value": "{remaining}/{limit} req",
  "quota.window.weekly": "7d",
  "quota.window.hourly": "5h",
  "credits.value": "{balance} {unit}",
  "tip.credits.head": "{today} {unit} spent today · {balance} {unit} left",
  "tip.credits.account": "{credits} {unit}",
  "aria.credits": "{provider} credits: {balance} {unit} left, {today} {unit} spent today",
  "tooltip.loading": "Querying {provider} balance…",
  "tooltip.currency": "{provider} account balance ¥{balance} (click to refresh)",
  "tooltip.quota":
    "{provider} quota {remaining}/{limit} requests left · resets {reset} (click to refresh)",
  "tooltip.quota.dims": "{provider} quota: {dims} (click to refresh)",
  "tooltip.quota.resets": "resets",
  "tooltip.unqueryable": "{provider} balance query is not supported (click to retry)",
  "tooltip.login": "{provider} balance must be viewed in its console (click to open {url})",
  "tooltip.error": "Balance query failed: {message} (click to retry)",
  "aria.currency": "{provider} account balance: {balance}",
  "aria.quota": "{provider} quota: {remaining} of {limit} requests left",
  "aria.quota.dims": "{provider} quota: {dims}",
  "aria.unqueryable": "{provider} balance query is not supported",
  "aria.login": "{provider} balance requires login",
  "aria.error": "{provider} balance query failed: {message}",
}

// ---------------------------------------------------------------------------
// Plugin registration
// ---------------------------------------------------------------------------

const NS = "model-balance"

// `directoryFor` lives on the `modelDirectories` service whose methods rebind
// `this.ctx` to the caller context (cordis traceable services). Resolving that
// context requires the same backing services the resolver itself declares, so
// declare them here too — otherwise `ctx.remote.session` fails with
// "cannot get property remote.session without inject" when the slot inject runs.
export const inject = [
  "slots",
  "locale",
  "modelDirectories",
  "sessions",
  "remote",
  "remote.session",
] as const

export function apply(ctx: any): void {
  ctx.effect(
    () => ctx.locale.register(NS, { zh, en }),
    "model-balance: dictionaries",
  )

  ctx.inject(["slots", "modelDirectories"], (scope: any) => {
    const models = scope.modelDirectories

    scope.slots.inject("conversation.input.right", () =>
      scope.slots.register(
        {
          name: "conversation.input.right",
          id: "model-balance",
          order: 100,
          locale: NS,
          inject: (sessionId: string) => {
            const directory = models.directoryFor(sessionId)
            return {
              directory: directory.store,
              load: () => {
                directory.load().catch(() => {})
              },
            }
          },
        },
        BalancePill,
      ),
    )
  })
}

export { BalancePill }
