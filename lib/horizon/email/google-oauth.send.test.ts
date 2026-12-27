import { afterEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

import { sendGmail } from "./google-oauth"

afterEach(() => vi.unstubAllGlobals())

function capture() {
  const fetchMock = vi.fn(async (..._args: unknown[]) => ({ ok: true, json: async () => ({ id: "gm-1" }) }))
  vi.stubGlobal("fetch", fetchMock)
  return () => {
    const { raw } = JSON.parse((fetchMock.mock.calls[0][1] as { body: string }).body) as { raw: string }
    return Buffer.from(raw, "base64url").toString("utf8")
  }
}

describe("sendGmail MIME message", () => {
  it("encodes a German subject and carries the attachment byte for byte", async () => {
    const read = capture()
    const pdf = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0xff, 0x00, 0x7f])
    const sent = await sendGmail("token", {
      to: "amt@example.de",
      from: "me@gmail.com",
      subject: "Anfrage zur Überprüfung",
      body: "Sehr geehrte Damen und Herren, Grüße",
      attachments: [{ filename: "scan.pdf", contentType: "application/pdf", bytes: pdf }],
    })
    expect(sent.id).toBe("gm-1")
    const mime = read()
    const subject = /Subject: =\?UTF-8\?B\?([^?]+)\?=/.exec(mime)
    expect(Buffer.from(subject![1], "base64").toString("utf8")).toBe("Anfrage zur Überprüfung")
    expect(mime).toContain("To: amt@example.de")
    expect(mime).toContain("Sehr geehrte Damen und Herren, Grüße")
    const attachment = /Content-Disposition: attachment; filename="scan.pdf"[\s\S]*?\r\n\r\n([\s\S]*?)\r\n--/.exec(mime)
    expect(Buffer.from(attachment![1].replace(/\r\n/g, ""), "base64").equals(Buffer.from(pdf))).toBe(true)
  })

  it("leaves an ASCII subject readable", async () => {
    const read = capture()
    await sendGmail("token", { to: "a@b.de", from: "c@d.de", subject: "Mein Anliegen", body: "x", attachments: [] })
    expect(read()).toContain("Subject: Mein Anliegen\r\n")
  })

  it("sends a plain letter as one text/plain part with CRLF line ends and a Date", async () => {
    const read = capture()
    await sendGmail("token", { to: "a@b.de", from: "c@d.de", subject: "Mein Anliegen", body: "Zeile 1\nZeile 2\n\n-- \nGesendet über Horizon", attachments: [] })
    const mime = read()
    expect(mime).toMatch(/^Date: /)
    expect(mime).not.toContain("multipart")
    expect(mime).toContain("Content-Type: text/plain; charset=UTF-8")
    expect(mime.replace(/\r\n/g, "")).not.toMatch(/[\r\n]/)
    expect(mime).toContain("Zeile 1\r\nZeile 2\r\n\r\n-- \r\nGesendet über Horizon")
  })
})
