import type { Corners } from "./vision"

/**
 * Pure scan-session state: the captured pages and the frame-stability tracker
 * that decides when auto-capture may fire. No DOM, no React — the same logic
 * runs in the component and in tests.
 */

export type ScanPage = {
  id: string
  /** Object URL or data URL of the processed page image. */
  dataUrl: string
  /** Quarter-turns clockwise applied to the page. */
  rotation: number
}

/**
 * The manual frame a customer drags onto the sheet when detection fails: the
 * four corners in video-pixel coordinates, top-left clockwise. Pure math so the
 * overlay, the capture crop and the tests share one implementation.
 */
export type ManualFrame = readonly [readonly [number, number], readonly [number, number], readonly [number, number], readonly [number, number]]

/**
 * A default frame covering `frac` of the video, centred, in pixels. Used when
 * detection finds no quad: the customer still gets a frame they can drag onto
 * the sheet instead of the whole frame.
 */
export function defaultManualFrame(w: number, h: number, frac = 0.8): ManualFrame {
  const iw = w * frac
  const ih = h * frac
  const x0 = (w - iw) / 2
  const y0 = (h - ih) / 2
  return [
    [x0, y0],
    [x0 + iw, y0],
    [x0 + iw, y0 + ih],
    [x0, y0 + ih],
  ]
}

/** Move one corner of the frame to (x, y), clamped inside the video. */
export function moveFrameCorner(frame: ManualFrame, index: number, x: number, y: number, w: number, h: number): ManualFrame {
  const next = frame.map((point, i) => (i === index ? ([Math.max(0, Math.min(w, x)), Math.max(0, Math.min(h, y))] as [number, number]) : point)) as unknown as ManualFrame
  // Keep the quad simple: the dragged corner must stay strictly inside the
  // bounding box of the other three corners, otherwise the quad inverts.
  const others = frame.filter((_, i) => i !== index)
  const minX = Math.min(...others.map(([px]) => px))
  const maxX = Math.max(...others.map(([px]) => px))
  const minY = Math.min(...others.map(([, py]) => py))
  const maxY = Math.max(...others.map(([, py]) => py))
  const [nx, ny] = next[index]
  if (nx <= minX || nx >= maxX || ny <= minY || ny >= maxY) return frame
  return next
}

export type SessionAction =
  | { type: "add"; page: ScanPage }
  | { type: "remove"; id: string }
  | { type: "rotate"; id: string }
  | { type: "move"; id: string; to: number }
  | { type: "clear" }

export function sessionReducer(pages: ScanPage[], action: SessionAction): ScanPage[] {
  switch (action.type) {
    case "add":
      return [...pages, action.page]
    case "remove":
      return pages.filter((page) => page.id !== action.id)
    case "rotate":
      return pages.map((page) => (page.id === action.id ? { ...page, rotation: (page.rotation + 1) % 4 } : page))
    case "move": {
      const from = pages.findIndex((page) => page.id === action.id)
      if (from < 0) return pages
      const to = Math.max(0, Math.min(pages.length - 1, action.to))
      if (from === to) return pages
      const next = pages.slice()
      const [moved] = next.splice(from, 1)
      next.splice(to, 0, moved)
      return next
    }
    case "clear":
      return []
  }
}

/** A page as it is stored on the server: identity (key) plus order and rotation. */
export type SavedScanPageRef = { position: number; rotation: number }

/**
 * What the server currently holds for one scan session, keyed by the page's
 * client-generated key (identity). Order is a column, not the key, so a reorder
 * is a cheap metadata change and never moves or renames a stored object.
 */
export type SavedPageState = Record<string, SavedScanPageRef>

export type ScanPageSyncPlan = {
  /** Pages the server does not have yet: the image must be uploaded. */
  uploads: { pageKey: string; position: number; rotation: number }[]
  /** Pages already stored whose order or rotation changed: metadata only. */
  updates: { pageKey: string; position: number; rotation: number }[]
  /** Keys the server holds but the local session no longer contains. */
  deletes: string[]
}

/**
 * The minimal work to make the server match the local pages. Pure, so the sync
 * logic is tested without a browser.
 */
export function planScanPageSync(
  pages: readonly { id: string; rotation: number }[],
  saved: SavedPageState,
): ScanPageSyncPlan {
  const uploads: ScanPageSyncPlan["uploads"] = []
  const updates: ScanPageSyncPlan["updates"] = []
  const present = new Set<string>()
  pages.forEach((page, index) => {
    present.add(page.id)
    const position = index + 1
    const current = saved[page.id]
    if (!current) uploads.push({ pageKey: page.id, position, rotation: page.rotation })
    else if (current.position !== position || current.rotation !== page.rotation) {
      updates.push({ pageKey: page.id, position, rotation: page.rotation })
    }
  })
  const deletes = Object.keys(saved).filter((pageKey) => !present.has(pageKey))
  return { uploads, updates, deletes }
}

/** Largest allowed corner movement, in pixels, between two stable frames. */
export const STABLE_CORNER_TOLERANCE_PX = 12
/** How many consecutive stable frames are required before auto-capture. */
export const STABLE_FRAMES_REQUIRED = 5

export type StabilityTracker = {
  /** Feed the current frame's detected quad (null when nothing is detected). */
  update: (corners: Corners | null, frameWidth: number) => boolean
  reset: () => void
  /**
   * Called after a capture: no further auto-capture until the sheet leaves the
   * frame or moves (a new sheet), so a still page is not captured twice.
   */
  hold: () => void
}

/**
 * Auto-capture fires only after the document has been detected and held still
 * for several frames: the quad must be present and every corner must move less
 * than the tolerance (scaled by frame width so small previews behave the same).
 */
export function createStabilityTracker(
  required = STABLE_FRAMES_REQUIRED,
  tolerance = STABLE_CORNER_TOLERANCE_PX,
): StabilityTracker {
  let previous: Corners | null = null
  let streak = 0
  let held: Corners | null = null
  return {
    update(corners, frameWidth) {
      if (!corners) {
        previous = null
        streak = 0
        held = null
        return false
      }
      const limit = (tolerance * Math.max(frameWidth, 1)) / 640
      const distance = (a: Corners, b: Corners) => {
        let moved = 0
        for (let i = 0; i < 4; i++) moved = Math.max(moved, Math.hypot(a[i][0] - b[i][0], a[i][1] - b[i][1]))
        return moved
      }
      if (held) {
        if (distance(corners, held) <= limit * 3) return false
        held = null
      }
      if (previous) {
        streak = distance(corners, previous) <= limit ? streak + 1 : 1
      } else {
        streak = 1
      }
      previous = corners
      return streak >= required
    },
    reset() {
      previous = null
      streak = 0
    },
    hold() {
      held = previous
      previous = null
      streak = 0
    },
  }
}
