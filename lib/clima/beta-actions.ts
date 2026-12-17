"use server"

import { refresh } from "next/cache"
import { desc, gte } from "drizzle-orm"
import { z } from "zod"
import { getAdminSession } from "@/lib/auth/guards"
import { getOpenAiClient } from "@/lib/chat/openai"
import { bogotaToday, isIsoDate } from "@/lib/date"
import { db } from "@/lib/db"
import { chatMessage } from "@/lib/db/schema"
import { getCampingTentInfo } from "@/lib/equipos/item-queries"
import { getNightOccupancy, getUpcomingOccupancy } from "@/lib/reservas/occupancy"
import { formatCop, listCampingNights, MAX_PEOPLE } from "@/lib/reservas/pricing"
import { getBookingRules } from "@/lib/reservas/rules"
import { getSiteSettings } from "@/lib/site-settings"
import type { AiClient, AiUsage } from "./ai/ask"
import { DAILY_AI_CALLS, takeAiCall, usedAiCalls } from "./ai/limit"
import { buildSystemPrompt, skyDetail } from "./ai/prompts"
import { sharedText } from "./ai/shared"
import {
  askBooking, askBriefing, askExplanation, askNightGuide, askPhoto, askPlan, askPost, askQuestions,
  briefingSchema, explainSchema, nightSchema, postSchema, questionsSchema, type Audience,
} from "./ai/tasks"
import { moonCalendar } from "./astro"
import { checkBooking } from "./booking"
import { getAiContext, getWeatherContext, type WeatherContext } from "./context"
import { addDays } from "./days"
import { getWeatherStore } from "./forecast"
import { findOccasions, nightSteps, OCCASIONS } from "./gaque-view"
import { saveObservation } from "./store"
import { OBSERVATIONS } from "./types"
import { dayFacts, teamNights, type Fact, type ForecastDay } from "./view"

/**
 * Actions of the two Beta pages (section 44). Each one checks that an administrator is asking:
 * they are public addresses even if the page is not. None of them sends a message, makes a
 * booking or publishes anything.
 */

export type BetaError = "unauthorized" | "validation" | "no_key" | "daily_limit" | "no_forecast" | "failed"
/** usage null = the text was already written, so this visit cost nothing. */
export type BetaMeta = { usage: AiUsage | null; used: number | null; limit: number }
export type BetaResult<T> = { ok: true; data: T; meta: BetaMeta } | { ok: false; error: BetaError }

class Stop extends Error {
  constructor(readonly code: BetaError) {
    super(code)
  }
}

type Toolbox = {
  context: WeatherContext
  /** Counts the call and adds its cost. Used for every question to the model. */
  ask<T>(question: (client: AiClient) => Promise<{ data: T; usage: AiUsage }>): Promise<T>
  system(): Promise<string>
  day(date: string): ForecastDay
}

/** Permission, key, forecast, daily limit and errors: the same for every action. */
async function withMrGaque<T>(locale: string, work: (tools: Toolbox) => Promise<T>): Promise<BetaResult<T>> {
  if (!(await getAdminSession())) return { ok: false, error: "unauthorized" }
  try {
    const context = await getWeatherContext(locale)
    if (!context) return { ok: false, error: "no_forecast" }
    let usage: AiUsage | null = null
    const data = await work({
      context,
      async ask(question) {
        const client = getOpenAiClient()
        if (!client) throw new Stop("no_key")
        if (!(await takeAiCall())) throw new Stop("daily_limit")
        const answer = await question(client)
        usage = answer.usage
        return answer.data
      },
      async system() {
        return buildSystemPrompt(await getAiContext(context))
      },
      day(date) {
        const day = context.days.find(({ summary }) => summary.date === date)
        if (!day) throw new Stop("validation")
        return day
      },
    })
    return { ok: true, data, meta: { usage, used: await usedAiCalls(), limit: DAILY_AI_CALLS } }
  } catch (error) {
    if (error instanceof Stop) return { ok: false, error: error.code }
    console.error("[beta-ia]", error)
    return { ok: false, error: "failed" }
  }
}

const matches = <T extends z.ZodType>(schema: T) => (data: unknown): data is z.output<T> => schema.safeParse(data).success
const language = (locale: string) => (locale === "en" ? "Write in English." : "Escribe en español de Colombia.")
const textSchema = (max: number) => z.string().trim().min(3).max(max)

