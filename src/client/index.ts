/**
 * dsh-model-balance client half.
 *
 * Renders a balance pill in the composer's `conversation.input.right` slot
 * (immediately beside the model selector).  Fetches the real account
 * balance from the host route registered by the host half.
 *
 * Refresh triggers:
 *  - mount and every provider switch (bypasses the host cache)
 *  - turn end: session activity true → false, re-read at 1.2 s / 5 s / 20 s
 *    because billing back-ends post a turn's charge with a delay; activity is
 *    OR-ed from `useSession`, `useSessionStatus` and `useChat` so one missing
 *    source cannot silence the refresh
 *  - periodic poll (every minute, bypasses the host cache, pauses while hidden)
 *  - window focus / page becoming visible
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
/** Periodic poll while the page is visible. It bypasses the host cache. */
const POLL_MS = 60_000
/**
 * Forced refreshes after a turn ends, in ms.
 *
 * A billing back-end posts a turn's charge slightly after the turn settles, and
 * the official Platform wallet can lag tens of seconds, so one late read is easy
 * to miss: re-read a few times and let the newest answer win.
 */
const TURN_END_REFRESH_DELAYS: readonly number[] = [1_200, 5_000, 20_000]

interface QueryState {
  status: "idle" | "loading" | "ready" | "error"
  provider?: string
  value?: BalanceQueryResult
  message?: string
}

/** Selector for the authoritative "a turn is in flight" bit. */
function selectRunning(snapshot: any): boolean {
  return snapshot?.running === true
}

/** Selector over the per-session UI status table (an independent running source). */
function selectStatusRunning(statusMap: any, sessionId: string | undefined): boolean {
  if (sessionId === undefined) return false
  const status = typeof statusMap?.get === "function" ? statusMap.get(sessionId) : undefined
  return status?.running === true
}

/**
 * Last observed turn activity per session, kept at module scope on purpose.
 *
 * The composer can remount the pill (a replacement session binding does exactly
 * that).  A per-instance ref would then start life already "idle" and swallow
 * the true → false edge that drives the end-of-turn refresh.
 */
const lastTurnActivity = new Map<string, boolean>()

