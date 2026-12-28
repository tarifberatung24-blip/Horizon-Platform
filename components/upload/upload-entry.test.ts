import { describe, expect, it } from "vitest"
import bg from "@/messages/bg.json"
import de from "@/messages/de.json"
import { serviceCatalog } from "@/lib/navigation/service-catalog"
import { serviceCenterEntries } from "@/lib/service-center/catalog"
import { voiceScripts } from "@/lib/voice/guide-scripts"

/** One name for one thing: every place that leads to the letter/document upload uses the same words. */
describe("upload entry wording", () => {
  const label = { bg: bg.uploadEntry.label, de: de.uploadEntry.label }

  it("is the same in the finder, the service centre, the home card and the dashboard", () => {
    expect(serviceCatalog.find((entry) => entry.id === "documents")?.title).toEqual(label)
    expect(serviceCenterEntries.find((entry) => entry.id === "letter")?.name).toEqual(label)
    expect(voiceScripts.find((script) => script.id === "guide")?.title).toEqual(label)
    expect({ bg: bg.dashboard.nextAction.uploadCta, de: de.dashboard.nextAction.uploadCta }).toEqual(label)
  })
})