// ── Planner ──────────────────────────────────────────────────────────────────

export type PlanView = {
  onTopic: boolean
  title: string
  intro: string
  steps: { when: string; title: string; detail: string }[]
  planB: string
  wantsCamping: boolean
  /** What the site knows about the chosen date; empty if there is no date. */
  facts: Fact[]
}

/** The date comes from the model, but the numbers shown next to the plan come from the site. */
function planFacts(date: string | null, { days, today, t, f }: WeatherContext): Fact[] {
  if (!date || !isIsoDate(date)) return []
  const day = days.find(({ summary }) => summary.date === date)
  if (day) return dayFacts(day, t, f)
  if (date < today || date > addDays(today, 400)) return []
  const [moon] = moonCalendar(date, 1)
  return [
    { label: t("facts.date"), value: f.capital(f.day(date).short) },
    { label: t("facts.moon"), value: `${moon.percent} %` },
    { label: t("facts.clouds"), value: t("facts.unknown") },
  ]
}

export async function planAction(locale: string, text: string): Promise<BetaResult<PlanView>> {
  const parsed = textSchema(500).safeParse(text)
  if (!parsed.success) return { ok: false, error: "validation" }
  return withMrGaque(locale, async ({ context, ask, system }) => {
    const prompt = await system()
    const { date, ...plan } = await ask((client) => askPlan(client, prompt, parsed.data))
    return { ...plan, steps: plan.steps.slice(0, 6), facts: planFacts(date, context) }
  })
}

// ── The forecast for each visitor ────────────────────────────────────────────

export async function explainAction(locale: string, date: string): Promise<BetaResult<Record<Audience, string>>> {
  return withMrGaque(locale, async ({ context, ask, system, day }) => {
    day(date)
    const { store } = await getWeatherStore()
    const { data } = await sharedText(
      store,
      { key: `explain:${context.locale}:${date}`, version: context.state.forecast.updatedAt, hours: 24, isValid: matches(explainSchema) },
      async () => {
        const prompt = await system()
        return ask((client) => askExplanation(client, prompt, date))
      },
    )
    return data
  })
}

// ── Booking by chat ──────────────────────────────────────────────────────────

export type BookingView = { reply: string; rows: Fact[]; notes: string[]; ready: boolean }

export async function bookingAction(locale: string, messages: string[]): Promise<BetaResult<BookingView>> {
  const parsed = z.array(textSchema(300)).min(1).max(8).safeParse(messages)
  if (!parsed.success) return { ok: false, error: "validation" }
  return withMrGaque(locale, async ({ context, ask, system }) => {
    const { t, f, today, days } = context
    const prompt = await system()
    const [answer, settings, rules, tent] = await Promise.all([
      ask((client) => askBooking(client, prompt, parsed.data)),
      getSiteSettings(),
      getBookingRules({ db }),
      getCampingTentInfo(),
    ])
    const draft = checkBooking(answer, {
      today,
      maxNights: rules.maxOnlineNights,
      maxAdvanceDays: rules.maxAdvanceDays,
      maxPeople: settings.campingCapacityPerNight ?? MAX_PEOPLE,
      maxTents: tent?.maxTents ?? 0,
      campingPrice: settings.prices.camping,
      tentPrice: tent?.pricePerNight ?? null,
    })
    const { arrivalDate, nights, people, tents } = draft.words
    const notes = draft.issues.map((issue) => t(`booking.issues.${issue}`, { nights: rules.maxOnlineNights, days: rules.maxAdvanceDays }))
    const dates = arrivalDate && nights !== null && !draft.issues.length ? listCampingNights(arrivalDate, nights) : []
    const full = (await getNightOccupancy(dates)).filter(({ remaining }) => remaining !== null && remaining < (people ?? 1))
    if (full.length) notes.push(t("booking.issues.full", { days: f.list(full.map(({ date }) => f.day(date).short)) }))

    const weather = arrivalDate ? days.find(({ summary }) => summary.date === arrivalDate) : undefined
    const rows: Fact[] = [
      { label: t("booking.arrival"), value: arrivalDate ? f.day(arrivalDate).long : t("booking.missing") },
      { label: t("booking.departure"), value: draft.departureDate ? f.day(draft.departureDate).long : t("booking.missing") },
      { label: t("booking.people"), value: people === null ? t("booking.missing") : String(people) },
      { label: t("booking.tents"), value: tents === null ? t("booking.missing") : String(tents) },
    ]
    if (weather) {
      const { min, rain } = weather.summary.night
      rows.push({ label: t("booking.weather"), value: t("booking.weatherValue", { min, rain: f.number(rain) }) })
    }
    if (draft.totals) {
      const price = formatCop(draft.totals.total, context.locale)
      rows.push({ label: t("booking.total"), value: draft.totals.tentPriceKnown ? price : t("booking.totalNoTent", { price }) })
    }
    // What is missing and whether it is ready is said by the site: the model gets it wrong at times.
    const next = draft.missing[0] ? `ask.${draft.missing[0]}` : notes.length ? "ask.review" : "ask.ready"
    return { reply: `${answer.reply} ${t(`booking.${next}`)}`, rows, notes, ready: !draft.missing.length && !notes.length }
  })
}

