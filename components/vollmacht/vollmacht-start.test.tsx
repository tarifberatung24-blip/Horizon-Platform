// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { VollmachtStart } from "./vollmacht-start"
import { loadChatVollmachten, requestChatVollmacht } from "@/lib/horizon/vollmacht/request-actions"

vi.mock("@/lib/horizon/vollmacht/request-actions", () => ({ loadChatVollmachten: vi.fn(), requestChatVollmacht: vi.fn() }))
vi.mock("@/components/vollmacht/case-vollmacht-card", () => ({ CaseVollmachtCard: ({ caseId }: { caseId: string }) => <p>card {caseId}</p> }))
vi.mock("@/lib/i18n/language-context", async () => {
  const bg = (await import("@/messages/bg.json")).default
  return { useLanguage: () => ({ locale: "bg", t: bg }) }
})

beforeEach(() => {
  vi.mocked(loadChatVollmachten).mockResolvedValue([])
})
afterEach(cleanup)

const fill = (office: string, mail = "") => {
  fireEvent.change(screen.getByLabelText("Към коя служба?"), { target: { value: office } })
  fireEvent.change(screen.getByLabelText("Имейл на службата (ако го знаеш)"), { target: { value: mail } })
  fireEvent.click(screen.getByRole("button", { name: "Подготви пълномощно" }))
}

describe("VollmachtStart", () => {
  it.each(["Jobcenter Dortmund", "Familienkasse Nord", "AOK Beispielstadt"])("names %s and shows its card", async (office) => {
    vi.mocked(requestChatVollmacht).mockResolvedValue({ caseId: "case-9", requestId: "r", institution: office })
    render(<VollmachtStart />)
    fill(office)
    await waitFor(() => expect(screen.getByText("card case-9")).toBeTruthy())
    expect(requestChatVollmacht).toHaveBeenCalledWith({ institution: office, email: "", locale: "bg" })
    expect(screen.getByRole("heading", { name: office })).toBeTruthy()
  })

  it("shows what was asked before, so it can be revoked later", async () => {
    vi.mocked(loadChatVollmachten).mockResolvedValue([{ caseId: "case-1", requestId: "r", institution: "Finanzamt Bonn" }])
    render(<VollmachtStart />)
    await waitFor(() => expect(screen.getByText("card case-1")).toBeTruthy())
  })

  it("says when nothing was prepared", async () => {
    vi.mocked(requestChatVollmacht).mockResolvedValue(null)
    render(<VollmachtStart />)
    fill("Jobcenter Bonn")
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("Не се подготви"))
  })
})
