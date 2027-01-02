import { describe, expect, it } from "vitest"

import { listUnreadReplies } from "./unread"

const answer = (id: string, caseId: string) => ({ id, caseId, createdAt: "2027-01-02T00:00:00Z", content: "Von: Jobcenter <a@b.de>\nBetreff: Termin\n\nGuten Tag", idempotencyKey: `mail-reply:${id}` })

function repository(readings: string[], error: string | null = null) {
  return {
    listMyMessagesByKey: async (prefix: string) =>
      prefix === "mail-reply:"
        ? { data: [answer("m1", "c1"), answer("m2", "c2")], error: null }
        : { data: error ? null : readings.map((id) => ({ idempotencyKey: `mail-read:${id}` })), error },
  } as never
}

describe("unread office answers", () => {
  it("lists only the answers nobody has opened", async () => {
    const unread = await listUnreadReplies(repository(["m1"]))
    expect(unread).toMatchObject([{ messageId: "m2", caseId: "c2", name: "Jobcenter" }])
  })

  it("shows nothing when the readings cannot be loaded", async () => {
    expect(await listUnreadReplies(repository([], "boom"))).toEqual([])
  })
})
