"use client"

import { useEffect, useRef, useState } from "react"
import { cn } from "@/lib/utils"

type Chapter = { id: string; date: string; label: string }

/**
 * Index of the history page (system_architecture.md, 29): stays under the navbar while the story
 * is on screen, marks the chapter being read and shows how much is left (`.historia-progress`).
 */
export function ChapterNav({ label, chapters }: { label: string; chapters: Chapter[] }) {
  const [active, setActive] = useState(chapters[0]?.id)
  const listRef = useRef<HTMLOListElement>(null)
  const ids = chapters.map((chapter) => chapter.id).join(" ")

  // The chapter crossing the middle of the screen is the one being read.
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) if (entry.isIntersecting) setActive(entry.target.id)
      },
      { rootMargin: "-45% 0px -50% 0px" },
    )
    for (const id of ids.split(" ")) {
      const element = document.getElementById(id)
      if (element) observer.observe(element)
    }
    return () => observer.disconnect()
  }, [ids])

  // On phones the list scrolls sideways: keep the current chapter in view (without moving the page).
  useEffect(() => {
    const list = listRef.current
    const item = list?.querySelector<HTMLElement>(`[data-chapter="${active}"]`)
    if (!list || !item || list.scrollWidth <= list.clientWidth) return
    list.scrollTo({ left: item.offsetLeft - (list.clientWidth - item.offsetWidth) / 2, behavior: "smooth" })
  }, [active])

  return (
    <nav
      aria-label={label}
      className="sticky top-16 z-40 border-b border-border/60 bg-background/90 backdrop-blur supports-[backdrop-filter]:bg-background/75"
    >
      <ol
        ref={listRef}
        className="container mx-auto flex max-w-5xl gap-1 overflow-x-auto px-4 py-2 [scrollbar-width:none] lg:px-8"
      >
        {chapters.map((chapter) => {
          const current = chapter.id === active
          return (
            <li key={chapter.id} data-chapter={chapter.id} className="shrink-0">
              <a
                href={`#${chapter.id}`}
                aria-current={current ? "location" : undefined}
                className={cn(
                  "flex flex-col rounded-lg px-3 py-1 leading-tight transition-colors",
                  current ? "bg-forest text-white" : "text-forest hover:bg-forest/10",
                )}
              >
                <span className={cn("text-[0.7rem] font-semibold", current ? "text-orange-light" : "text-orange-dark")}>
                  {chapter.date}
                </span>
                <span className="text-sm font-semibold">{chapter.label}</span>
              </a>
            </li>
          )
        })}
      </ol>
      <div aria-hidden="true" className="historia-progress absolute inset-x-0 -bottom-px h-0.5 origin-left bg-orange" />
    </nav>
  )
}
