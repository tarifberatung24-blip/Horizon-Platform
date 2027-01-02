"use client"

/** Office answers nobody has opened: the mailbox loads them, the bell and the chat list show them. */
import { useSyncExternalStore } from "react"
import type { UnreadReply } from "@/lib/horizon/inbound/unread"

const none: UnreadReply[] = []
const seen = new Set<string>()
const listeners = new Set<() => void>()
let replies = none

function publish(next: UnreadReply[]) {
  replies = next.filter((reply) => !seen.has(reply.messageId))
  listeners.forEach((listener) => listener())
}

export const setUnreadReplies = (next: UnreadReply[]) => publish(next)

/** The answer is on the screen: its mark goes at once, also if an older request still lists it. */
export function markReplySeen(messageId: string) {
  seen.add(messageId)
  publish(replies)
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

export const useUnreadReplies = () => useSyncExternalStore(subscribe, () => replies, () => none)
