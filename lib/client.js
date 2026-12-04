window.__ModuleLoader__.load({
	id: "dsh-model-balance",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		"use strict";
		var __create = Object.create;
		var __defProp = Object.defineProperty;
		var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
		var __getOwnPropNames = Object.getOwnPropertyNames;
		var __getProtoOf = Object.getPrototypeOf;
		var __hasOwnProp = Object.prototype.hasOwnProperty;
		var __export = (target, all) => {
		  for (var name in all)
		    __defProp(target, name, { get: all[name], enumerable: true });
		};
		var __copyProps = (to, from, except, desc) => {
		  if (from && typeof from === "object" || typeof from === "function") {
		    for (let key of __getOwnPropNames(from))
		      if (!__hasOwnProp.call(to, key) && key !== except)
		        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
		  }
		  return to;
		};
		var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
		  // If the importer is in node compatibility mode or this is not an ESM
		  // file that has been converted to a CommonJS file using a Babel-
		  // compatible transform (i.e. "__esModule" has not been set), then set
		  // "default" to the CommonJS "module.exports" for node compatibility.
		  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
		  mod
		));
		var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

		// src/client/index.ts
		var index_exports = {};
		__export(index_exports, {
		  BalancePill: () => BalancePill,
		  apply: () => apply,
		  inject: () => inject
		});
		module.exports = __toCommonJS(index_exports);
		var React = __toESM(require("react"), 1);
		var import_jsx_runtime = require("react/jsx-runtime");
		function h(type, props, ...children) {
		  return (0, import_jsx_runtime.jsx)(type, { ...props, children });
		}
		function CoinIcon() {
		  return h(
		    "svg",
		    { viewBox: "0 0 14 14", width: 12, height: 12, "aria-hidden": true },
		    h("circle", { cx: 7, cy: 7, r: 6.1, fill: "none", stroke: "currentColor", strokeWidth: 1.2 }),
		    h("path", {
		      d: "M4.7 4.1 7 6.9l2.3-2.8M7 6.9v3.4M5.3 8h3.4M5.3 9.7h3.4",
		      fill: "none",
		      stroke: "currentColor",
		      strokeWidth: 1.1,
		      strokeLinecap: "round",
		      strokeLinejoin: "round"
		    })
		  );
		}
		function GaugeIcon() {
		  return h(
		    "svg",
		    { viewBox: "0 0 14 14", width: 12, height: 12, "aria-hidden": true },
		    h("path", {
		      d: "M2.2 10.2a4.8 4.8 0 1 1 9.6 0",
		      fill: "none",
		      stroke: "currentColor",
		      strokeWidth: 1.2,
		      strokeLinecap: "round"
		    }),
		    h("path", {
		      d: "M7 10.2 9.4 7.2",
		      fill: "none",
		      stroke: "currentColor",
		      strokeWidth: 1.2,
		      strokeLinecap: "round"
		    })
		  );
		}
		function WarnIcon() {
		  return h(
		    "svg",
		    { viewBox: "0 0 14 14", width: 12, height: 12, "aria-hidden": true },
		    h("path", {
		      d: "M7 2 12.6 11.6H1.4L7 2Z",
		      fill: "none",
		      stroke: "currentColor",
		      strokeWidth: 1.2,
		      strokeLinejoin: "round"
		    }),
		    h("path", { d: "M7 5.8v2.6", stroke: "currentColor", strokeWidth: 1.2, strokeLinecap: "round" }),
		    h("circle", { cx: 7, cy: 10, r: 0.7, fill: "currentColor" })
		  );
		}
		function ExternalIcon() {
		  return h(
		    "svg",
		    { viewBox: "0 0 14 14", width: 12, height: 12, "aria-hidden": true },
		    h("path", {
		      d: "M8.5 2.5h3v3M11.5 2.5 6.5 7.5M7 3.5H4a.5.5 0 0 0-.5.5v6a.5.5 0 0 0 .5.5h6a.5.5 0 0 0 .5-.5V7",
		      fill: "none",
		      stroke: "currentColor",
		      strokeWidth: 1.2,
		      strokeLinecap: "round",
		      strokeLinejoin: "round"
		    })
		  );
		}
		function symbolOf(currency) {
		  if (currency === "CNY") return "\xA5";
		  if (currency === "USD") return "$";
		  return `${currency} `;
		}
		function formatReset(resetTime) {
		  const date = new Date(resetTime);
		  if (Number.isNaN(date.getTime())) return resetTime;
		  return date.toLocaleString(void 0, {
		    month: "numeric",
		    day: "numeric",
		    hour: "2-digit",
		    minute: "2-digit"
		  });
		}
		function quotaWindowLabel(t, window2) {
		  if (window2 === "weekly") return t("quota.window.weekly");
		  if (window2 === "hourly") return t("quota.window.hourly");
		  return window2;
		}
		function quotaPercent(remaining, limit) {
		  return limit > 0 ? Math.round(remaining / limit * 100) : 0;
		}
		function formatCredits(value) {
		  return Math.round(value).toLocaleString("en-US");
		}
		var CREDITS_WARN_BELOW = 3e3;
		function creditsTone(balance) {
		  if (balance <= 0) return "error";
		  if (balance < CREDITS_WARN_BELOW) return "warn";
		  return void 0;
		}
		var PILL_WRAP_STYLE = { position: "relative", display: "flex", flex: "none" };
		var HOVER_CARD_STYLE = {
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
		  pointerEvents: "none"
		};
		var HOVER_CARD_HEAD_STYLE = {
		  paddingBottom: 6,
		  marginBottom: 6,
		  borderBottom: "1px solid var(--dsw-alias-border-l1, rgba(0, 0, 0, .12))",
		  color: "var(--dsw-alias-label-secondary)"
		};
		var HOVER_CARD_ROW_STYLE = {
		  display: "flex",
		  gap: 12,
		  alignItems: "center",
		  justifyContent: "space-between"
		};
		var HOVER_CARD_NAME_STYLE = {
		  display: "flex",
		  alignItems: "center",
		  overflow: "hidden",
		  textOverflow: "ellipsis",
		  maxWidth: 210
		};
		var HOVER_CARD_VALUE_STYLE = {
		  fontVariantNumeric: "tabular-nums",
		  color: "var(--dsw-alias-label-secondary)"
		};
		var REALM_ICON_STYLE = {
		  marginRight: 4,
		  fontSize: 11,
		  lineHeight: "1"
		};
		var REALM_ICONS = { cn: "\u{1F1E8}\u{1F1F3}", global: "\u{1F30F}" };
		function realmIcon(realm) {
		  return REALM_ICONS[realm] ?? "\u{1F310}";
		}
		var CSS = `.dshMb_root{height:28px;cursor:pointer;color:var(--dsw-alias-label-secondary);user-select:none;white-space:nowrap;align-items:center;gap:4px;padding:0 8px;font-size:13px;font-weight:500;line-height:20px;font-variant-numeric:tabular-nums;display:flex;flex:none;border:none;background:0 0;border-radius:24px}.dshMb_root:hover{background:var(--dsw-alias-interactive-bg-hover)}.dshMb_icon{display:flex;flex:none}.dshMb_root[data-tone=dim]{color:var(--dsw-alias-label-dimmed)}.dshMb_root[data-tone=warn]{color:var(--dsw-alias-state-warn-label)}.dshMb_root[data-tone=error]{color:var(--dsw-alias-state-error-primary)}.dshMb_root[data-tone=dim] .dshMb_icon{color:var(--dsw-alias-label-dimmed)}.dshMb_root:not([data-tone]) .dshMb_icon{color:var(--dsw-alias-label-caption)}`;
		var TAG_ID = "dsh-model-balance/BalancePill.module.css";
		if (typeof document !== "undefined") {
		  const selector = `style[data-plugin-css=${JSON.stringify(TAG_ID)}]`;
		  const existing = document.querySelector(selector);
		  if (existing === null) {
		    const tag = document.createElement("style");
		    tag.dataset.plugin = "dsh-model-balance";
		    tag.dataset.pluginCss = TAG_ID;
		    tag.textContent = CSS;
		    document.head.appendChild(tag);
		  } else if (existing.textContent !== CSS) {
		    existing.textContent = CSS;
		  }
		}
		var CLS = {
		  root: "dshMb_root",
		  icon: "dshMb_icon"
		};
		var QUERY_PATH = "/model-balance/query";
		var POLL_MS = 6e4;
		var TURN_END_REFRESH_DELAYS = [1200, 5e3, 2e4];
		function selectRunning(snapshot) {
		  return snapshot?.running === true;
		}
		function selectStatusRunning(statusMap, sessionId) {
		  if (sessionId === void 0) return false;
		  const status = typeof statusMap?.get === "function" ? statusMap.get(sessionId) : void 0;
		  return status?.running === true;
		}
		var lastTurnActivity = /* @__PURE__ */ new Map();
		function takeTurnEnded(key, active) {
		  const wasActive = lastTurnActivity.get(key) === true;
		  lastTurnActivity.set(key, active);
		  return wasActive && !active;
		}
		function PillBody(props) {
		  const { directory, t, load } = props;
		  const { useSyncExternalStore, useState, useRef, useEffect: useEffect2, useCallback } = React;
		  const subscribe = useCallback(
		    (fn) => directory?.subscribe(fn) ?? (() => {
		    }),
		    [directory]
		  );
		  const getSnapshot = useCallback(() => directory?.getSnapshot(), [directory]);
		  const state = useSyncExternalStore(subscribe, getSnapshot);
		  const running = props.running === true;
		  const sessionId = typeof props.sessionId === "string" ? props.sessionId : void 0;
		  const current = state?.current ?? null;
		  const provider = current?.provider ?? null;
		  const reloadTriesRef = useRef(0);
		  useEffect2(() => {
		    load?.();
		  }, [load]);
		  useEffect2(() => {
		    if (provider !== null) {
		      reloadTriesRef.current = 0;
		      return;
		    }
		    if (reloadTriesRef.current >= 20) return;
		    const timer = window.setTimeout(() => {
		      reloadTriesRef.current += 1;
		      load?.();
		    }, 700);
		    return () => window.clearTimeout(timer);
		  }, [provider, load]);
		  const groupName = provider === null ? "" : state?.groups?.find?.((g) => g.id === provider)?.name ?? provider;
		  const [query, setQuery] = useState({ status: "idle" });
		  const [tipOpen, setTipOpen] = useState(false);
		  const seqRef = useRef(0);
		  const runQuery = useCallback(
		    (prov, bypass) => {
		      const seq = ++seqRef.current;
		      setQuery(
		        (prev) => prev.status === "idle" || prev.provider !== prov ? { status: "loading", provider: prov } : prev
		      );
		      fetch(
		        `${QUERY_PATH}?provider=${encodeURIComponent(prov)}${bypass ? "&refresh=1" : ""}`,
		        { headers: { accept: "application/json" } }
		      ).then(
		        (r) => r.json().catch(() => ({
		          ok: false,
		          error: { code: "bad-response", message: `HTTP ${r.status}` }
		        }))
		      ).then((body) => {
		        if (seq !== seqRef.current) return;
		        if (body !== null && typeof body === "object" && body.ok === true) {
		          setQuery({ status: "ready", provider: prov, value: body.value });
		        } else {
		          setQuery({
		            status: "error",
		            provider: prov,
		            message: body?.error?.message ?? String(body)
		          });
		        }
		      }).catch((err) => {
		        if (seq !== seqRef.current) return;
		        setQuery({
		          status: "error",
		          provider: prov,
		          message: err instanceof Error ? err.message : String(err)
		        });
		      });
		    },
		    []
		  );
		  useEffect2(() => {
		    if (provider === null) {
		      seqRef.current += 1;
		      setQuery({ status: "idle" });
		      return;
		    }
		    runQuery(provider, true);
		  }, [provider, runQuery]);
		  const providerRef = useRef(provider);
		  useEffect2(() => {
		    providerRef.current = provider;
		  }, [provider]);
		  const turnEndTimersRef = useRef([]);
		  const sessionKey = sessionId ?? "default";
		  useEffect2(() => {
		    if (!takeTurnEnded(sessionKey, running)) return;
		    for (const timer of turnEndTimersRef.current) window.clearTimeout(timer);
		    turnEndTimersRef.current = TURN_END_REFRESH_DELAYS.map(
		      (delay) => window.setTimeout(() => {
		        const prov = providerRef.current;
		        if (prov !== null) runQuery(prov, true);
		      }, delay)
		    );
		  }, [running, runQuery, sessionKey]);
		  useEffect2(
		    () => () => {
		      for (const timer of turnEndTimersRef.current) window.clearTimeout(timer);
		      turnEndTimersRef.current = [];
		    },
		    []
		  );
		  const queryRef = useRef(query);
		  useEffect2(() => {
		    queryRef.current = query;
		  }, [query]);
		  useEffect2(() => {
		    if (provider === null) return;
		    const tick = () => {
		      if (typeof document !== "undefined" && document.hidden) return;
		      if (queryRef.current.value !== void 0 && queryRef.current.value.queryable === false) return;
		      runQuery(provider, true);
		    };
		    const timer = window.setInterval(tick, POLL_MS);
		    return () => window.clearInterval(timer);
		  }, [provider, runQuery]);
		  useEffect2(() => {
		    if (provider === null || typeof document === "undefined") return;
		    const refreshIfVisible = () => {
		      if (document.visibilityState !== "visible") return;
		      const prov = providerRef.current;
		      if (prov !== null) runQuery(prov, false);
		    };
		    document.addEventListener("visibilitychange", refreshIfVisible);
		    window.addEventListener("focus", refreshIfVisible);
		    return () => {
		      document.removeEventListener("visibilitychange", refreshIfVisible);
		      window.removeEventListener("focus", refreshIfVisible);
		    };
		  }, [provider, runQuery]);
		  if (provider === null) {
		    return h(
		      "div",
		      {
		        className: CLS.root,
		        "data-tone": "dim",
		        title: t("tooltip.waiting", {}),
		        "aria-label": t("aria.waiting", {})
		      },
		      h("span", { className: CLS.icon }, h(CoinIcon, {})),
		      h("span", {}, t("pill.waiting"))
		    );
		  }
		  if (query.status === "idle" || query.status === "loading") {
		    return h(
		      "div",
		      {
		        className: CLS.root,
		        "data-tone": "dim",
		        title: t("tooltip.loading", { provider: groupName })
		      },
		      h("span", { className: CLS.icon }, h(CoinIcon, {})),
		      h("span", {}, t("pill.querying"))
		    );
		  }
		  if (query.status === "error") {
		    return h(
		      "button",
		      {
		        type: "button",
		        className: CLS.root,
		        "data-tone": "error",
		        title: t("tooltip.error", { message: query.message }),
		        "aria-label": t("aria.error", { provider: groupName, message: query.message }),
		        onClick: () => runQuery(provider, true)
		      },
		      h("span", { className: CLS.icon }, h(WarnIcon, {})),
		      h("span", {}, t("pill.error"))
		    );
		  }
		  const value = query.value;
		  if (value === null || value === void 0 || typeof value !== "object") {
		    return h(
		      "button",
		      {
		        type: "button",
		        className: CLS.root,
		        "data-tone": "error",
		        title: t("tooltip.error", { message: "empty answer" }),
		        "aria-label": t("aria.error", { message: "empty answer" }),
		        onClick: () => runQuery(provider, true)
		      },
		      h("span", { className: CLS.icon }, h(WarnIcon, {})),
		      h("span", {}, t("pill.error"))
		    );
		  }
		  if (value.queryable === false) {
		    if (value.reason === "login-required" && value.loginUrl !== void 0) {
		      const url = value.loginUrl;
		      return h(
		        "button",
		        {
		          type: "button",
		          className: CLS.root,
		          "data-tone": "dim",
		          title: t("tooltip.login", { provider: groupName, url }),
		          "aria-label": t("aria.login", { provider: groupName }),
		          onClick: () => {
		            window.open(url, "_blank", "noopener,noreferrer");
		          }
		        },
		        h("span", { className: CLS.icon }, h(ExternalIcon, {})),
		        h("span", {}, t("pill.login"))
		      );
		    }
		    return h(
		      "button",
		      {
		        type: "button",
		        className: CLS.root,
		        "data-tone": "error",
		        title: t("tooltip.unqueryable", { provider: groupName }),
		        "aria-label": t("aria.unqueryable", { provider: groupName }),
		        onClick: () => runQuery(provider, true)
		      },
		      h("span", { className: CLS.icon }, h(WarnIcon, {})),
		      h("span", {}, t("pill.unqueryable"))
		    );
		  }
		  if (value.kind === "quota") {
		    const dims = value.dims !== void 0 && value.dims.length > 1 ? value.dims : void 0;
		    const toneOf = (remaining, limit) => remaining <= 0 ? "error" : limit > 0 && remaining <= limit * 0.1 ? "warn" : void 0;
		    const tone2 = dims !== void 0 ? dims.reduce(
		      (acc, d) => acc === "error" ? acc : toneOf(d.remaining, d.limit) ?? acc,
		      void 0
		    ) : toneOf(value.remaining, value.limit);
		    const quotaText = dims !== void 0 ? dims.map(
		      (d) => `${quotaWindowLabel(t, d.window)} ${quotaPercent(d.remaining, d.limit)}%`
		    ).join(" \xB7 ") : t("quota.value", { remaining: value.remaining, limit: value.limit });
		    const title = dims !== void 0 ? t("tooltip.quota.dims", {
		      provider: groupName,
		      dims: dims.map(
		        (d) => `${quotaWindowLabel(t, d.window)} ${quotaPercent(d.remaining, d.limit)}% (${d.remaining}/${d.limit})` + (d.resetTime !== void 0 ? ` \xB7 ${t("tooltip.quota.resets")} ${formatReset(d.resetTime)}` : "")
		      ).join("\n")
		    }) : t("tooltip.quota", {
		      provider: groupName,
		      remaining: value.remaining,
		      limit: value.limit,
		      reset: value.resetTime !== void 0 ? formatReset(value.resetTime) : "?"
		    });
		    const ariaLabel = dims !== void 0 ? t("aria.quota.dims", { provider: groupName, dims: quotaText }) : t("aria.quota", {
		      provider: groupName,
		      remaining: value.remaining,
		      limit: value.limit
		    });
		    return h(
		      "button",
		      {
		        type: "button",
		        className: CLS.root,
		        ...tone2 !== void 0 ? { "data-tone": tone2 } : {},
		        title,
		        "aria-label": ariaLabel,
		        onClick: () => runQuery(provider, true)
		      },
		      h("span", { className: CLS.icon }, h(GaugeIcon, {})),
		      h("span", {}, quotaText)
		    );
		  }
		  if (value.kind === "credits") {
		    const unit = value.unit === "" ? "\u5206" : value.unit;
		    const balance = formatCredits(value.balance);
		    const todayText = value.todayUsed === void 0 ? "\u2014" : formatCredits(value.todayUsed);
		    const tone2 = creditsTone(value.balance);
		    const accounts = Array.isArray(value.accounts) ? value.accounts : [];
		    return h(
		      "div",
		      {
		        style: PILL_WRAP_STYLE,
		        onMouseEnter: () => setTipOpen(true),
		        onMouseLeave: () => setTipOpen(false)
		      },
		      h(
		        "button",
		        {
		          type: "button",
		          className: CLS.root,
		          ...tone2 !== void 0 ? { "data-tone": tone2 } : {},
		          "aria-label": t("aria.credits", {
		            provider: groupName,
		            today: todayText,
		            balance,
		            unit
		          }),
		          onClick: () => runQuery(provider, true)
		        },
		        h("span", { className: CLS.icon }, h(CoinIcon, {})),
		        h("span", {}, t("credits.value", { balance, unit }))
		      ),
		      // A self-drawn card rather than a `title`: the desktop shell does not
		      // reliably show native tooltips, and the per-account rows need layout.
		      tipOpen ? h(
		        "div",
		        { style: HOVER_CARD_STYLE, role: "tooltip" },
		        h(
		          "div",
		          { style: HOVER_CARD_HEAD_STYLE },
		          t("tip.credits.head", { today: todayText, balance, unit })
		        ),
		        accounts.map(
		          (account) => h(
		            "div",
		            { style: HOVER_CARD_ROW_STYLE, key: `${account.realm ?? ""}:${account.name}` },
		            h(
		              "span",
		              { style: HOVER_CARD_NAME_STYLE },
		              account.realm === void 0 ? null : h(
		                "span",
		                {
		                  style: REALM_ICON_STYLE,
		                  title: String(account.realm),
		                  "aria-label": String(account.realm)
		                },
		                realmIcon(String(account.realm))
		              ),
		              account.name
		            ),
		            h(
		              "span",
		              { style: HOVER_CARD_VALUE_STYLE },
		              t("tip.credits.account", {
		                credits: formatCredits(account.credits),
		                unit
		              })
		            )
		          )
		        )
		      ) : null
		    );
		  }
		  const symbol = symbolOf(value.currency);
		  const amount = typeof value.balance === "number" ? value.balance : Number(value.balance);
		  const amountOk = Number.isFinite(amount);
		  const balanceText = `${symbol} ${amountOk ? amount.toFixed(2) : "\u2014"}`;
		  const tone = !amountOk ? "error" : amount <= 5e-3 ? "error" : amount < 20 ? "warn" : void 0;
		  return h(
		    "button",
		    {
		      type: "button",
		      className: CLS.root,
		      ...tone !== void 0 ? { "data-tone": tone } : {},
		      title: t("tooltip.currency", {
		        provider: groupName,
		        balance: amountOk ? amount.toFixed(2) : "\u2014"
		      }),
		      "aria-label": t("aria.currency", {
		        provider: groupName,
		        balance: amountOk ? amount.toFixed(2) : "\u2014"
		      }),
		      onClick: () => runQuery(provider, true)
		    },
		    h("span", { className: CLS.icon }, h(CoinIcon, {})),
		    h("span", {}, balanceText)
		  );
		}
		var zh = {
		  "pill.querying": "\u67E5\u8BE2\u4E2D\u2026",
		  "pill.waiting": "\u4F59\u989D\u2026",
		  "pill.error": "\u67E5\u8BE2\u5931\u8D25",
		  "pill.unqueryable": "\u6682\u4E0D\u652F\u6301",
		  "pill.login": "\u70B9\u51FB\u767B\u5F55\u67E5\u770B",
		  "quota.value": "{remaining}/{limit} \u6B21",
		  "quota.window.weekly": "7d",
		  "quota.window.hourly": "5h",
		  "credits.value": "{balance} {unit}",
		  "tip.credits.head": "\u672C\u65E5\u6D88\u8017 {today} {unit} \xB7 \u5F53\u524D\u4F59\u989D {balance} {unit}",
		  "tip.credits.account": "{credits} {unit}",
		  "aria.credits": "{provider} \u5F53\u524D\u4F59\u989D {balance} {unit}\uFF0C\u672C\u65E5\u6D88\u8017 {today} {unit}",
		  "tooltip.waiting": "\u6B63\u5728\u8BFB\u53D6\u5F53\u524D\u6A21\u578B\u7684\u4F9B\u5E94\u5546\u2026",
		  "aria.waiting": "\u6B63\u5728\u8BFB\u53D6\u5F53\u524D\u6A21\u578B\u7684\u4F9B\u5E94\u5546",
		  "tooltip.loading": "\u6B63\u5728\u67E5\u8BE2 {provider} \u4F59\u989D\u2026",
		  "tooltip.currency": "{provider} \u8D26\u6237\u4F59\u989D \xA5{balance}\uFF08\u70B9\u51FB\u5237\u65B0\uFF09",
		  "tooltip.quota": "{provider} \u914D\u989D\u5269\u4F59 {remaining}/{limit} \u6B21 \xB7 \u91CD\u7F6E\uFF1A{reset}\uFF08\u70B9\u51FB\u5237\u65B0\uFF09",
		  "tooltip.quota.dims": "{provider} \u914D\u989D\uFF1A{dims}\uFF08\u70B9\u51FB\u5237\u65B0\uFF09",
		  "tooltip.quota.resets": "\u91CD\u7F6E",
		  "tooltip.unqueryable": "{provider} \u6682\u4E0D\u652F\u6301\u4F59\u989D\u67E5\u8BE2\uFF08\u70B9\u51FB\u91CD\u8BD5\uFF09",
		  "tooltip.login": "{provider} \u4F59\u989D\u9700\u5728\u63A7\u5236\u53F0\u67E5\u770B\uFF08\u70B9\u51FB\u6253\u5F00 {url}\uFF09",
		  "tooltip.error": "\u4F59\u989D\u67E5\u8BE2\u5931\u8D25\uFF1A{message}\uFF08\u70B9\u51FB\u91CD\u8BD5\uFF09",
		  "aria.currency": "{provider} \u8D26\u6237\u4F59\u989D {balance} \u5143",
		  "aria.quota": "{provider} \u914D\u989D\u5269\u4F59 {remaining} \u6B21\uFF0C\u5171 {limit} \u6B21",
		  "aria.quota.dims": "{provider} \u914D\u989D\uFF1A{dims}",
		  "aria.unqueryable": "{provider} \u6682\u4E0D\u652F\u6301\u4F59\u989D\u67E5\u8BE2",
		  "aria.login": "{provider} \u4F59\u989D\u9700\u767B\u5F55\u67E5\u770B",
		  "aria.error": "{provider} \u4F59\u989D\u67E5\u8BE2\u5931\u8D25\uFF1A{message}"
		};
		var en = {
		  "pill.querying": "Checking\u2026",
		  "pill.waiting": "Balance\u2026",
		  "pill.error": "Query failed",
		  "pill.unqueryable": "Not supported",
		  "pill.login": "Log in to view",
		  "quota.value": "{remaining}/{limit} req",
		  "quota.window.weekly": "7d",
		  "quota.window.hourly": "5h",
		  "credits.value": "{balance} {unit}",
		  "tip.credits.head": "{today} {unit} spent today \xB7 {balance} {unit} left",
		  "tip.credits.account": "{credits} {unit}",
		  "aria.credits": "{provider} credits: {balance} {unit} left, {today} {unit} spent today",
		  "tooltip.waiting": "Reading the current model's provider\u2026",
		  "aria.waiting": "Reading the current model's provider",
		  "tooltip.loading": "Querying {provider} balance\u2026",
		  "tooltip.currency": "{provider} account balance \xA5{balance} (click to refresh)",
		  "tooltip.quota": "{provider} quota {remaining}/{limit} requests left \xB7 resets {reset} (click to refresh)",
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
		  "aria.error": "{provider} balance query failed: {message}"
		};
		function TurnSignalProbe(props) {
		  const active = props.hook(props.selector) === true;
		  const onChange = props.onChange;
		  React.useEffect(() => {
		    onChange(active);
		  }, [active, onChange]);
		  return null;
		}
		function BalancePill(props) {
		  const { useState, useRef, useEffect: useEffect2, useCallback } = React;
		  const [sessionRunning, setSessionRunning] = useState(false);
		  const [statusRunning, setStatusRunning] = useState(false);
		  const sessionId = typeof props.sessionId === "string" ? props.sessionId : void 0;
		  const sessionIdRef = useRef(sessionId);
		  sessionIdRef.current = sessionId;
		  const statusSelector = useCallback(
		    (statusMap) => selectStatusRunning(statusMap, sessionIdRef.current),
		    []
		  );
		  const sessionHook = typeof props.useSession === "function" ? props.useSession : void 0;
		  const statusHook = typeof props.useSessionStatus === "function" ? props.useSessionStatus : void 0;
		  useEffect2(() => {
		    try {
		      ;
		      globalThis.__mbTurnDiagnostics = {
		        sessionHook: typeof props.useSession,
		        statusHook: typeof props.useSessionStatus,
		        sessionId
		      };
		    } catch {
		    }
		  }, [props.useSession, props.useSessionStatus, sessionId]);
		  const running = sessionRunning || statusRunning || props.session?.running === true;
		  return h(
		    React.Fragment,
		    null,
		    sessionHook === void 0 ? null : h(TurnSignalProbe, {
		      hook: sessionHook,
		      selector: selectRunning,
		      onChange: setSessionRunning
		    }),
		    statusHook === void 0 ? null : h(TurnSignalProbe, {
		      hook: statusHook,
		      selector: statusSelector,
		      onChange: setStatusRunning
		    }),
		    h(PillBody, { ...props, running })
		  );
		}
		function createPillBoundary() {
		  return class PillBoundary extends React.Component {
		    state = { failed: false, detail: "" };
		    static getDerivedStateFromError(error) {
		      const detail = error instanceof Error ? `${error.name}: ${error.message}` : String(error ?? "unknown error");
		      return { failed: true, detail };
		    }
		    componentDidCatch(error) {
		      try {
		        ;
		        globalThis.__mbLastError = String(error?.stack ?? error);
		        if (typeof console !== "undefined" && typeof console.error === "function") {
		          console.error("[model-balance] pill render failed:", error);
		        }
		      } catch {
		      }
		    }
		    render() {
		      if (this.state.failed) {
		        const detail = this.state.detail.slice(0, 90);
		        return h(
		          "button",
		          {
		            type: "button",
		            className: CLS.root,
		            "data-tone": "error",
		            title: `\u4F59\u989D\u7EC4\u4EF6\u51FA\u9519\uFF1A${detail}\uFF08\u70B9\u51FB\u91CD\u8BD5\uFF09`,
		            "aria-label": `\u4F59\u989D\u7EC4\u4EF6\u51FA\u9519\uFF1A${detail}\uFF08\u70B9\u51FB\u91CD\u8BD5\uFF09`,
		            onClick: () => this.setState({ failed: false, detail: "" })
		          },
		          h("span", {}, "\u4F59\u989D\u4E0D\u53EF\u7528"),
		          h(
		            "span",
		            { style: { fontSize: 11, opacity: 0.75, marginLeft: 6 } },
		            detail
		          )
		        );
		      }
		      return this.props.children;
		    }
		  };
		}
		var PillBoundary = createPillBoundary();
		function BalancePillGuarded(props) {
		  return h(PillBoundary, null, h(BalancePill, props));
		}
		var NS = "model-balance";
		var inject = [
		  "slots",
		  "locale",
		  "modelDirectories",
		  "sessions",
		  "remote",
		  "remote.session"
		];
		function apply(ctx) {
		  ctx.effect(
		    () => ctx.locale.register(NS, { zh, en }),
		    "model-balance: dictionaries"
		  );
		  ctx.inject(["slots", "modelDirectories"], (scope) => {
		    const models = scope.modelDirectories;
		    scope.slots.inject(
		      "conversation.input.right",
		      () => scope.slots.register(
		        {
		          name: "conversation.input.right",
		          id: "model-balance",
		          order: 100,
		          locale: NS,
		          inject: (sessionId) => {
		            const directory = models.directoryFor(sessionId);
		            return {
		              directory: directory.store,
		              load: () => {
		                directory.load().catch(() => {
		                });
		              }
		            };
		          }
		        },
		        BalancePillGuarded
		      )
		    );
		  });
		}

		return module.exports;
	}
});
