"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Check } from "lucide-react"
import styles from "./control-tower.module.css"

type Decision = "approve" | "reject"

type Labels = { approve: string; reject: string; working: string; failed: string; signIn: string; alreadyDecided: string }

/**
 * Approve or reject an agent run that waits for a human decision. Calls the same
 * endpoint the business workspace uses (`POST /api/horizon/agent-runs/[id]/decision`
 * with `{ decision }`) and refreshes the server-rendered tower afterwards, so the
 * run leaves the approval list. The approval boundary stays on the server.
 */
export function RunDecisionButtons({ runId, labels }: { runId: string; labels: Labels }) {
  const router = useRouter()
  const [busy, setBusy] = useState<Decision | null>(null)
  const [failed, setFailed] = useState<string | null>(null)

  async function decide(decision: Decision) {
    setBusy(decision)
    setFailed(null)
    try {
      const response = await fetch(`/api/horizon/agent-runs/${encodeURIComponent(runId)}/decision`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision }),
      })
      if (response.status === 404 || response.status === 409) {
        // The run is gone or already decided: say so and refresh so it leaves the list.
        setFailed(labels.alreadyDecided)
        router.refresh()
        return
      }
      if (response.status === 401) {
        setFailed(labels.signIn)
        return
      }
      if (!response.ok) throw new Error("DECISION_FAILED")
      router.refresh()
    } catch {
      setFailed(labels.failed)
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex flex-wrap gap-2">
        <button type="button" className={styles.btn} disabled={busy !== null} onClick={() => decide("approve")}>
          <Check className="size-4" aria-hidden="true" />
          {busy === "approve" ? labels.working : labels.approve}
        </button>
        <button type="button" className={styles.btnGhost} disabled={busy !== null} onClick={() => decide("reject")}>
          {busy === "reject" ? labels.working : labels.reject}
        </button>
      </div>
      {failed ? <p role="alert" className={`text-xs font-semibold ${styles.error}`}>{failed}</p> : null}
    </div>
  )
}
