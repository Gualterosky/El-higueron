"use client"

import { useEffect, useRef, useState, useSyncExternalStore } from "react"
import Image from "next/image"
import { Volume2, VolumeX } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { nightGuideAction, photoAction, type PhotoView } from "@/lib/clima/beta-actions"
import type { GaqueDay, NightStep } from "@/lib/clima/gaque-view"
import { cn } from "@/lib/utils"
import { Choice, FOCUS, MoonDrawing, PRIMARY, Tool } from "./beta-parts"
import { GaqueStatus, useGaque } from "./gaque-parts"

/** Always the same stars: only background, not a star map. */
const STARS = Array.from({ length: 46 }, (_, index) => ({
  x: (index * 61.8 + 7) % 100,
  y: (index * 37.3 + 11) % 84,
  size: 1 + (index % 3) * 0.6,
}))

const LIGHT = {
  normal: { box: "bg-[#0f2418] text-[#f4f1e8]", soft: "text-[#cdd8c8]", button: "border-[#5f7f6b]", sky: "#0b1b12", ink: "#f6ecd2", line: "#284634" },
  // Red keeps the eyes used to the dark; that is why nothing here is white.
  red: { box: "bg-[#150303] text-[#ff7a6b]", soft: "text-[#ff7a6b]", button: "border-[#a13a2e]", sky: "#0c0101", ink: "#ff7a6b", line: "#4a1410" },
} as const

/** `date` is for a page that already has its own way of choosing the day. */
export function GaqueNight({ days, date: fixedDate }: { days: GaqueDay[]; date?: string }) {
  const t = useTranslations("Panel.beta.guide")
  const locale = useLocale()
  const [ownDate, setDate] = useState(days[0].date)
  const date = fixedDate ?? ownDate
  // The step belongs to its night: another night starts from the beginning.
  const [place, setPlace] = useState({ date, position: 0 })
  const position = place.date === date ? place.position : 0
  const [red, setRed] = useState(false)
  const [texts, setTexts] = useState<Record<string, string[]>>({})
  const gaque = useGaque<string[]>()
  const voice = useVoice(locale)

  const day = days.find((item) => item.date === date) ?? days[0]
  const step = day.steps[position]
  const text = texts[date]?.[position] ?? step.text
  const look = red ? LIGHT.red : LIGHT.normal
  const button = cn("inline-flex min-h-12 items-center justify-center gap-2 rounded-lg border-2 px-5 font-semibold disabled:opacity-45", look.button, FOCUS, "focus-visible:ring-offset-0")

  function go(next: number) {
    voice.stop()
    setPlace({ date, position: next })
  }

  async function improve() {
    const asked = date
    const data = await gaque.run(() => nightGuideAction(locale, asked))
    if (data) setTexts((current) => ({ ...current, [asked]: data }))
  }

  return (
    <Tool title={t("title")} text={t("text")}>
      {!fixedDate && (
        <div className="flex flex-wrap gap-2.5">
          {days.map((item) => (
            <Choice
              key={item.date}
              active={item.date === date}
              onClick={() => {
                voice.stop()
                setDate(item.date)
              }}
            >
              {item.short}
            </Choice>
          ))}
        </div>
      )}

      <div className={cn("max-w-3xl rounded-2xl p-5 sm:p-8", look.box)}>
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <p className={look.soft}>{t("nightOf", { day: day.long })}</p>
          <button type="button" aria-pressed={red} onClick={() => setRed(!red)} className={button}>{t(red ? "normalLight" : "redLight")}</button>
        </div>
        <SkyDrawing step={step} day={day} look={look} />
        <p className={cn("mt-3 text-center", look.soft)}>{step.direction}</p>
        <div aria-live="polite" className="mt-5 min-h-44">
          <p className={cn("tabular-nums", look.soft)}>{step.time} · {t("position", { current: position + 1, total: day.steps.length })}</p>
          <h4 className="mt-1 font-title text-3xl leading-tight">{step.title}</h4>
          <p className="mt-3 text-xl leading-relaxed">{text}</p>
        </div>
        <div className="mt-6 flex flex-wrap gap-3">
          <button type="button" disabled={position === 0} onClick={() => go(position - 1)} className={button}>{t("previous")}</button>
          <button type="button" disabled={position === day.steps.length - 1} onClick={() => go(position + 1)} className={button}>{t("next")}</button>
          {voice.available && (
            <button type="button" onClick={() => (voice.speaking ? voice.stop() : voice.speak(`${step.title}. ${text}`))} className={button}>
              {voice.speaking ? <VolumeX aria-hidden="true" className="size-5" /> : <Volume2 aria-hidden="true" className="size-5" />}
              {t(voice.speaking ? "stop" : "listen")}
            </button>
          )}
        </div>
      </div>

      {!texts[date] && <button type="button" onClick={improve} disabled={gaque.disabled} className={PRIMARY}>{t("improve")}</button>}
      <GaqueStatus {...gaque} />
    </Tool>
  )
}

type Look = (typeof LIGHT)[keyof typeof LIGHT]

