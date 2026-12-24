import { beforeEach, describe, expect, it, vi } from "vitest"

type Row = Record<string, unknown> & { id: string; contract_id: string; signal_key: string; observed_at: string; resolved_at: string | null }
let store: Row[] = []
let contracts: Array<Record<string, unknown>> = []

vi.mock("@/lib/supabase/household", () => ({ ensureHousehold: async () => "hh" }))
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: "u" } } }) },
    from: (table: string) => {
      let updateValues: Record<string, unknown> | null = null
      const q: Record<string, unknown> = {
        select: () => q,
        eq: () => q,
        order: () => q,
        limit: async () => ({ data: store }),
        update: (values: Record<string, unknown>) => { updateValues = values; return q },
        in: async (_c: string, ids: string[]) => { for (const r of store) if (ids.includes(r.id)) Object.assign(r, updateValues); return { error: null } },
        upsert: async (rows: Row[], options: { ignoreDuplicates?: boolean }) => {
          for (const row of rows) {
            const i = store.findIndex((s) => s.contract_id === row.contract_id && s.signal_key === row.signal_key)
            if (i < 0) store.push({ ...row, id: `${store.length + 1}` })
            else if (!options.ignoreDuplicates) Object.assign(store[i], row)
          }
          return { error: null }
        },
        then: (resolve: (v: unknown) => unknown) => resolve({ data: table === "contracts" ? contracts : [], error: null }),
      }
      return q
    },
  }),
}))

const contract = { id: "11111111-1111-1111-1111-111111111111", title: "Strom", category: "energy", monthly_amount: null, status: "active", end_date: null, cancellation_deadline: null, review_status: "confirmed" }

describe("GET /api/radar history", () => {
  beforeEach(() => { store = []; contracts = [contract] })

  it("keeps the first-seen time across views", async () => {
    const { GET } = await import("./route")
    await GET()
    const first = store[0].observed_at
    await new Promise((r) => setTimeout(r, 15))
    await GET()
    expect(store).toHaveLength(1)
    expect(store[0].observed_at).toBe(first)
  })

  it("closes a signal when its cause is fixed and reopens it if it returns", async () => {
    const { GET } = await import("./route")
    await GET()
    contracts = [{ ...contract, monthly_amount: 50 }]
    await GET()
    expect(store[0].resolved_at).not.toBeNull()
    contracts = [contract]
    await GET()
    expect(store[0].resolved_at).toBeNull()
  })
})