/** Record the current activity bit, reporting whether this render saw a turn end. */
function takeTurnEnded(key: string, active: boolean): boolean {
  const wasActive = lastTurnActivity.get(key) === true
  lastTurnActivity.set(key, active)
  return wasActive && !active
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
function PillBody(props: any) {
  const { directory, t, load } = props
  const { useSyncExternalStore, useState, useRef, useEffect, useCallback } = React

  const subscribe = useCallback(
    (fn: () => void) => directory?.subscribe(fn) ?? (() => {}),
    [directory],
  )
  const getSnapshot = useCallback(() => directory?.getSnapshot(), [directory])
  const state = useSyncExternalStore(subscribe, getSnapshot)

  // Turn activity is resolved by the outer component and handed down as a plain
  // boolean: calling the slot's selector hooks conditionally from in here would
  // change how many hooks run between renders ("Rendered more hooks than during
  // the previous render") whenever a slot standard prop appears with the same id.
  const running = props.running === true
  const sessionId: string | undefined =
    typeof props.sessionId === "string" ? props.sessionId : undefined
  const current = state?.current ?? null
  const provider: string | null = current?.provider ?? null

  // Load the directory on mount so `current` is populated (host does not push it),
  // and keep retrying while it is still empty: a model switch remounts the pill and
  // can hand it a directory that has not loaded yet, which used to hide the pill
  // for good (provider stayed null).
  const reloadTriesRef = useRef(0)
  useEffect(() => {
    load?.()
  }, [load])
  useEffect(() => {
    if (provider !== null) {
      reloadTriesRef.current = 0
      return
    }
    if (reloadTriesRef.current >= 20) return
    const timer = window.setTimeout(() => {
      reloadTriesRef.current += 1
      load?.()
    }, 700)
    return () => window.clearTimeout(timer)
  }, [provider, load])

  const groupName =
    provider === null
      ? ""
      : (state?.groups?.find?.((g: any) => g.id === provider)?.name ?? provider)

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

  // On provider change → query.  A model switch can land on an answer the host
  // cached minutes ago, so bypass that cache here: the pill must show the newly
  // selected provider's real balance the moment it appears.
  useEffect(() => {
    if (provider === null) {
      seqRef.current += 1
      setQuery({ status: "idle" })
      return
    }
    runQuery(provider, true)
  }, [provider, runQuery])

  const providerRef = useRef(provider)
  useEffect(() => {
    providerRef.current = provider
  }, [provider])

  // On turn end (activity true→false) → re-read the balance a few times,
  // bypassing the host cache, until the provider has posted the charge.
  const turnEndTimersRef = useRef<number[]>([])
  const sessionKey = sessionId ?? "default"
  useEffect(() => {
    if (!takeTurnEnded(sessionKey, running)) return
    for (const timer of turnEndTimersRef.current) window.clearTimeout(timer)
    turnEndTimersRef.current = TURN_END_REFRESH_DELAYS.map((delay) =>
      window.setTimeout(() => {
        const prov = providerRef.current
        if (prov !== null) runQuery(prov, true)
      }, delay),
    )
  }, [running, runQuery, sessionKey])

  // Timers outlive a single render pass, so they are cleared on unmount only.
  useEffect(
    () => () => {
      for (const timer of turnEndTimersRef.current) window.clearTimeout(timer)
      turnEndTimersRef.current = []
    },
    [],
  )

  // Periodic poll: bypasses the host cache, pauses while the page is hidden or
  // resuming, and skips providers whose answer is "no balance endpoint at all".
  const queryRef = useRef(query)
  useEffect(() => {
    queryRef.current = query
  }, [query])
  useEffect(() => {
    if (provider === null) return
    const tick = (): void => {
      if (typeof document !== "undefined" && document.hidden) return
      if (queryRef.current.value !== undefined && queryRef.current.value.queryable === false) return
      runQuery(provider, true)
    }
    const timer = window.setInterval(tick, POLL_MS)
    return () => window.clearInterval(timer)
  }, [provider, runQuery])

  // Coming back to the window shows whatever the host already holds; that read
  // may use the cache so focus changes do not hammer the provider.
  useEffect(() => {
    if (provider === null || typeof document === "undefined") return
    const refreshIfVisible = (): void => {
      if (document.visibilityState !== "visible") return
      const prov = providerRef.current
      if (prov !== null) runQuery(prov, false)
    }
    document.addEventListener("visibilitychange", refreshIfVisible)
    window.addEventListener("focus", refreshIfVisible)
    return () => {
      document.removeEventListener("visibilitychange", refreshIfVisible)
      window.removeEventListener("focus", refreshIfVisible)
    }
  }, [provider, runQuery])

  // No provider yet: the directory has not published the current model (a model
  // switch remounts the pill before the new binding loads). Render a waiting
  // shell instead of `null` — returning nothing leaves an empty gap where the
  // balance used to be, which reads as "the plugin broke".
  if (provider === null) {
    return h(
      "div",
      {
        className: CLS.root,
        "data-tone": "dim",
        title: t("tooltip.waiting", {}),
        "aria-label": t("aria.waiting", {}),
      },
      h("span", { className: CLS.icon }, h(CoinIcon, {})),
      h("span", {}, t("pill.waiting")),
    )
  }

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

  const value = query.value
  if (value === null || value === undefined || typeof value !== "object") {
    return h(
      "button",
      {
        type: "button",
        className: CLS.root,
        "data-tone": "error",
        title: t("tooltip.error", { message: "empty answer" }),
        "aria-label": t("aria.error", { message: "empty answer" }),
        onClick: () => runQuery(provider, true),
      },
      h("span", { className: CLS.icon }, h(WarnIcon, {})),
      h("span", {}, t("pill.error")),
    )
  }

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
  // A host answer is expected to carry a number, but a malformed/older payload
  // must not throw inside render: a thrown renderer unmounts the whole pill (the
  // slot boundary then leaves an empty gap where the balance used to be).
  const symbol = symbolOf(value.currency)
  const amount = typeof value.balance === "number" ? value.balance : Number(value.balance)
  const amountOk = Number.isFinite(amount)
  const balanceText = `${symbol} ${amountOk ? amount.toFixed(2) : "—"}`
  const tone =
    !amountOk ? "error" : amount <= 0.005 ? "error" : amount < 20 ? "warn" : undefined

  return h(
    "button",
    {
      type: "button",
      className: CLS.root,
      ...(tone !== undefined ? { "data-tone": tone } : {}),
      title: t("tooltip.currency", {
        provider: groupName,
        balance: amountOk ? amount.toFixed(2) : "—",
      }),
      "aria-label": t("aria.currency", {
        provider: groupName,
        balance: amountOk ? amount.toFixed(2) : "—",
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
  "pill.waiting": "余额…",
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
  "tooltip.waiting": "正在读取当前模型的供应商…",
  "aria.waiting": "正在读取当前模型的供应商",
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
  "pill.waiting": "Balance…",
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
  "tooltip.waiting": "Reading the current model's provider…",
  "aria.waiting": "Reading the current model's provider",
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
// Turn activity probe
// ---------------------------------------------------------------------------

/**
 * Read one slot selector hook and report whether a turn is in flight.
 *
 * This lives in its own component on purpose: the parent mounts it only when the
 * slot actually hands that hook over, so the hook count of the component that
 * owns those hooks never changes between renders.
 */
function TurnSignalProbe(props: any): null {
  const active = props.hook(props.selector) === true
  const onChange = props.onChange
  React.useEffect(() => {
    onChange(active)
  }, [active, onChange])
  return null
}

/**
 * Resolve turn activity from every source the slot offers, then render the pill.
 *
 * Sources are OR-ed: a build that withholds one of them contributes nothing
 * instead of pinning the bit to `false`, which is what made the end-of-turn
 * refresh vanish silently. Each source is read inside its own probe component so
 * a prop appearing or disappearing can never break this component's hook order.
 */
function BalancePill(props: any) {
  const { useState, useRef, useEffect, useCallback } = React
  const [sessionRunning, setSessionRunning] = useState(false)
  const [statusRunning, setStatusRunning] = useState(false)

  const sessionId: string | undefined =
    typeof props.sessionId === "string" ? props.sessionId : undefined
  const sessionIdRef = useRef(sessionId)
  sessionIdRef.current = sessionId
  const statusSelector = useCallback(
    (statusMap: any) => selectStatusRunning(statusMap, sessionIdRef.current),
    [],
  )

  const sessionHook = typeof props.useSession === "function" ? props.useSession : undefined
  const statusHook =
    typeof props.useSessionStatus === "function" ? props.useSessionStatus : undefined

  // Which turn-activity sources this DSH build actually hands the slot. Left on
  // `window` (not logged) so a "balance stopped auto-refreshing" report can be
  // diagnosed from the page console without a rebuild.
  useEffect(() => {
    try {
      ;(globalThis as any).__mbTurnDiagnostics = {
        sessionHook: typeof props.useSession,
        statusHook: typeof props.useSessionStatus,
        sessionId,
      }
    } catch {
      /* a frozen global must not break rendering */
    }
  }, [props.useSession, props.useSessionStatus, sessionId])

  const running =
    sessionRunning || statusRunning || props.session?.running === true

  return h(
    React.Fragment,
    null,
    sessionHook === undefined
      ? null
      : h(TurnSignalProbe, {
          hook: sessionHook,
          selector: selectRunning,
          onChange: setSessionRunning,
        }),
    statusHook === undefined
      ? null
      : h(TurnSignalProbe, {
          hook: statusHook,
          selector: statusSelector,
          onChange: setStatusRunning,
        }),
    h(PillBody, { ...props, running }),
  )
}

// ---------------------------------------------------------------------------
// Render guard
// ---------------------------------------------------------------------------

/**
 * Keep the pill's own render errors inside the pill.
 *
 * The slot has an error boundary of its own, but a crashed entry renders an
 * empty placeholder: the balance silently disappears from the composer. This
 * guard shows an explicit "click to retry" pill instead, and records the error
 * on `window.__mbLastError` for diagnosis.
 */
function createPillBoundary(): any {
  return class PillBoundary extends React.Component<
    any,
    { failed: boolean; detail: string }
  > {
    state = { failed: false, detail: "" }

    static getDerivedStateFromError(error: unknown): { failed: boolean; detail: string } {
      const detail =
        error instanceof Error
          ? `${error.name}: ${error.message}`
          : String(error ?? "unknown error")
      return { failed: true, detail }
    }

    componentDidCatch(error: unknown): void {
      try {
        ;(globalThis as any).__mbLastError = String((error as any)?.stack ?? error)
        if (typeof console !== "undefined" && typeof console.error === "function") {
          console.error("[model-balance] pill render failed:", error)
        }
      } catch {
        /* diagnostics must never throw */
      }
    }

    render(): any {
      if (this.state.failed) {
        // The failure reason is shown inline on purpose: the desktop shell does
        // not reliably show native tooltips, and a bare "unavailable" pill gives
        // the reporter nothing to pass on.
        const detail = this.state.detail.slice(0, 90)
        return h(
          "button",
          {
            type: "button",
            className: CLS.root,
            "data-tone": "error",
            title: `余额组件出错：${detail}（点击重试）`,
            "aria-label": `余额组件出错：${detail}（点击重试）`,
            onClick: () => this.setState({ failed: false, detail: "" }),
          },
          h("span", {}, "余额不可用"),
          h(
            "span",
            { style: { fontSize: 11, opacity: 0.75, marginLeft: 6 } },
            detail,
          ),
        )
      }
      return this.props.children
    }
  }
}

const PillBoundary = createPillBoundary()

/** Slot entry component: the pill behind a local render guard. */
function BalancePillGuarded(props: any) {
  return h(PillBoundary, null, h(BalancePill, props))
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
        BalancePillGuarded,
      ),
    )
  })
}

export { BalancePill }
