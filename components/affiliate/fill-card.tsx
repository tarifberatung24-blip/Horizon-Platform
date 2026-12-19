"use client"

import { useState } from "react"
import { Check, Copy } from "lucide-react"
import { fillCardCopy } from "@/components/affiliate/partner-offers-content"
import { fillCardCopyText, type FillProduct, type FillRow } from "@/lib/affiliate/fill-card"
import { trackFunnel } from "@/lib/affiliate/funnel"
import type { Locale } from "@/lib/i18n/dictionaries"
import { cn } from "@/lib/utils"

/**
 * The scanned values in the order of the partner calculator. Every value can be
 * corrected before it is copied (a corrected value no longer needs checking), and
 * "copy all" puts every filled value on the clipboard at once. `glass` matches
 * the chat / workspace panes; `paper` matches the public landing pages. Empty or
 * doubtful values are marked with text, not colour alone.
 */
export function FillCard({
  rows,
  product,
  locale,
  variant = "paper",
}: {
  rows: readonly FillRow[]
  product: FillProduct
  locale: Locale
  variant?: "glass" | "paper"
}) {
  const copy = fillCardCopy[locale]
  const glass = variant === "glass"
  const [edits, setEdits] = useState<Record<string, string>>({})
  const [copiedKey, setCopiedKey] = useState<string | null>(null)

  const current = rows.map((row) => {
    const edited = edits[row.key]
    if (edited === undefined) return row
    const value = edited.trim() === "" ? null : edited.trim()
    return { ...row, value, needsCheck: value === null }
  })

  async function write(text: string, key: string) {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedKey(key)
      setTimeout(() => setCopiedKey((existing) => (existing === key ? null : existing)), 1800)
      return true
    } catch {
      // Clipboard can be blocked; the value stays visible and selectable.
      return false
    }
  }

  async function copyValue(row: FillRow) {
    if (row.value && (await write(row.value, row.key))) trackFunnel("copy", product, locale)
  }

  async function copyAll() {
    const text = fillCardCopyText(current)
    if (text && (await write(text, "__all"))) trackFunnel("copy_all", product, locale)
  }

  const text = glass ? "text-[color:var(--text)]" : "text-foreground"
  const muted = glass ? "text-[color:var(--text-muted)]" : "text-muted-foreground"
  const accent = glass ? "border-[var(--accent)]/40 text-[color:var(--accent)]" : "border-primary/40 text-primary"
  const button = cn(
    "inline-flex min-h-11 items-center gap-1.5 rounded-full border px-4 text-xs font-semibold transition-colors",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:pointer-events-none disabled:opacity-40",
    glass ? "border-white/60 bg-white/60 text-[color:var(--text)] hover:bg-white/80" : "border-border text-foreground hover:bg-muted",
  )

  return (
    <section aria-label={copy.title} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-56">
          <h3 className={cn("text-sm font-semibold", text)}>{copy.title}</h3>
          <p className={cn("mt-1 text-xs leading-6", muted)}>{copy.intro}</p>
        </div>
        <button type="button" onClick={() => void copyAll()} disabled={!fillCardCopyText(current)} className={button}>
          {copiedKey === "__all" ? <Check className="size-3.5" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
          {copiedKey === "__all" ? copy.copiedAll : copy.copyAll}
        </button>
      </div>
      <ol className="flex flex-col gap-2">
        {current.map((row, index) => (
          <li
            key={row.key}
            className={cn("flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border p-3", glass ? "border-white/60 bg-white/50" : "border-border bg-background/40")}
          >
            <span
              className={cn(
                "flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums",
                glass ? "bg-[var(--accent)]/15 text-[color:var(--accent)]" : "bg-primary/15 text-primary",
              )}
              aria-hidden="true"
            >
              {index + 1}
            </span>
            <div className="min-w-0 flex-1 basis-48">
              <label htmlFor={`fill-${product}-${row.key}`} className={cn("block text-sm font-semibold", text)}>
                {row.labelDe}
              </label>
              <p className={cn("text-xs leading-5", muted)}>{row.labelBg}</p>
            </div>
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <input
                id={`fill-${product}-${row.key}`}
                type="text"
                value={row.value ?? ""}
                placeholder={copy.missing}
                aria-label={`${row.labelDe}: ${copy.edit}`}
                onChange={(event) => setEdits((existing) => ({ ...existing, [row.key]: event.target.value }))}
                className={cn(
                  "min-h-11 w-44 max-w-full rounded-xl border px-3 font-mono text-sm tabular-nums placeholder:font-sans placeholder:text-xs",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                  glass ? "border-white/60 bg-white/60 text-[color:var(--text)]" : "border-border bg-background text-foreground",
                )}
              />
              {row.needsCheck ? <span className={cn("rounded-full border px-2 py-0.5 text-xs font-semibold", accent)}>{copy.check}</span> : null}
              <button type="button" onClick={() => void copyValue(row)} disabled={!row.value} className={button}>
                {copiedKey === row.key ? <Check className="size-3.5" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
                {copiedKey === row.key ? copy.copied : copy.copy}
              </button>
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}