// ── Night guide ──────────────────────────────────────────────────────────────

/** Better words for the steps that the page already has, in the same order. */
export async function nightGuideAction(locale: string, date: string): Promise<BetaResult<string[]>> {
  return withMrGaque(locale, async ({ context, ask, system, day }) => {
    const current = day(date)
    const steps = nightSteps(current, context.t, context.locale)
    const { store } = await getWeatherStore()
    const { data } = await sharedText(
      store,
      { key: `night:${context.locale}:${date}`, version: context.state.forecast.updatedAt, hours: 24, isValid: matches(nightSchema) },
      async () => {
        const aiContext = await getAiContext(context)
        const answer = await ask((client) =>
          askNightGuide(
            client,
            buildSystemPrompt(aiContext),
            date,
            steps.map((step) => `${step.time}: ${step.title}. ${step.text}`),
            skyDetail(current, aiContext),
          ),
        )
        // One text per step or none: a shorter list would put words on the wrong planet.
        if (answer.steps.length !== steps.length) throw new Error("night guide: wrong number of steps")
        return answer
      },
    )
    if (data.steps.length !== steps.length) return steps.map((step) => step.text)
    return data.steps
  })
}

// ── Photo of a plant ─────────────────────────────────────────────────────────

/** The browser sends it already reduced to 512 px; this is only a ceiling. */
const MAX_PHOTO_CHARS = 700_000
const PHOTO = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/

export type PhotoView = { isPlant: boolean; name: string | null; scientific: string | null; confidence: string; text: string }

/** The photo goes to OpenAI and is not saved here. */
export async function photoAction(locale: string, image: string): Promise<BetaResult<PhotoView>> {
  if (typeof image !== "string" || image.length > MAX_PHOTO_CHARS || !PHOTO.test(image)) {
    return { ok: false, error: "validation" }
  }
  return withMrGaque(locale, async ({ context, ask }) => {
    const { confidence, ...answer } = await ask((client) => askPhoto(client, language(locale), image))
    return { ...answer, confidence: context.t(`photo.confidence.${confidence}`) }
  })
}

// ── Team ─────────────────────────────────────────────────────────────────────

export type BriefingView = {
  summary: string[]
  tasks: string[]
  messages: { night: string; people: number; subject: string; full: string; short: string }[]
}

export async function briefingAction(locale: string): Promise<BetaResult<BriefingView>> {
  return withMrGaque(locale, async ({ context, ask, system }) => {
    const { t, f, days, today } = context
    const nights = teamNights(days, await getUpcomingOccupancy(10), t, f)
    const { store } = await getWeatherStore()
    // New bookings change the summary as much as a new forecast.
    const version = `${context.state.forecast.updatedAt}|${today}|${nights.map(({ date, people }) => `${date}:${people}`).join(",")}`
    const { data } = await sharedText(
      store,
      { key: `briefing:${context.locale}`, version, hours: 24, isValid: matches(briefingSchema) },
      async () => {
        const prompt = await system()
        return ask((client) =>
          askBriefing(client, prompt, nights.map(({ date, label, people }) => `${date} (${label}): ${people} personas`)),
        )
      },
    )
    return {
      summary: data.summary.slice(0, 4),
      tasks: data.tasks.slice(0, 5),
      // A draft for a night without bookings would have nobody to read it.
      messages: data.messages.slice(0, 3).flatMap(({ date, ...message }) => {
        const night = nights.find((item) => item.date === date)
        return night ? [{ ...message, night: f.day(date).short, people: night.people }] : []
      }),
    }
  })
}

