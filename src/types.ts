/**
 * Shared types for dsh-model-balance host and client.
 */

/** A balance query that returned a monetary amount. */
export interface CurrencyResult {
  readonly queryable: true
  readonly kind: "currency"
  /** ISO 4217 currency code (CNY, USD, …). */
  readonly currency: string
  readonly balance: number
  /** Whether the provider considers the balance usable for new requests. */
  readonly available?: boolean
  readonly granted?: number
  readonly toppedUp?: number
  readonly cash?: number
  readonly voucher?: number
}

/** A single quota window (e.g. Kimi's 5-hour rate limit or 7-day weekly). */
export interface QuotaDim {
  /** Semantic window key, localized by the client: "hourly" | "weekly". */
  readonly window: string
  readonly limit: number
  readonly used: number
  readonly remaining: number
  /** ISO 8601 timestamp at which this window resets. */
  readonly resetTime?: string
}

/** A balance query that returned a request-count quota. */
export interface QuotaResult {
  readonly queryable: true
  readonly kind: "quota"
  readonly unit: "requests"
  readonly limit: number
  readonly used: number
  readonly remaining: number
  /** ISO 8601 timestamp at which the quota resets. */
  readonly resetTime?: string
  /** Multiple windows (e.g. Kimi 5-hour rate + 7-day weekly). */
  readonly dims?: readonly QuotaDim[]
}

/**
 * One pooled account inside a credits answer.
 *
 * The pill's hover card lists these, so an operator can see which account
 * holds the balance without opening the gateway console.
 */
export interface CreditsAccount {
  /** Gateway nickname, falling back to a short uid when the pool names it nothing. */
  readonly name: string
  /** Realm the account belongs to (`cn` / `global`), when the gateway reports one. */
  readonly realm?: string
  readonly credits: number
}

/**
 * A balance query that returned pooled account credits rather than money.
 *
 * Used by OpenAI-compatible gateways that front a pool of upstream accounts and
 * report the credits each account has left (e.g. a workbuddy2api deployment).
 * The pill renders the amount with `unit` ("分" for workbuddy2api) and the
 * hover card also shows the credits consumed during the current gateway day.
 */
export interface CreditsResult {
  readonly queryable: true
  readonly kind: "credits"
  /** Unit suffix rendered after the number, e.g. "分". */
  readonly unit: string
  /** Remaining credits summed over every pooled account. */
  readonly balance: number
  /** Credits consumed during the gateway's current day (CST for workbuddy2api). */
  readonly todayUsed?: number
  /** Pooled accounts, largest balance first. */
  readonly accounts?: readonly CreditsAccount[]
}

/** The provider has no API-level balance endpoint. */
export interface UnqueryableResult {
  readonly queryable: false
  readonly reason: "no-balance-api" | "login-required"
  readonly provider: string
  /** Web console URL to open when the balance must be viewed via login. */
  readonly loginUrl?: string
}

/** Every possible host-route answer for one provider. */
export type BalanceQueryResult =
  | CurrencyResult
  | QuotaResult
  | CreditsResult
  | UnqueryableResult

/** Standard JSON envelope returned by `GET /model-balance/query`. */
export interface BalanceEnvelope {
  readonly ok: true
  readonly value: BalanceQueryResult
}

export interface BalanceErrorEnvelope {
  readonly ok: false
  readonly error: { readonly code: string; readonly message: string }
}

export type BalanceResponse = BalanceEnvelope | BalanceErrorEnvelope
