"use client"

import { useRef, type ReactNode } from "react"
import { Camera, FileText } from "lucide-react"

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useLanguage } from "@/lib/i18n/language-context"
import { cameraSupport } from "@/lib/scanner/camera"

const FILE_ACCEPT = "application/pdf,image/jpeg,image/png"
// Image-only, so Android Chrome opens the rear camera instead of a file chooser.
const CAMERA_ACCEPT = "image/jpeg,image/png"

/**
 * The one way to hand HORIZON a letter or document: a single button with two choices, camera or
 * file. The kind of document is recognised after the upload, so there is no separate button per
 * kind. Use it instead of adding another upload button; the wording lives in `uploadEntry`.
 *
 * `onScan` opens the live scanner (edge detection, straightening). Without a camera API in the
 * browser the phone's own camera is used and its photo arrives through `onFile`.
 */
export function UploadEntry({
  className,
  disabled = false,
  onFile,
  onScan,
  children,
}: {
  className: string
  disabled?: boolean
  onFile: (file: File) => void
  onScan: () => void
  children: ReactNode
}) {
  const { t } = useLanguage()
  const copy = t.uploadEntry
  const cameraInput = useRef<HTMLInputElement | null>(null)
  const fileInput = useRef<HTMLInputElement | null>(null)

  const input = (kind: "camera" | "file") => (
    <input
      ref={kind === "camera" ? cameraInput : fileInput}
      data-upload={kind}
      className="sr-only"
      type="file"
      accept={kind === "camera" ? CAMERA_ACCEPT : FILE_ACCEPT}
      {...(kind === "camera" ? { capture: "environment" as const } : {})}
      tabIndex={-1}
      aria-hidden="true"
      disabled={disabled}
      onChange={(event) => {
        const file = event.target.files?.[0]
        event.target.value = ""
        if (file) onFile(file)
      }}
    />
  )

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger type="button" className={className} disabled={disabled} aria-label={copy.label} title={copy.label}>
          {children}
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-auto min-w-56">
          <DropdownMenuItem
            className="min-h-12 cursor-pointer gap-3 px-3 text-base"
            onClick={() => {
              if (cameraSupport() === null) onScan()
              else cameraInput.current?.click()
            }}
          >
            <Camera className="size-5" aria-hidden="true" />
            {copy.camera}
          </DropdownMenuItem>
          <DropdownMenuItem className="min-h-12 cursor-pointer gap-3 px-3 text-base" onClick={() => fileInput.current?.click()}>
            <FileText className="size-5" aria-hidden="true" />
            {copy.file}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {input("camera")}
      {input("file")}
    </>
  )
}
