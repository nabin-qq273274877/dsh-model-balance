/**
 * workbuddy2api gateway detection and credit parsing.
 *
 * The gateway is an OpenAI-compatible proxy in front of a pool of upstream
 * WorkBuddy accounts.  It has no OpenAI-style billing path: the only balance
 * bearing endpoint is its own `GET /status`, which lists every pooled account
 * with the credits that account has left, plus a `daily_budget` ledger that
 * already tracks the current day's spend.
 *
 * Detection is fingerprint based, never name based.  A DSH provider ID is
 * user chosen (`workbuddy`, `workbuddy-mac-mini`, …) and a deployment may sit
 * behind any hostname (a bare `host:port`, a reverse-proxied public path), so
 * the only reliable signal is the shape of the `/status` document itself.
 *
 * Neither endpoint is reachable from the OpenAI-style base URL DSH stores for
 * a provider: that base URL ends in `/v1`, while the operational endpoints sit
 * at the gateway root.  `gatewayRootOf` reconciles the two.
 */

import type { CreditsAccount, CreditsResult } from "../types.js"

/** Trailing OpenAI-style API version segment (`/v1`, `/v2`, …). */
const VERSION_SEGMENT = /\/v\d+$/i

/**
 * Strip the OpenAI-style base URL back to the gateway root.
 *
 * e.g. `https://gw.example.com/proxy-workbuddy/v1` → `https://gw.example.com/proxy-workbuddy`
 *      `http://127.0.0.1:7863/v1`                 → `http://127.0.0.1:7863`
 *
 * Returns `undefined` for anything that is not an absolute http(s) URL, so a
 * provider with no configured base URL never triggers a probe.
 */
export function gatewayRootOf(baseURL: string | undefined): string | undefined {
  if (baseURL === undefined) return undefined
  let base = baseURL.trim().replace(/\/+$/, "")
  if (base === "" || !/^https?:\/\//i.test(base)) return undefined
  base = base.replace(VERSION_SEGMENT, "").replace(/\/+$/, "")
  if (base === "") return undefined
  return base
}

/** `GET /status` URL for a provider base URL, or `undefined` when unusable. */
export function statusUrlOf(baseURL: string | undefined): string | undefined {
  const root = gatewayRootOf(baseURL)
  return root === undefined ? undefined : `${root}/status`
}

/**
 * `GET /healthz` URL.  This endpoint is unauthenticated, so it separates
 * "not this gateway" from "this gateway, but the API key is wrong" without
 * needing valid credentials.
 */
export function healthUrlOf(baseURL: string | undefined): string | undefined {
  const root = gatewayRootOf(baseURL)
  return root === undefined ? undefined : `${root}/healthz`
}

/**
 * Fingerprint of a workbuddy2api `/status` document.
 *
 * Requires the fields that are unique to this project in combination: the
 * pooled `accounts[]` array (each entry carrying a UUID-ish `uid` and a
 * numeric `credits`), the `daily_budget` ledger, and the pool counters.  A
 * generic OpenAI-compatible gateway answers 404 here, and an unrelated service
 * would have to reproduce this exact document to be mistaken for it.
 */
export function isWorkbuddyStatus(body: unknown): boolean {
  if (body === null || typeof body !== "object") return false
  const root = body as Record<string, unknown>

  if (!Array.isArray(root.accounts)) return false
  for (const raw of root.accounts as unknown[]) {
    if (raw === null || typeof raw !== "object") return false
    const account = raw as Record<string, unknown>
    if (typeof account.uid !== "string" || typeof account.credits !== "number") {
      return false
    }
  }

  const budget = root.daily_budget
  if (budget === null || typeof budget !== "object") return false
  if (typeof (budget as Record<string, unknown>).used !== "number") return false

  return typeof root.total === "number" && typeof root.healthy === "number"
}

/** Fingerprint of a workbuddy2api `/healthz` document. */
export function isWorkbuddyHealth(body: unknown): boolean {
  if (body === null || typeof body !== "object") return false
  return (body as Record<string, unknown>).service === "workbuddy2api"
}

/**
 * Sum the pool's remaining credits, read the current day's spend, and keep the
 * per-account detail the hover card lists.
 *
 * Throws when the document fails the fingerprint check: the caller uses that
 * to fall through to the ordinary "no balance API" answer instead of showing a
 * fabricated number.
 */
export function parseWorkbuddyStatus(body: unknown): CreditsResult {
  if (!isWorkbuddyStatus(body)) {
    throw new Error("unexpected workbuddy2api /status response")
  }
  const root = body as {
    accounts: Array<{ uid: string; nickname?: unknown; realm?: unknown; credits: number }>
    daily_budget: { used: number }
  }

  let balance = 0
  const accounts: CreditsAccount[] = []
  for (const account of root.accounts) {
    balance += account.credits
    const nickname = typeof account.nickname === "string" ? account.nickname.trim() : ""
    accounts.push({
      // Unnamed pooled accounts fall back to a short uid so the row stays identifiable.
      name: nickname === "" ? account.uid.slice(0, 8) : nickname,
      ...(typeof account.realm === "string" && account.realm !== "" ? { realm: account.realm } : {}),
      credits: Math.max(0, Math.round(account.credits)),
    })
  }
  // Largest balance first: the hover card is read top-down for "who has credits".
  accounts.sort((a, b) => b.credits - a.credits)

  return {
    queryable: true,
    kind: "credits",
    unit: "分",
    balance: Math.max(0, Math.round(balance)),
    todayUsed: Math.max(0, Math.round(root.daily_budget.used)),
    accounts,
  }
}