export type PostView = { headline: string; text: string; confirm: string }

export async function postAction(locale: string, id: string, renew: boolean): Promise<BetaResult<PostView>> {
  const parsed = z.enum(OCCASIONS).safeParse(id)
  if (!parsed.success) return { ok: false, error: "validation" }
  return withMrGaque(locale, async ({ context, ask, system }) => {
    const { t, f, days, today } = context
    const occasion = findOccasions(days, today, t, f).find((item) => item.id === parsed.data)
    if (!occasion) throw new Stop("validation")
    const { store } = await getWeatherStore()
    const { data } = await sharedText(
      store,
      {
        key: `post:${context.locale}:${occasion.id}`,
        version: context.state.forecast.updatedAt,
        hours: 24,
        renew: renew === true,
        isValid: matches(postSchema),
      },
      async () => {
        const prompt = await system()
        return ask((client) => askPost(client, prompt, `${occasion.name}. ${occasion.why}`, occasion.id === "event"))
      },
    )
    return data
  })
}

// ── What people ask the chat ─────────────────────────────────────────────────

const QUESTION_DAYS = 30
const MAX_QUESTIONS = 80

export type QuestionsView = {
  total: number
  days: number
  groups: { label: string; count: number }[]
  ideas: { title: string; why: string }[]
}

/** Emails and phones are removed before the messages leave the site; who wrote them never goes. */
export async function questionsAction(locale: string): Promise<BetaResult<QuestionsView>> {
  return withMrGaque(locale, async ({ context, ask }) => {
    const rows = await db
      .select({ id: chatMessage.id, text: chatMessage.userMessage })
      .from(chatMessage)
      .where(gte(chatMessage.createdAt, new Date(Date.now() - QUESTION_DAYS * 86_400_000)))
      .orderBy(desc(chatMessage.createdAt))
      .limit(MAX_QUESTIONS)
    const base = { total: rows.length, days: QUESTION_DAYS }
    if (rows.length === 0) return { ...base, groups: [], ideas: [] }
    const { store } = await getWeatherStore()
    const { data } = await sharedText(
      store,
      {
        key: `questions:${context.locale}`,
        version: `${rows[0].id}:${rows.length}`,
        hours: 24,
        isValid: matches(questionsSchema),
      },
      () => ask((client) => askQuestions(client, language(locale), rows.map(({ text }) => text))),
    )
    // The site counts: each message once, and only numbers that exist.
    const seen = new Set<number>()
    const groups = data.groups.map(({ label, numbers }) => {
      const own = numbers.filter((number) => number >= 1 && number <= rows.length && !seen.has(number))
      own.forEach((number) => seen.add(number))
      return { label, count: new Set(own).size }
    })
    return {
      ...base,
      groups: groups.filter(({ count }) => count > 0).sort((a, b) => b.count - a.count).slice(0, 6),
      ideas: data.ideas.slice(0, 3),
    }
  })
}

// ── Page without AI ──────────────────────────────────────────────────────────

/** "How was last night?": kept next to what the forecast said. */
export async function saveObservationAction(date: string, observed: string[]): Promise<{ ok: boolean }> {
  if (!(await getAdminSession())) return { ok: false }
  const tags = z.array(z.enum(OBSERVATIONS)).min(1).max(OBSERVATIONS.length).safeParse(observed)
  const today = bogotaToday()
  // Only the last days: nobody remembers the weather of last month.
  if (!tags.success || typeof date !== "string" || !isIsoDate(date) || date >= today || date < addDays(today, -7)) return { ok: false }
  try {
    await saveObservation(date, [...new Set(tags.data)])
    refresh()
    return { ok: true }
  } catch (error) {
    console.error("[clima] the observation was not saved:", error)
    return { ok: false }
  }
}
