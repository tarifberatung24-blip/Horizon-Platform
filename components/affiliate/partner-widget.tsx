"use client"

import { useEffect, useRef, useState } from "react"
import { Calculator, ExternalLink } from "lucide-react"
import { Button } from "@/components/ui/button"
import { BrandText } from "@/components/brand/horizon-wordmark"

export type PartnerWidgetCopy = { privacy: string; loadCta: string; fallbackCta: string }

/**
 * Generic partner calculator (iframe widget script of a partner program).
 *
 * Two-click pattern: nothing is requested from the partner until the visitor
 * presses the button, because the widget sets third-party cookies and a pixel.
 * The script runs at top level and looks up the container by id, so it is only
 * appended after the container is in the DOM. `attributes` are the data-*
 * attributes the partner documents (for example `data-tracking`, the sub-ID that
 * tells the partner report which HORIZON page sold).
 */
export function PartnerWidget({
  copy,
  containerId,
  src,
  attributes,
  fallbackHref,
  onLoad,
}: {
  copy: PartnerWidgetCopy
  containerId: string
  src: string
  attributes?: Record<`data-${string}`, string>
  fallbackHref?: string
  /** Called once when the visitor presses the load button (the partner script is requested then). */
  onLoad?: () => void
}) {
  const [loaded, setLoaded] = useState(false)
  const container = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!loaded || !container.current) return
    const script = document.createElement("script")
    script.src = src
    script.async = true
    container.current.after(script)
    return () => script.remove()
  }, [loaded, src])

  if (!loaded) {
    return (
      <div className="paper paper-inset flex flex-col items-start gap-4 p-6">
        <p className="text-sm leading-7 text-muted-foreground"><BrandText text={copy.privacy} /></p>
        <div className="flex flex-wrap items-center gap-3">
          <Button size="lg" onClick={() => {
              setLoaded(true)
              onLoad?.()
            }}>
            <Calculator data-icon="inline-start" />
            <BrandText text={copy.loadCta} />
          </Button>
          {fallbackHref && (
            <a
              href={fallbackHref}
              rel="sponsored noopener"
              target="_blank"
              className="inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline"
            >
              <BrandText text={copy.fallbackCta} />
              <ExternalLink className="size-4" aria-hidden="true" />
            </a>
          )}
        </div>
      </div>
    )
  }

  return <div ref={container} id={containerId} {...attributes} style={{ width: "100%" }} />
}
