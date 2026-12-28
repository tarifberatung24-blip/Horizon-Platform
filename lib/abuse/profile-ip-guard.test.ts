import { readFileSync } from "node:fs"
import { beforeEach, describe, expect, it, vi } from "vitest"

const state = vi.hoisted(() => ({ rpc: vi.fn(), after: vi.fn(), admin: true }))
vi.mock("server-only", () => ({}))
vi.mock("next/server", () => ({ after: state.after }))
vi.mock("@/lib/office/supabase/admin", () => ({ createAdminClient: () => (state.admin ? { rpc: state.rpc } : null) }))

import { checkFreeCallAllowed, isProfileIpGuardActive, normalizeIp, recordProfileIp, scheduleProfileIpRecord } from "./profile-ip-guard"

const fly = (ip: string, extra: Record<string, string> = {}) => new Headers({ "fly-client-ip": ip, ...extra })
const newUser = (id = "u1") => ({ id, created_at: new Date().toISOString() })
const sentHash = () => state.rpc.mock.calls[0]?.[1]?.p_ip_hash as string

function activate() {
  vi.stubEnv("HORIZON_IP_PROFILE_GUARD", "true")
  vi.stubEnv("HORIZON_IP_HASH_SECRET", "test-secret-".repeat(4))
}

beforeEach(() => {
  vi.unstubAllEnvs()
  vi.stubEnv("HORIZON_IP_PROFILE_GUARD", "")
  vi.stubEnv("HORIZON_IP_HASH_SECRET", "")
  state.admin = true
  state.after.mockReset()
  state.rpc.mockReset().mockResolvedValue({ data: null, error: null })
})

describe("switched off", () => {
  it("records and blocks nothing by default, not even in build mode", async () => {
    vi.stubEnv("HORIZON_BUILD_MODE", "on")
    vi.stubEnv("HORIZON_IP_HASH_SECRET", "x".repeat(40))
    expect(isProfileIpGuardActive()).toBe(false)
    await recordProfileIp(newUser(), fly("203.0.113.7"))
    scheduleProfileIpRecord(newUser(), fly("203.0.113.7"))
    expect(await checkFreeCallAllowed("u1")).toEqual({ allowed: true, reason: "off" })
    expect(state.rpc).not.toHaveBeenCalled()
    expect(state.after).not.toHaveBeenCalled()
  })

  it("stays off without a long enough secret", () => {
    vi.stubEnv("HORIZON_IP_PROFILE_GUARD", "true")
    vi.stubEnv("HORIZON_IP_HASH_SECRET", "short")
    expect(isProfileIpGuardActive()).toBe(false)
  })
})

describe("normalizeIp", () => {
  it.each([
    ["203.0.113.7", "203.0.113.7"],
    ["::ffff:203.0.113.7", "203.0.113.7"],
    ["2001:db8:1:2:aaaa::1", "2001:db8:1:2::/64"],
    ["2001:0DB8:1:2::5", "2001:db8:1:2::/64"],
    ["2001:db8::1", "2001:db8:0:0::/64"],
    ["::1", "0:0:0:0::/64"],
    ["nonsense", null],
    ["fe80::1%eth0", null],
    [null, null],
  ])("%s", (input, expected) => expect(normalizeIp(input)).toBe(expected))
})

describe("recording", () => {
  beforeEach(activate)

  it("sends only a hash, the same one for the same address", async () => {
    await recordProfileIp(newUser(), fly("203.0.113.7"))
    expect(sentHash()).toMatch(/^[0-9a-f]{64}$/)
    expect(JSON.stringify(state.rpc.mock.calls)).not.toContain("203.0.113.7")
    const first = sentHash()
    state.rpc.mockClear()
    await recordProfileIp(newUser("u2"), fly("203.0.113.7"))
    expect(sentHash()).toBe(first)
  })

  it("ignores headers a visitor can forge", async () => {
    const forged = { "x-forwarded-for": "198.51.100.1", "cf-connecting-ip": "198.51.100.2" }
    await recordProfileIp(newUser(), new Headers(forged))
    expect(state.rpc).not.toHaveBeenCalled()
  })

  it("skips older accounts that only sign in again", async () => {
    await recordProfileIp({ id: "u1", created_at: "2026-01-01T00:00:00Z" }, fly("203.0.113.7"))
    await recordProfileIp({ id: "u1" }, fly("203.0.113.7"))
    expect(state.rpc).not.toHaveBeenCalled()
  })

  it("runs after the response and never throws", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {})
    scheduleProfileIpRecord(newUser(), fly("203.0.113.7"))
    expect(state.rpc).not.toHaveBeenCalled()
    state.rpc.mockRejectedValue(new Error("down"))
    await expect(state.after.mock.calls[0][0]()).resolves.toBeUndefined()
    expect(state.rpc).toHaveBeenCalledOnce()
  })
})

describe("checkFreeCallAllowed", () => {
  beforeEach(activate)

  it("allows profiles 1 to 3 and stops the 4th", async () => {
    for (const [position, allowed] of [[1, true], [3, true], [4, false], [9, false]] as const) {
      state.rpc.mockResolvedValue({ data: position, error: null })
      expect((await checkFreeCallAllowed("u")).allowed).toBe(allowed)
    }
  })

  it("does not block when nothing is known or the migration is missing", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {})
    expect(await checkFreeCallAllowed("u")).toEqual({ allowed: true, reason: "unknown" })
    state.rpc.mockResolvedValue({ data: null, error: { code: "PGRST202" } })
    expect(await checkFreeCallAllowed("u")).toEqual({ allowed: true, reason: "unknown" })
    state.admin = false
    expect(await checkFreeCallAllowed("u")).toEqual({ allowed: true, reason: "unknown" })
  })
})

it("the table is closed to visitors and signed-in users", () => {
  const sql = readFileSync("supabase/migrations/20261228180000_profile_registration_ips.sql", "utf8")
  expect(sql).toContain("enable row level security")
  expect(sql).not.toMatch(/create policy/i)
  expect(sql).not.toMatch(/grant [^;]* to (anon|authenticated|public)/i)
})
