import { readFileSync } from "node:fs"
import { join } from "node:path"
import { renderToStaticMarkup } from "react-dom/server"
import { ThemeProvider } from "next-themes"
import { describe, expect, it, vi } from "vitest"

import { ShellThemeToggle } from "./workspace-shell"
import { LanguageProvider } from "@/lib/i18n/language-context"

vi.mock("next/navigation", () => ({
  usePathname: () => "/bg/profil",
  useSearchParams: () => new URLSearchParams(),
}))

function render(locale: "bg" | "de") {
  return renderToStaticMarkup(
    <ThemeProvider attribute="class">
      <LanguageProvider initialLocale={locale}>
        <ShellThemeToggle />
      </LanguageProvider>
    </ThemeProvider>,
  )
}

const root = process.cwd()
const shellSource = readFileSync(join(root, "components/finance/workspace-shell.tsx"), "utf8")
const css = readFileSync(join(root, "app/globals.css"), "utf8")

describe("workspace shell theme toggle", () => {
  it("renders one labelled toggle in Bulgarian and German", () => {
    const bg = render("bg")
    expect(bg.match(/class="shell-theme-toggle/g)).toHaveLength(1)
    expect(bg).toContain('aria-label="Тъмна тема"')
    expect(bg).toContain('title="Тъмна тема"')
    expect(render("de")).toContain('aria-label="Dunkles Design"')
  })

  it("mounts it exactly once in the shell header, next to the help menu", () => {
    expect(shellSource.match(/<ShellThemeToggle \/>/g)).toHaveLength(1)
    expect(shellSource).toMatch(/headerActions=\{[\s\S]*<ShellThemeToggle \/>[\s\S]*<HelpMenu \/>/)
  })

  it("hides the shell toggle on stage pages that bring their own", () => {
    expect(css).toMatch(/\.horizon-light:has\(\.stage\) \.shell-theme-toggle\s*\{\s*display:\s*none/)
  })
})
