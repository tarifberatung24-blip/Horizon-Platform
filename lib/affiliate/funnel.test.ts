import { describe, expect, it } from "vitest"
import { parseFunnelPayload } from "./funnel"

describe("parseFunnelPayload", () => {
  it("accepts a known event for a known product", () => {
    expect(parseFunnelPayload({ event: "copy_all", product: "strom", locale: "bg" })).toEqual({ event: "copy_all", product: "strom", locale: "bg" })
  })

  it("drops an unknown locale instead of storing it", () => {
    expect(parseFunnelPayload({ event: "scan_done", product: "kfz", locale: "<script>" })?.locale).toBeNull()
  })

  it("rejects unknown events, products and non-objects", () => {
    expect(parseFunnelPayload({ event: "x", product: "kfz" })).toBeNull()
    expect(parseFunnelPayload({ event: "copy", product: "dsl" })).toBeNull()
    expect(parseFunnelPayload(null)).toBeNull()
    expect(parseFunnelPayload("copy")).toBeNull()
  })
})
