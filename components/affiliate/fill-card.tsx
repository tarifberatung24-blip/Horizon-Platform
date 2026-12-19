"use client"

import { useState } from "react"
import { Check, Copy } from "lucide-react"
import { fillCardCopy } from "@/components/affiliate/partner-offers-content"
import type { FillRow } from "@/lib/affiliate/fill-card"
import type { Locale } from "@/lib/i18n/dictionaries"
import { cn } from "@/lib/utils"

/**
 * The scanned values in the order of the partner calculator, each with a copy
 * button. `glass` matches the chat / workspace panes; `paper` matches the public
 * landing pages. Empty or doubtful values are marked with text, not colour alone.
 */
export function FillCard({
  rows,
  locale,
  variant = "paper",
}: {
  rows: readonly FillRow[]
  locale: Locale
  variant?: "glass" | "paper"
}) {
  const copy = fillCardCopy[locale]
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const glass = variant === "glass"

  async function copyValue(row: FillRow) {
    if (!row.value) return
    try {
      await navigator.clipboard.writeText(row.value)
      setCopiedKey(row.key)
      setTimeout(() => setCopiedKey((current) => (current === row.key ? null : current)), 1800)
    } catch {
      // Clipboard can be blocked; the value stays visible and selectable.
    }
  }

  return (
    <section aria-label={copy.title} className="flex flex-col gap-3">
      <div>
        <h3 className={cn("text-sm font-semibold", glass ? "text-[color:var(--text)]" : "text-foreground")}>{copy.title}</h3>
        <p className={cn("mt-1 text-xs leading-6", glass ? "text-[color:var(--text-muted)]" : "text-muted-foreground")}>{copy.intro}</p>
      </div>
      <ol className="flex flex-col gap-2">
        {rows.map((row, index) => (
          <li
            key={row.key}
            className={cn(
              "flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border p-3",
              glass ? "border-white/60 bg-white/50" : "border-border bg-background/40",
            )}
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
              <p className={cn("text-sm font-semibold", glass ? "text-[color:var(--text)]" : "text-foreground")}>{row.labelDe}</p>
              <p className={cn("text-xs leading-5", glass ? "text-[color:var(--text-muted)]" : "text-muted-foreground")}>{row.labelBg}</p>
            </div>
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              {row.value ? (
                <span className={cn("break-all font-mono text-sm tabular-nums", glass ? "text-[color:var(--text)]" : "text-foreground")}>{row.value}</span>
              ) : (
                <span className={cn("text-xs", glass ? "text-[color:var(--text-muted)]" : "text-muted-foreground")}>{copy.missing}</span>
              )}
              {row.needsCheck ? (
                <span
                  className={cn(
                    "rounded-full border px-2 py-0.5 text-xs font-semibold",
                    glass ? "border-[var(--accent)]/40 text-[color:var(--accent)]" : "border-primary/40 text-primary",
                  )}
                >
                  {copy.check}
                </span>
              ) : null}
              <button
                type="button"
                onClick={() => void copyValue(row)}
                disabled={!row.value}
                className={cn(
                  "inline-flex min-h-11 items-center gap-1.5 rounded-full border px-4 text-xs font-semibold transition-colors",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:pointer-events-none disabled:opacity-40",
                  glass
                    ? "border-white/60 bg-white/60 text-[color:var(--text)] hover:bg-white/80"
                    : "border-border text-foreground hover:bg-muted",
                )}
              >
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
