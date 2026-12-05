"use client"

import type { ReactNode } from "react"
import { OPEN_CHAT_EVENT } from "@/lib/chat/open-chat"
import { cn } from "@/lib/utils"

/** Opens the chat window already on the page, without leaving it. */
export function OpenChatButton({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(OPEN_CHAT_EVENT))}
      className={cn(className)}
    >
      {children}
    </button>
  )
}
