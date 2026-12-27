import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

const read = (file: string) => readFileSync(join(process.cwd(), file), "utf8")

describe("dashboard overview dark-theme contrast", () => {
  it("draws the documents list and card headers from workspace tokens, not light-only slate", () => {
    const dashboard = read("components/dashboard/vzg-dashboard.tsx")
    expect(dashboard).toContain('surface="glass"')
    expect(dashboard).not.toMatch(/hover:bg-white\/40|border-white\/40|text-white\/[78]0/)

    const desk = read("components/ui/desk.tsx")
    expect(desk).toMatch(/glass \? "text-\[color:var\(--text\)\]" : "text-slate-900"/)
    expect(desk).not.toContain("text-slate-400")
  })

  it("keeps captions on the muted token instead of slate-400", () => {
    for (const file of ["components/dashboard/your-value-card.tsx", "components/dashboard/dashboard-more.tsx"]) {
      expect(read(file), file).not.toContain("text-slate-400")
    }
    expect(read("components/dashboard/dashboard-more.tsx")).toContain("text-[color:var(--text-muted)]")
  })
})
