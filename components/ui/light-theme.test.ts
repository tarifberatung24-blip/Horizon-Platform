import fs from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

/**
 * Contract test for the light theme foundation.
 *
 * Part 2 redesigns the pages against these tokens, so the token names, the shell
 * copy in both locales and the "no animation dependency" rule must not drift
 * silently.
 */
const root = process.cwd()
const read = (file: string) => fs.readFileSync(path.join(root, file), "utf8")

type Catalog = { appShell?: Record<string, unknown> }

const SHELL_KEYS = ["navigation", "search", "notifications", "openNavigation"] as const

describe("light theme foundation", () => {
  const css = read(path.join("app", "globals.css"))

  it("declares every light theme token inside the scoped block", () => {
    expect(css).toContain(".horizon-light {")
    for (const token of [
      "--bg-gradient:",
      "--glass:",
      "--glass-border:",
      "--accent:",
      "--accent-soft:",
      "--text:",
      "--text-muted:",
      "--radius:",
      "--shadow:",
    ]) {
      expect(css).toContain(token)
    }
    // Light theme is black and white (owner, 2026-12-23): no blush or maroon.
    expect(css.toLowerCase()).toContain("--accent: #111111")
    expect(css.toLowerCase()).not.toContain("#f2e3db")
    expect(css.toLowerCase()).not.toContain("#6e2b2d")
    expect(read(path.join("components", "ui", "desk.tsx"))).toContain("backdrop-blur-[20px]")
  })

  it("has the shell copy in both message catalogs", () => {
    const de = JSON.parse(read(path.join("messages", "de.json"))) as Catalog
    const bg = JSON.parse(read(path.join("messages", "bg.json"))) as Catalog

    for (const key of SHELL_KEYS) {
      const deValue = de.appShell?.[key]
      const bgValue = bg.appShell?.[key]
      expect(typeof deValue, `de.appShell.${key}`).toBe("string")
      expect(typeof bgValue, `bg.appShell.${key}`).toBe("string")
      expect((deValue as string).trim().length, `de.appShell.${key}`).toBeGreaterThan(0)
      expect((bgValue as string).trim().length, `bg.appShell.${key}`).toBeGreaterThan(0)
    }
  })

  it("uses CSS transitions instead of an animation dependency", () => {
    for (const file of [path.join("components", "ui", "desk.tsx"), path.join("components", "ui", "app-shell.tsx")]) {
      expect(read(file)).not.toContain("framer-motion")
    }
  })
})

describe("phone workspace palette", () => {
  it("forces the dark palette on phones only in the dark theme", () => {
    const css = fs.readFileSync(path.join(process.cwd(), "app", "globals.css"), "utf8")
    const start = css.indexOf("/* Mobile HORIZON workspace")
    const block = css.slice(start, css.indexOf(".mobile-workspace-sheet {\n    background", start))
    expect(block).toContain(".dark .kintex-workspace {")
    // Radius-only rules may stay unscoped; anything that sets the dark scheme must not.
    expect(block).not.toMatch(/^ {2}\.kintex-workspace[^{]*\{\s*color-scheme: dark/m)
  })
})
