"use client"

import Link from "next/link"
import { useRef, useState } from "react"
import { Camera } from "lucide-react"
import { Button } from "@/components/ui/button"
import { BrandText } from "@/components/brand/horizon-wordmark"
import { FillCard } from "@/components/affiliate/fill-card"
import { fieldGlossary } from "@/components/affiliate/insurance-content"
import { fillCardCopy } from "@/components/affiliate/partner-offers-content"
import { buildFillCard, hasFillValues, type FillProduct, type FillRow } from "@/lib/affiliate/fill-card"
import type { Locale } from "@/lib/i18n/dictionaries"
import { localizedPath } from "@/lib/i18n/routing"
import { analysePage, mergeFieldPages, ScanAnalyseError } from "@/lib/scanner/extract-client"

type ScanState =
  | { phase: "idle" }
  | { phase: "scanning" }
  | { phase: "done"; rows: FillRow[]; found: boolean }
  | { phase: "error"; login: boolean }

/**
 * Preparation block above a partner calculator: the field glossary and a scan
 * button that turns a photo/PDF into a fill card. Scanning reuses the existing
 * authenticated OCR endpoint (local Tesseract, nothing stored, no LLM).
 */
export function FillPrep({ product, locale }: { product: FillProduct; locale: Locale }) {
  const copy = fillCardCopy[locale]
  const glossary = fieldGlossary[product === "kfz" ? "kfz" : "energy"][locale]
  const input = useRef<HTMLInputElement>(null)
  const [state, setState] = useState<ScanState>({ phase: "idle" })

  async function onFiles(list: FileList | null) {
    const files = Array.from(list ?? []).filter((file) => file.size > 0).slice(0, 3)
    if (files.length === 0) return
    setState({ phase: "scanning" })
    try {
      const perFile = []
      for (const file of files) perFile.push((await analysePage(file)).fields)
      const rows = buildFillCard(product, mergeFieldPages(perFile))
      setState({ phase: "done", rows, found: hasFillValues(rows) })
    } catch (error) {
      setState({ phase: "error", login: error instanceof ScanAnalyseError && error.code === "AUTHENTICATION_REQUIRED" })
    } finally {
      if (input.current) input.current.value = ""
    }
  }

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <aside className="paper paper-inset p-6" aria-labelledby={`glossary-${product}`}>
        <h2 id={`glossary-${product}`} className="text-sm font-semibold text-foreground">{glossary.title}</h2>
        <dl className="mt-4 flex flex-col gap-4">
          {glossary.entries.map((entry) => (
            <div key={entry.term}>
              <dt className="text-sm font-semibold text-foreground">{entry.term}</dt>
              <dd className="mt-1 text-sm leading-6 text-muted-foreground">{entry.meaning}</dd>
              <dd className="text-xs leading-6 text-muted-foreground">{entry.where}</dd>
            </div>
          ))}
        </dl>
      </aside>

      <div className="paper paper-inset flex flex-col gap-4 p-6">
        <div>
          <h2 className="text-sm font-semibold text-foreground"><BrandText text={copy.scanTitle} /></h2>
          <p className="mt-1 text-xs leading-6 text-muted-foreground">{copy.scanHint}</p>
        </div>
        <input
          ref={input}
          type="file"
          accept="image/*,application/pdf"
          multiple
          className="sr-only"
          aria-label={copy.scanCta}
          onChange={(event) => void onFiles(event.target.files)}
        />
        <div>
          <Button size="lg" onClick={() => input.current?.click()} disabled={state.phase === "scanning"}>
            <Camera data-icon="inline-start" />
            {copy.scanCta}
          </Button>
        </div>
        {state.phase === "scanning" ? <p role="status" className="text-sm text-muted-foreground">{copy.scanning}</p> : null}
        {state.phase === "error" ? (
          <p role="alert" className="text-sm text-foreground">
            {state.login ? copy.scanLogin : copy.scanFailed}{" "}
            {state.login ? (
              <Link href={localizedPath("/auth/login", locale)} className="font-semibold text-primary hover:underline">{copy.scanLoginCta}</Link>
            ) : null}
          </p>
        ) : null}
        {state.phase === "done" && !state.found ? <p role="status" className="text-sm text-muted-foreground">{copy.scanNothing}</p> : null}
        {state.phase === "done" && state.found ? <FillCard rows={state.rows} locale={locale} variant="paper" /> : null}
      </div>
    </div>
  )
}
