"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import type { SceneHandle } from "./stage"

/**
 * Starts a 3D scene shortly before it scrolls into view, so three.js is not part of the first load.
 * `flat` means the device cannot show it (no WebGL, or the code did not load): show plain HTML then.
 * `start` must be stable (`useCallback`): a new function restarts the scene.
 */
export function useScene<Handle extends SceneHandle>(start: (box: HTMLElement) => Promise<Handle>) {
  const box = useRef<HTMLDivElement>(null)
  const scene = useRef<Handle | null>(null)
  const [status, setStatus] = useState<"waiting" | "ready" | "flat">("waiting")
  const [running, setRunning] = useState(true)

  useEffect(() => {
    const element = box.current
    if (!element) return
    let gone = false
    const near = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return
        near.disconnect()
        start(element)
          .then((handle) => {
            if (gone) return handle.dispose()
            scene.current = handle
            setRunning(handle.running)
            setStatus("ready")
          })
          .catch(() => {
            if (!gone) setStatus("flat")
          })
      },
      { rootMargin: "800px 0px" },
    )
    near.observe(element)
    return () => {
      gone = true
      near.disconnect()
      scene.current?.dispose()
      scene.current = null
    }
  }, [start])

  const toggleRunning = useCallback(() => {
    scene.current?.setRunning(!running)
    setRunning(!running)
  }, [running])

  return { box, scene, status, running, toggleRunning }
}
