"use client"

import { PartnerWidget, type PartnerWidgetCopy } from "@/components/affiliate/partner-widget"

const WIDGET_SRC = "https://form.partner-versicherung.de/widgets/203170/tcpp-iframe-kfz/kfz-iframe.js"

/**
 * Partner Kfz calculator (partner-versicherung.de, routed to CHECK24; Tarifcheck
 * program id 203170). A thin wrapper over `PartnerWidget`: the script and the
 * `tcpp-iframe-kfz` container id are fixed here, the page only supplies the
 * sub-ID (`data-tracking`).
 */
export function KfzPartnerWidget({
  copy,
  tracking,
  fallbackHref,
  onLoad,
}: {
  copy: PartnerWidgetCopy
  tracking: string
  fallbackHref?: string
  onLoad?: () => void
}) {
  return (
    <PartnerWidget
      copy={copy}
      containerId="tcpp-iframe-kfz"
      src={WIDGET_SRC}
      attributes={{ "data-style": "custom_blue", "data-tracking": tracking }}
      fallbackHref={fallbackHref}
      onLoad={onLoad}
    />
  )
}
