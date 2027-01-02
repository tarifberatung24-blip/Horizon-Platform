import { describe, expect, it } from "vitest"

import { CaseMessagesRepository } from "./messages"

/** The newest row first, as the query orders them. */
function repository(rows: Array<{ case_id: string; created_at: string; idempotency_key: string | null }>) {
  const query = { select: () => query, eq: () => query, order: () => query, limit: async () => ({ data: rows, error: null }) }
  return new CaseMessagesRepository({ from: () => query } as never, "user-1")
}

describe("conversations removed from the list", () => {
  it("hides a removed one and lists it again after newer activity", async () => {
    const result = await repository([
      { case_id: "back", created_at: "2027-01-02T10:03:00Z", idempotency_key: "mail-reply:1" },
      { case_id: "back", created_at: "2027-01-02T10:02:00Z", idempotency_key: "chat-hidden:back:a" },
      { case_id: "gone", created_at: "2027-01-02T10:01:00Z", idempotency_key: "chat-hidden:gone:b" },
      { case_id: "gone", created_at: "2027-01-02T10:00:00Z", idempotency_key: null },
    ]).listMyConversations()
    expect(result.data).toEqual([{ caseId: "back", at: "2027-01-02T10:03:00Z" }])
  })
})
