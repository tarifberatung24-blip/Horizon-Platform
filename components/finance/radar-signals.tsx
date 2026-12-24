"use client"

import { useEffect, useState } from "react"
import { AlertTriangle, Info } from "lucide-react"

type Signal = { id: string; title: string; detail: string; tone: "attention" | "info" }

/**
 * The contract Radar: the signals computed from the person's contracts
 * (missing amount, unconfirmed data, a cancellation deadline or end date this
 * month). They come from `GET /api/radar`, which also records them in the
 * history. Shown only when there is something to say; a failed load stays silent
 * because the contract list itself is the primary content.
 */
export function RadarSignals({ locale, refreshKey }: { locale: "bg" | "de"; refreshKey: string }) {
  const [signals, setSignals] = useState<Signal[]>([])
  useEffect(() => {
    let cancelled = false
    fetch("/api/radar", { credentials: "same-origin" })
      .then((response) => (response.ok ? response.json() : null))
      .then((payload: { signals?: Signal[] } | null) => {
        if (!cancelled) setSignals(payload?.signals ?? [])
      })
      .catch(() => {
        if (!cancelled) setSignals([])
      })
    return () => {
      cancelled = true
    }
  }, [refreshKey])
  if (signals.length === 0) return null
  return (
    <section aria-labelledby="radar-signals-title" className="paper p-4">
      <h3 id="radar-signals-title" className="text-sm font-semibold">{locale === "de" ? "Radar: das braucht Aufmerksamkeit" : "Радар: на това да обърнеш внимание"}</h3>
      <ul className="mt-3 space-y-2">
        {signals.map((signal) => (
          <li key={signal.id} className="paper paper-inset flex items-start gap-3 p-3 text-sm">
            {signal.tone === "attention" ? <AlertTriangle className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" /> : <Info className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />}
            <span><span className="block font-semibold">{signal.title}</span><span className="block text-muted-foreground">{signal.detail}</span></span>
          </li>
        ))}
      </ul>
    </section>
  )
}
