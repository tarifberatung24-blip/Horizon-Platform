import { describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
import { buildChatHistory } from "@/lib/chat/history"
import { buildGmailMime } from "@/lib/horizon/email/google-oauth"
import { caseOfAddress, inboundConfig, isWebhookKey, replyAddress, webhookKey } from "./address"
import { formatReply, MAIL_READ_KEY, MAIL_REPLY_KEY, parseReply, acceptTimeText } from "./message"
import { checkReading, namesDay } from "./read"
import { receiveMail, type InboundDeps } from "./receive"

const config = inboundConfig({ HORIZON_INBOUND_DOMAIN: "reply.example.de", HORIZON_INBOUND_SECRET: "s".repeat(32), BREVO_API_KEY: "k" })!
const CASE = "11111111-2222-4333-8444-555555555555"

const deps = (over: Partial<InboundDeps> = {}) => ({
  findCase: vi.fn(async () => ({ ownerId: "u1", locale: "bg" })),
  seen: vi.fn(async () => ({ filed: false, count: 0 })),
  copyToOwner: vi.fn(async () => {}),
  file: vi.fn(async () => {}),
  ...over,
})
const mail = (to: string) => ({ MessageId: "<m1@amt.de>", From: { Address: "team@jobcenter.example", Name: "Jobcenter Muster" }, To: [{ Address: to }], Subject: "AW: Termin", RawTextBody: "Wir bieten den 14.01.2027 um 10:30 Uhr an.", Attachments: [{ Name: "Bescheid.pdf", ContentType: "application/pdf", ContentLength: 10, DownloadToken: "t" }] })

describe("the answering address", () => {
  it("is off until every setting is there", () => {
    expect(inboundConfig({ HORIZON_INBOUND_DOMAIN: "reply.example.de", HORIZON_INBOUND_SECRET: "s".repeat(32) })).toBeNull()
  })
  it("names its case and cannot be made up", () => {
    const address = replyAddress(CASE, config)
    expect(address.split("@")[0].length).toBeLessThanOrEqual(64)
    expect(caseOfAddress(address.toUpperCase(), config)).toBe(CASE)
    expect(caseOfAddress(address.replace("a-1", "a-9"), config)).toBeNull()
    expect(caseOfAddress(address.replace("reply.example.de", "evil.de"), config)).toBeNull()
    expect(isWebhookKey(webhookKey(config), config)).toBe(true)
    expect(isWebhookKey("x", config)).toBe(false)
  })
  it("goes out as Reply-To", () => {
    expect(buildGmailMime({ to: "a@b.de", from: "me@gmail.com", replyTo: replyAddress(CASE, config), subject: "x", body: "y", attachments: [] })).toContain(`\r\nReply-To: a-`)
  })
})

describe("an incoming answer", () => {
  it("is copied to the person first, then filed in the case", async () => {
    const d = deps()
    expect(await receiveMail(mail(replyAddress(CASE, config)), config, d)).toBe("filed")
    expect(d.copyToOwner).toHaveBeenCalledWith(expect.objectContaining({ ownerId: "u1", caseId: CASE, attachments: [expect.objectContaining({ name: "Bescheid.pdf", token: "t" })] }))
    const filed = (vi.mocked(d.file).mock.calls as unknown as Array<[{ content: string; key: string }]>)[0][0]
    expect(filed.key.startsWith(MAIL_REPLY_KEY)).toBe(true)
    expect(parseReply(filed.content)).toEqual({ name: "Jobcenter Muster", email: "team@jobcenter.example", subject: "AW: Termin", attachments: ["Bescheid.pdf"], text: "Wir bieten den 14.01.2027 um 10:30 Uhr an." })
  })
  it("is ignored without our address, filed once, and not lost when the copy fails", async () => {
    const d = deps()
    expect(await receiveMail(mail("someone@reply.example.de"), config, d)).toBe("ignored")
    expect(await receiveMail(mail(replyAddress(CASE, config)), config, deps({ seen: vi.fn(async () => ({ filed: true, count: 1 })) }))).toBe("duplicate")
    const failing = deps({ copyToOwner: vi.fn(async () => { throw new Error("down") }) })
    await expect(receiveMail(mail(replyAddress(CASE, config)), config, failing)).rejects.toThrow("down")
    expect(failing.file).not.toHaveBeenCalled()
  })
})

describe("what was read in it", () => {
  const reading = { summary: "s", todo: [], offers: [{ date: "2027-01-14", time: "10:30", place: "" }, { date: "2027-02-01", time: "09:00", place: "" }], appointment: null, deadline: "2027-03-01", vollmachtRequired: false, replyDe: "", replyMeaning: "" }
  it("keeps only dates the answer names", () => {
    const checked = checkReading(reading, "Möglich ist der 14. Januar um 10:30 Uhr.")
    expect(checked.offers).toEqual([reading.offers[0]])
    expect(checked.deadline).toBe("")
    expect(namesDay("am 4.1. um 9", "2027-01-14")).toBe(false)
    expect(namesDay("am 14.10.", "2027-01-14")).toBe(false)
    expect(acceptTimeText(reading.offers[0])).toContain("14.01.2027 um 10:30 Uhr")
  })
})

describe("the chat", () => {
  const at = (day: number) => `2027-01-${String(day).padStart(2, "0")}T10:00:00Z`
  const sent = { id: "s1", role: "assistant" as const, content: "Изпратено до team@jobcenter.example", createdAt: at(1), idempotencyKey: "letter-sent:x" }
  const build = (messages: Parameters<typeof buildChatHistory>[0]["messages"], now: string) => buildChatHistory({ caseId: CASE, messages, runs: [], followUps: true, now: new Date(now) })

  it("offers to ask again only after a week without an answer", () => {
    expect(build([sent], at(5))).toEqual([])
    expect(build([sent], at(9))).toEqual([expect.objectContaining({ kind: "followup", to: "team@jobcenter.example", sentOn: "2027-01-01" })])
    const reply = { id: "r1", role: "assistant" as const, content: formatReply({ name: "A", email: "a@b.de", subject: "x", attachments: [], text: "y" }), createdAt: at(2), idempotencyKey: `${MAIL_REPLY_KEY}1` }
    const read = { id: "r2", role: "assistant" as const, content: JSON.stringify({ summary: "Кратко" }), createdAt: at(2), idempotencyKey: `${MAIL_READ_KEY}r1` }
    expect(build([sent, reply, read], at(20))).toEqual([expect.objectContaining({ kind: "reply", messageId: "r1", reading: expect.objectContaining({ summary: "Кратко", offers: [] }) })])
  })
})
