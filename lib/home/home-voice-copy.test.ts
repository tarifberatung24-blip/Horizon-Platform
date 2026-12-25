import { describe, expect, it } from "vitest"
import { homeVoiceCopy } from "@/lib/home/home-voice-copy"
import { liveVoiceScripts } from "@/lib/voice/guide-scripts"

describe("home voice copy", () => {
  it("has the same card lines in bg and de", () => {
    expect(Object.keys(homeVoiceCopy.de.lines).sort()).toEqual(Object.keys(homeVoiceCopy.bg.lines).sort())
  })

  it("covers every live function that has a page, and no frozen one", () => {
    const withPage = liveVoiceScripts().filter((script) => script.href).map((script) => script.id)
    for (const id of Object.keys(homeVoiceCopy.bg.lines)) expect(withPage).toContain(id)
    expect(withPage.filter((id) => id !== "forum").sort()).toEqual(Object.keys(homeVoiceCopy.bg.lines).sort())
  })
})
