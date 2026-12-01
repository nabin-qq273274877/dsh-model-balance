import { describe, it, expect } from "vitest"
import {
  gatewayRootOf,
  healthUrlOf,
  isWorkbuddyHealth,
  isWorkbuddyStatus,
  parseWorkbuddyStatus,
  statusUrlOf,
} from "../src/host/workbuddy.js"

/**
 * Trimmed copy of a real workbuddy2api `GET /status` answer (8 pooled accounts,
 * two of them global ones that never 签到 and therefore report 0 credits).
 */
const STATUS = {
  accounts: [
    { uid: "2c824f57-6dcd-4d61-9922-f0003edb01db", realm: "global", credits: 0, disabled: false },
    { uid: "61d82e35-1111-4d61-9922-f0003edb01db", realm: "cn", credits: 3014, disabled: false },
    { uid: "8ddbc706-2222-4d61-9922-f0003edb01db", realm: "cn", credits: 3339, disabled: false },
  ],
  total: 3,
  healthy: 3,
  cooling: 0,
  disabled: 0,
  daily_budget: { used: 588.3999999999996, limit: 0, rejected: 0, day: "2026-12-01" },
}

describe("gatewayRootOf", () => {
  it("strips the OpenAI-style /v1 suffix", () => {
    expect(gatewayRootOf("http://127.0.0.1:7863/v1")).toBe("http://127.0.0.1:7863")
    expect(gatewayRootOf("https://www.example.cn/proxy-workbuddy/v1")).toBe(
      "https://www.example.cn/proxy-workbuddy",
    )
  })

  it("strips trailing slashes and a versioned suffix together", () => {
    expect(gatewayRootOf("https://gw.example.com/v2/")).toBe("https://gw.example.com")
    expect(gatewayRootOf("http://127.0.0.1:7863")).toBe("http://127.0.0.1:7863")
  })

  it("rejects values that cannot be probed", () => {
    expect(gatewayRootOf(undefined)).toBeUndefined()
    expect(gatewayRootOf("")).toBeUndefined()
    expect(gatewayRootOf("   ")).toBeUndefined()
    expect(gatewayRootOf("127.0.0.1:7863/v1")).toBeUndefined()
  })
})

describe("endpoint URLs", () => {
  it("builds /status and /healthz at the gateway root", () => {
    expect(statusUrlOf("https://gw.example.com/proxy-workbuddy/v1")).toBe(
      "https://gw.example.com/proxy-workbuddy/status",
    )
    expect(healthUrlOf("https://gw.example.com/proxy-workbuddy/v1")).toBe(
      "https://gw.example.com/proxy-workbuddy/healthz",
    )
  })

  it("returns undefined without a usable base URL", () => {
    expect(statusUrlOf(undefined)).toBeUndefined()
    expect(healthUrlOf("")).toBeUndefined()
  })
})

describe("isWorkbuddyStatus", () => {
  it("accepts a real /status document", () => {
    expect(isWorkbuddyStatus(STATUS)).toBe(true)
  })

  it("accepts an empty pool", () => {
    expect(isWorkbuddyStatus({ ...STATUS, accounts: [], total: 0, healthy: 0 })).toBe(true)
  })

  it("rejects unrelated responses", () => {
    expect(isWorkbuddyStatus(null)).toBe(false)
    expect(isWorkbuddyStatus("ok")).toBe(false)
    // OpenAI-style error envelope
    expect(isWorkbuddyStatus({ error: { message: "invalid_api_key" } })).toBe(false)
    // Another gateway's model list
    expect(isWorkbuddyStatus({ object: "list", data: [] })).toBe(false)
  })

  it("rejects documents missing the pool or budget ledger", () => {
    const noBudget = { ...STATUS, daily_budget: undefined }
    expect(isWorkbuddyStatus(noBudget)).toBe(false)

    const badAccount = { ...STATUS, accounts: [{ uid: "x" }] }
    expect(isWorkbuddyStatus(badAccount)).toBe(false)
  })
})

describe("isWorkbuddyHealth", () => {
  it("matches the service name", () => {
    expect(isWorkbuddyHealth({ service: "workbuddy2api", healthy: 8, total: 8 })).toBe(true)
    expect(isWorkbuddyHealth({ service: "something-else" })).toBe(false)
    expect(isWorkbuddyHealth(undefined)).toBe(false)
  })
})

describe("parseWorkbuddyStatus", () => {
  it("sums pooled credits and reads the current day's spend", () => {
    const result = parseWorkbuddyStatus(STATUS)
    expect(result).toMatchObject({
      queryable: true,
      kind: "credits",
      unit: "分",
      balance: 6353,
      todayUsed: 588,
    })
    expect(result.queryable && result.kind === "credits" ? result.accounts?.length : 0).toBe(3)
  })

  it("lists each pooled account, largest first, with realm and uid fallback", () => {
    const result = parseWorkbuddyStatus({
      accounts: [
        { uid: "aaaaaaaa-1", nickname: "", realm: "global", credits: 0 },
        { uid: "bbbbbbbb-2", nickname: "石大先生", realm: "cn", credits: 3014 },
        { uid: "cccccccc-3", nickname: "元物", realm: "cn", credits: 3339 },
      ],
      total: 3,
      healthy: 3,
      daily_budget: { used: 12.6 },
    })
    if (result.kind !== "credits") throw new Error("expected credits result")
    expect(result.accounts).toEqual([
      { name: "元物", realm: "cn", credits: 3339 },
      { name: "石大先生", realm: "cn", credits: 3014 },
      { name: "aaaaaaaa", realm: "global", credits: 0 },
    ])
  })

  it("clamps negative totals to zero", () => {
    const negative = {
      ...STATUS,
      accounts: [{ uid: "a", credits: -50 }],
      daily_budget: { used: -1 },
    }
    const result = parseWorkbuddyStatus(negative)
    expect(result.queryable).toBe(true)
    if (result.kind !== "credits") throw new Error("expected credits result")
    expect(result.balance).toBe(0)
    expect(result.todayUsed).toBe(0)
  })

  it("throws for a document that is not a workbuddy2api answer", () => {
    expect(() => parseWorkbuddyStatus({ data: [] })).toThrow()
  })
})
