"use client"

import { useEffect, useRef, useState } from "react"
import { Headphones, VolumeX } from "lucide-react"
import { PillButton } from "@/components/ui/desk"
import { useLanguage } from "@/lib/i18n/language-context"

const POLL_MS = 1000
type Heard = "waiting" | "live" | "refused" | "failed"

/** Listen to the call while it runs. The sound starts only after the office agreed. */
export function LiveSound({ caseId, callId }: { caseId: string; callId: string }) {
  const copy = useLanguage().t.phoneCall
  // Made on the tap: a browser starts sound only from a press.
  const [audio, setAudio] = useState<AudioContext | null>(null)
  const [heard, setHeard] = useState<Heard>("waiting")
  const playAt = useRef(0)

  useEffect(() => {
    if (!audio) return
    let timer: ReturnType<typeof setTimeout> | undefined
    let active = true
    let from: string | null = null
    playAt.current = 0
    const look = async () => {
      const answer = await fetch(`/api/horizon/cases/${caseId}/calls/${callId}/live${from === null ? "" : `?from=${from}`}`).catch(() => null)
      if (!active) return
      if (answer?.status === 403) return setHeard("refused")
      if (answer?.status === 200) {
        from = answer.headers.get("X-Next-Frame")
        playAt.current = play(audio, await answer.arrayBuffer(), playAt.current)
        if (!active) return
        setHeard("live")
      } else setHeard(answer?.status === 202 ? "waiting" : "failed")
      timer = setTimeout(look, POLL_MS)
    }
    void look()
    return () => {
      active = false
      clearTimeout(timer)
      void audio.close()
    }
  }, [audio, caseId, callId])

  return (
    <div className="space-y-1">
      <PillButton
        variant="glass"
        icon={audio ? VolumeX : Headphones}
        aria-pressed={audio !== null}
        onClick={() => {
          setHeard("waiting")
          setAudio(audio ? null : new AudioContext())
        }}
        className="w-full sm:w-auto"
      >
        {audio ? copy.listenStop : copy.listen}
      </PillButton>
      {audio && heard !== "live" ? <p role="status" className="text-xs text-[color:var(--text-muted)]">{copy.listenStates[heard]}</p> : null}
    </div>
  )
}

/** 16-bit sound at 8000 Hz, tripled to 24000 Hz because Safari makes no 8000 Hz buffers. Returns when the next piece starts. */
function play(audio: AudioContext, sound: ArrayBuffer, at: number): number {
  const samples = new Int16Array(sound, 0, sound.byteLength >> 1)
  if (!samples.length) return at
  const buffer = audio.createBuffer(1, samples.length * 3, 24000)
  const out = buffer.getChannelData(0)
  for (let i = 0; i < out.length; i++) out[i] = samples[Math.floor(i / 3)] / 32768
  const source = audio.createBufferSource()
  source.buffer = buffer
  source.connect(audio.destination)
  // Fallen behind by more than a moment: jump back to now instead of drifting.
  const start = at > audio.currentTime && at < audio.currentTime + 4 ? at : audio.currentTime + 0.1
  source.start(start)
  return start + buffer.duration
}
