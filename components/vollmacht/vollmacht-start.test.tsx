// @vitest-environment happy-dom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { VollmachtStart } from "./vollmacht-start"
import { loadChatVollmachten, requestChatVollmacht } from "@/lib/horizon/vollmacht/request-actions"

vi.mock("@/lib/horizon/vollmacht/request-actions", () => ({ loadChatVollmachten: vi.fn(), requestChatVollmacht: vi.fn() }))
vi.mock("@/components/vollmacht/case-vollmacht-card", () => ({ CaseVollmachtCard: ({ caseId }: { caseId: string }) => <p>card {caseId}</p> }))
vi.mock("@/lib/i18n/language-context", async () => {
  const bg = (await import("@/messages/bg.json")).default
  return { useLanguage: () => ({ locale: "bg", t: bg }) }
})

let host: HTMLDivElement
let root: Root

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  vi.mocked(loadChatVollmachten).mockResolvedValue([])
  host = document.body.appendChild(document.createElement("div"))
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
})

const show = () => act(async () => root.render(<VollmachtStart />))

/** Types like a person does: React only sees a value set through the native setter. */
const type = (input: HTMLInputElement, value: string) => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value)
  input.dispatchEvent(new Event("input", { bubbles: true }))
}
const fill = async (office: string) => {
  const [name] = host.querySelectorAll("input")
  await act(async () => type(name, office))
  await act(async () => host.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })))
}

describe("VollmachtStart", () => {
  it.each(["Jobcenter Dortmund", "Familienkasse Nord", "AOK Beispielstadt"])("names %s and shows its card", async (office) => {
    vi.mocked(requestChatVollmacht).mockResolvedValue({ caseId: "case-9", requestId: "r", institution: office })
    await show()
    await fill(office)
    expect(host.textContent).toContain("card case-9")
    expect(requestChatVollmacht).toHaveBeenLastCalledWith({ institution: office, email: "", locale: "bg" })
    expect(host.querySelector("h3")?.textContent).toBe(office)
  })

  it("shows what was asked before, so it can be revoked later", async () => {
    vi.mocked(loadChatVollmachten).mockResolvedValue([{ caseId: "case-1", requestId: "r", institution: "Finanzamt Bonn" }])
    await show()
    expect(host.textContent).toContain("card case-1")
  })

  it("says when nothing was prepared", async () => {
    vi.mocked(requestChatVollmacht).mockResolvedValue(null)
    await show()
    await fill("Jobcenter Bonn")
    expect(host.querySelector('[role="alert"]')?.textContent).toContain("Не се подготви")
  })
})
