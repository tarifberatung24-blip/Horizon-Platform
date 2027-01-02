import { letterStamp, type LetterCheck } from "@/lib/letters/redhead"
import { cn } from "@/lib/utils"

/** RedHead's stamp under an explained letter. Pressing it shows where the letter says what was confirmed. */
export function RedheadStamp({ check, locale, className }: { check: LetterCheck | undefined; locale: "bg" | "de"; className?: string }) {
  const stamp = letterStamp(check, locale)
  if (!stamp) return null
  const base = cn("text-xs break-words text-[color:var(--text-muted)]", className)
  if (!check?.found?.length) return <p className={base}>{stamp}</p>
  return (
    <details className={base}>
      <summary className="min-h-11 cursor-pointer content-center underline decoration-dotted underline-offset-2">{stamp}</summary>
      <ul className="mt-1 space-y-2">
        {check.found.map((item) => (
          <li key={item.value}>
            <span className="font-semibold text-[color:var(--text)]">{item.value}</span>
            <blockquote lang="de" className="border-l-2 border-[color:var(--glass-border)] pl-2">{item.quote}</blockquote>
          </li>
        ))}
      </ul>
    </details>
  )
}
