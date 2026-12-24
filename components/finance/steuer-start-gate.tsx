"use client"

import { Suspense, type ReactNode } from "react"
import { useSearchParams } from "next/navigation"
import { GuidedWizard } from "@/components/finance/guided-wizard"

function Gate({ children }: { children: ReactNode }) {
  const params = useSearchParams()
  return params.get("start") === "1" ? <GuidedWizard kind="steuer" /> : <>{children}</>
}

/**
 * The tax photo wizard lives on /steuer?start=1. The page is rendered through the
 * statically generated locale route (no searchParams prop) and a new path would
 * need proxy.ts, so the switch is made in the browser.
 */
export function SteuerStartGate({ children }: { children: ReactNode }) {
  return <Suspense fallback={null}><Gate>{children}</Gate></Suspense>
}
