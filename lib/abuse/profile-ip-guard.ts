import "server-only"
import { createHmac } from "node:crypto"
import { isIP } from "node:net"
import { after } from "next/server"
import { parseFlag } from "@/lib/build-mode"
import { createAdminClient } from "@/lib/office/supabase/admin"

/**
 * Several profiles from one IP address (owner request, 2026-12-28).
 *
 * SWITCHED OFF until the owner activates it. Nothing is read, hashed or stored unless BOTH are set:
 *  - `HORIZON_IP_PROFILE_GUARD=true` (explicit only: build mode does NOT open it)
 *  - `HORIZON_IP_HASH_SECRET` with at least 32 characters
 * It also needs migration 20261228180000. Activation steps: docs/ops/IP_PROFILE_GUARD.md.
 *
 * The raw address is never stored or logged, only a keyed hash that expires after 90 days.
 * Registration and every other function stay open: shared housing and mobile networks often
 * share one address. Only the free phone call is meant to ask `checkFreeCallAllowed`.
 */
export const MAX_PROFILES_PER_IP = 3

/** An older account that merely signs in again must not be tied to its login address. */
const REGISTRATION_WINDOW_MS = 48 * 60 * 60_000
const MIN_SECRET_LENGTH = 32

type RpcResult = { data: unknown; error: { code?: string; message?: string } | null }
type RpcClient = { rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<RpcResult> }
type NewUser = { id: string; created_at?: string }

function hashSecret(): string | null {
  if (parseFlag(process.env.HORIZON_IP_PROFILE_GUARD) !== true) return null
  const secret = process.env.HORIZON_IP_HASH_SECRET?.trim() ?? ""
  return secret.length >= MIN_SECRET_LENGTH ? secret : null
}

export function isProfileIpGuardActive(): boolean {
  return hashSecret() !== null
}

/** IPv4 as is; IPv6 cut to its /64 network, because one household or phone rotates inside it. */
export function normalizeIp(value: string | null | undefined): string | null {
  const address = value?.trim() ?? ""
  const version = isIP(address)
  if (version === 4) return address
  if (version !== 6 || address.includes("%")) return null

  // The URL parser gives the canonical form without a dotted IPv4 tail.
  const canonical = new URL(`http://[${address}]/`).hostname.slice(1, -1)
  const [head, tail] = canonical.split("::")
  const left = head ? head.split(":") : []
  const right = tail ? tail.split(":") : []
  const groups = [...left, ...Array<string>(8 - left.length - right.length).fill("0"), ...right]

  if (groups.slice(0, 5).every((group) => group === "0") && groups[5] === "ffff") {
    return [groups[6], groups[7]]
      .flatMap((group) => { const n = parseInt(group, 16); return [n >> 8, n & 255] })
      .join(".")
  }
  return `${groups.slice(0, 4).join(":")}::/64`
}

/**
 * Only Fly's own header counts. `X-Forwarded-For` and `CF-Connecting-IP` can be sent by the
 * visitor on this host, so there is no fallback: without the header nothing is recorded.
 */
function registrationIpHash(headers: Headers, secret: string): string | null {
  const ip = normalizeIp(headers.get("fly-client-ip"))
  return ip ? createHmac("sha256", secret).update(ip).digest("hex") : null
}

/** Records the address of a NEW profile, once. The first record wins. Never throws. */
export async function recordProfileIp(user: NewUser, headers: Headers): Promise<void> {
  const secret = hashSecret()
  if (!secret) return
  const age = Date.now() - Date.parse(user.created_at ?? "")
  if (!(age < REGISTRATION_WINDOW_MS)) return
  const ipHash = registrationIpHash(headers, secret)
  if (!ipHash) return

  try {
    const admin = createAdminClient() as unknown as RpcClient | null
    if (!admin) return
    const { error } = await admin.rpc("record_profile_ip", { p_user_id: user.id, p_ip_hash: ipHash })
    if (error) console.warn("[profile-ip-guard] record failed", { code: error.code ?? "unknown" })
  } catch {
    console.warn("[profile-ip-guard] record failed", { code: "exception" })
  }
}

/** Same as `recordProfileIp`, but after the response, so sign-in never waits for it. */
export function scheduleProfileIpRecord(user: NewUser | null | undefined, headers: Headers): void {
  if (!user || !isProfileIpGuardActive()) return
  const snapshot = new Headers(headers)
  after(() => recordProfileIp(user, snapshot))
}

export type FreeCallCheck = {
  allowed: boolean
  /** `off`: guard not active. `unknown`: no record or the check failed, so the person is not blocked. */
  reason: "off" | "ok" | "unknown" | "too_many_profiles"
}

/**
 * May this profile get a free call? The first three profiles of an address may, the fourth and
 * later ones may not. Pass the id from the server session, never one sent by the browser.
 * This does not check whether the free call was already used.
 */
export async function checkFreeCallAllowed(userId: string): Promise<FreeCallCheck> {
  if (!isProfileIpGuardActive()) return { allowed: true, reason: "off" }
  try {
    const admin = createAdminClient() as unknown as RpcClient | null
    if (!admin) return { allowed: true, reason: "unknown" }
    const { data, error } = await admin.rpc("profile_ip_position", { p_user_id: userId })
    if (error) {
      console.warn("[profile-ip-guard] check failed", { code: error.code ?? "unknown" })
      return { allowed: true, reason: "unknown" }
    }
    if (typeof data !== "number") return { allowed: true, reason: "unknown" }
    return data > MAX_PROFILES_PER_IP ? { allowed: false, reason: "too_many_profiles" } : { allowed: true, reason: "ok" }
  } catch {
    console.warn("[profile-ip-guard] check failed", { code: "exception" })
    return { allowed: true, reason: "unknown" }
  }
}
