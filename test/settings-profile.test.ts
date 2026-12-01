import { describe, it, expect, beforeEach } from "vitest"
import { providerProfileIndex, resetProviderProfileCache } from "../src/host/index.js"

/** Minimal stand-in for the live DSH settings service. */
function settingsWith(overrides: Record<string, any>) {
  return { ...overrides }
}

describe("providerProfileIndex", () => {
  beforeEach(() => {
    resetProviderProfileCache()
  })

  it("reads providers from settings.describe() (current DSH: volatile Config projection)", () => {
    let calls = 0
    const settings = settingsWith({
      describe() {
        calls += 1
        return [
          { ns: "ui-settings", value: { theme: "dark" } },
          {
            ns: "llm-pi-ai",
            value: {
              providers: {
                "workbuddy-mac-mini": {
                  baseURL: "https://gw.example.cn/proxy-workbuddy/v1",
                  apiKeyEnv: "WORKBUDDY_MAC_MINI_API_KEY",
                  api: "openai-completions",
                  models: [{ id: "cn:auto" }],
                },
              },
            },
          },
        ]
      },
    })

    const index = providerProfileIndex(settings)
    expect(index.get("workbuddy-mac-mini")).toEqual({
      baseURL: "https://gw.example.cn/proxy-workbuddy/v1",
      apiKeyEnv: "WORKBUDDY_MAC_MINI_API_KEY",
    })
    // Unrelated fields are dropped, unknown providers stay absent.
    expect(index.get("ui-settings")).toBeUndefined()
    expect(calls).toBe(1)
  })

  it("falls back to the legacy settings.get(ns) accessor", () => {
    const sections: Record<string, any> = {
      "llm-pi-ai": {
        providers: { workbuddy: { baseURL: "http://127.0.0.1:7863/v1", apiKeyEnv: "WORKBUDDY_API_KEY" } },
      },
    }
    const settings = settingsWith({ get: (ns: string) => sections[ns] })

    expect(providerProfileIndex(settings).get("workbuddy")).toEqual({
      baseURL: "http://127.0.0.1:7863/v1",
      apiKeyEnv: "WORKBUDDY_API_KEY",
    })
  })

  it("reuses one snapshot across calls", () => {
    let calls = 0
    const settings = settingsWith({
      describe() {
        calls += 1
        return [{ ns: "llm-pi-ai", value: { providers: { a: { baseURL: "https://a.example/v1" } } } }]
      },
    })

    providerProfileIndex(settings)
    providerProfileIndex(settings)
    providerProfileIndex(settings)
    expect(calls).toBe(1)
  })

  it("survives a settings service that throws or lacks both accessors", () => {
    const broken = settingsWith({
      describe() {
        throw new Error("schema explosion")
      },
    })
    expect(providerProfileIndex(broken).size).toBe(0)

    resetProviderProfileCache()
    expect(providerProfileIndex(settingsWith({})).size).toBe(0)
    expect(providerProfileIndex(undefined).size).toBe(0)
  })

  it("falls back to config.resolveConfigByPackage when describe() yields nothing", () => {
    const settings = settingsWith({ describe: () => [] })
    const config = {
      resolveConfigByPackage(name: string) {
        expect(name).toBe("@deepseek-ai/dsh-llm-pi-ai")
        // Live Config keeps `providers` as a volatile reference read via get().
        return {
          providers: {
            get: () => ({
              workbuddy: { baseURL: "https://gw.example.cn/v1", apiKeyEnv: "WORKBUDDY_API_KEY" },
            }),
          },
        }
      },
    }

    expect(providerProfileIndex(settings, config).get("workbuddy")).toEqual({
      baseURL: "https://gw.example.cn/v1",
      apiKeyEnv: "WORKBUDDY_API_KEY",
    })
  })

  it("accepts a plain providers object from resolveConfigByPackage", () => {
    const config = {
      resolveConfigByPackage: () => ({ providers: { wb: { baseURL: "http://127.0.0.1:7863/v1" } } }),
    }
    expect(providerProfileIndex(undefined, config).get("wb")).toEqual({
      baseURL: "http://127.0.0.1:7863/v1",
    })
  })

  it("ignores empty or non-string fields", () => {
    const settings = settingsWith({
      describe: () => [
        {
          ns: "llm-pi-ai",
          value: { providers: { weird: { baseURL: "", apiKeyEnv: 42 }, nullish: null } },
        },
      ],
    })
    const index = providerProfileIndex(settings)
    expect(index.get("weird")).toEqual({})
    expect(index.has("nullish")).toBe(false)
  })
})
