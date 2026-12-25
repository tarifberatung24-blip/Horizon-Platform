import type { ReactNode } from "react"

/** Shows **word** as bold text instead of two pairs of stars; nothing else is interpreted. */
export function renderBold(text: string): ReactNode[] {
  return text.split(/\*\*([^*\n]+)\*\*/g).map((part, index) => (index % 2 === 1 ? <strong key={index}>{part}</strong> : part))
}