function SkyDrawing({ step, day, look }: { step: NightStep; day: GaqueDay; look: Look }) {
  const t = useTranslations("Panel.beta.guide")
  const items = step.dots.map(({ name }) => name).join(", ") || t("emptySky")
  return (
    <div role="img" aria-label={t("drawing", { items })} className="relative aspect-[4/3] overflow-hidden rounded-xl sm:aspect-[16/9]" style={{ background: look.sky }}>
      {STARS.map(({ x, y, size }, index) => (
        <span key={index} className="absolute rounded-full opacity-60" style={{ left: `${x}%`, top: `${y}%`, width: size, height: size, background: look.ink }} />
      ))}
      <svg viewBox="0 0 400 60" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-[14%] w-full">
        <path d="M0 60V30L60 18L120 26L190 10L250 24L320 14L400 28V60Z" fill={look.line} />
      </svg>
      {step.dots.map(({ x, y, name, moon }) => (
        <span key={name} className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1.5" style={{ left: `${x}%`, top: `${y}%` }}>
          {moon ? (
            <MoonDrawing moon={day.moon} dark={look.line} lit={look.ink} className="size-24" />
          ) : (
            <span className="block size-3.5 rounded-full" style={{ background: look.ink, boxShadow: `0 0 14px ${look.ink}` }} />
          )}
          {!moon && <span className="whitespace-nowrap text-base font-semibold" style={{ color: look.ink }}>{name}</span>}
        </span>
      ))}
    </div>
  )
}

/** A browser does not gain or lose its voice while the page is open. */
const noChanges = () => () => {}

/** For whoever changes the night or hides the guide from outside; the button notices by itself. */
export function stopVoice() {
  window.speechSynthesis?.cancel()
}

/** Voice of the browser itself: free and works without sending the text anywhere. */
function useVoice(locale: string) {
  const available = useSyncExternalStore(noChanges, () => "speechSynthesis" in window, () => false)
  const [speaking, setSpeaking] = useState(false)

  // Leaving the tab stops the voice.
  useEffect(() => stopVoice, [])

  function speak(text: string) {
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = locale === "en" ? "en-US" : "es-CO"
    utterance.rate = 0.92
    utterance.onend = () => setSpeaking(false)
    utterance.onerror = () => setSpeaking(false)
    setSpeaking(true)
    window.speechSynthesis.speak(utterance)
  }

  function stop() {
    stopVoice()
    setSpeaking(false)
  }

  return { available, speaking, speak, stop }
}

const PHOTO_SIDE = 512

/** Smaller copy of the photo. Drawing it again also leaves out its location and other data. */
async function shrink(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, PHOTO_SIDE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement("canvas")
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  const drawing = canvas.getContext("2d")
  if (!drawing) throw new Error("canvas is not available")
  // JPEG has no transparency: without this, a transparent PNG would turn black.
  drawing.fillStyle = "#ffffff"
  drawing.fillRect(0, 0, canvas.width, canvas.height)
  drawing.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return canvas.toDataURL("image/jpeg", 0.8)
}

export function GaquePhoto() {
  const t = useTranslations("Panel.beta.photo")
  const locale = useLocale()
  const input = useRef<HTMLInputElement>(null)
  const [photo, setPhoto] = useState<string | null>(null)
  const [unreadable, setUnreadable] = useState(false)
  const gaque = useGaque<PhotoView>()
  const answer = gaque.data

  async function choose(file: File | undefined) {
    if (!file) return
    gaque.reset()
    setUnreadable(false)
    try {
      const image = await shrink(file)
      setPhoto(image)
      await gaque.run(() => photoAction(locale, image))
    } catch {
      setPhoto(null)
      setUnreadable(true)
    }
  }

  return (
    <Tool title={t("title")} text={t("text")}>
      <div className="flex flex-wrap items-start gap-8">
        <div className="min-w-0 flex-[1_1_16rem] space-y-4 sm:max-w-sm">
          {photo && <Image src={photo} alt={t("alt")} width={PHOTO_SIDE} height={PHOTO_SIDE} unoptimized className="h-auto w-full rounded-2xl" />}
          <input
            ref={input}
            type="file"
            accept="image/*"
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(event) => {
              void choose(event.target.files?.[0])
              // Allows choosing the same photo again.
              event.target.value = ""
            }}
          />
          <button type="button" disabled={gaque.disabled} onClick={() => input.current?.click()} className={PRIMARY}>{t(photo ? "another" : "choose")}</button>
          <p className="text-sm text-muted-foreground">{t("privacy")}</p>
        </div>
        <div className="min-w-0 flex-[2_1_20rem] space-y-4" aria-live="polite">
          {unreadable && <p className="rounded-lg border border-orange-dark px-4 py-3 text-orange-dark">{t("unreadable")}</p>}
          {answer && (
            <article className="rounded-2xl bg-beige p-5 sm:p-7">
              <p className="font-semibold text-orange-dark">{answer.isPlant ? answer.confidence : t("notPlant")}</p>
              {answer.isPlant && <h4 className="mt-1 font-title text-3xl leading-tight text-forest">{answer.name ?? t("unknown")}</h4>}
              {answer.isPlant && answer.scientific && <p className="italic text-foreground/80">{answer.scientific}</p>}
              <p className="mt-4 text-lg leading-relaxed">{answer.text}</p>
              <p className="mt-5 border-t border-[#cdb995] pt-4">{t("warning")}</p>
            </article>
          )}
          <GaqueStatus {...gaque} />
        </div>
      </div>
    </Tool>
  )
}
