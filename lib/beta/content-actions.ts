"use server"

import { randomUUID } from "node:crypto"
import { and, count, eq } from "drizzle-orm"
import { z } from "zod"
import { bogotaToday, isoDateSchema } from "@/lib/date"
import { db } from "@/lib/db"
import { betaFamilyAnswer, betaMinga, betaMingaJoin, betaNearbyPlace, betaShortTrail } from "@/lib/db/schema"
import {
  FAMILY_QUESTIONS,
  MAX_ANSWER_LENGTH,
  MAX_PLACE_CONTACT_LENGTH,
  MAX_PLACE_MINUTES,
  MAX_PLACE_NAME_LENGTH,
  MAX_PLACE_NOTE_LENGTH,
  PLACE_CATEGORIES,
} from "./content"
import { guarded, invalid, type BetaIdeaResult, type Plain } from "./guard"
import { MAX_MINGA_CAPACITY, MAX_MINGA_HOURS, MAX_NOTES_LENGTH, MAX_TITLE_LENGTH, isClockTime } from "./minga"
import { DIFFICULTIES, MAX_NAME_LENGTH, MAX_NOTES_LENGTH as MAX_TRAIL_NOTES, estimateMinutes, trackStats, validPoints } from "./trail"

/** Actions of Mingas, Cerca de aquí, Caminatas cortas and Plan familiar (section 45.10). Administrators only. */

const idSchema = z.string().min(1).max(64)

// ---------------------------------------------------------------- Mingas

const mingaSchema = z.object({
  title: z.string().trim().min(3).max(MAX_TITLE_LENGTH),
  notes: z.string().trim().max(MAX_NOTES_LENGTH).default(""),
  date: isoDateSchema,
  startTime: z.string().refine(isClockTime),
  hours: z.number().int().min(1).max(MAX_MINGA_HOURS),
  capacity: z.number().int().min(1).max(MAX_MINGA_CAPACITY),
})

export async function createMingaAction(input: z.input<typeof mingaSchema>): Promise<BetaIdeaResult> {
  const parsed = mingaSchema.safeParse(input)
  if (!parsed.success || parsed.data.date < bogotaToday()) return invalid
  const { date, ...rest } = parsed.data
  return guarded(async (userId) => {
    await db.insert(betaMinga).values({ id: randomUUID(), ...rest, mingaDate: date, createdBy: userId })
    return { ok: true }
  })
}

export async function deleteMingaAction(id: string): Promise<BetaIdeaResult> {
  const parsed = idSchema.safeParse(id)
  if (!parsed.success) return invalid
  return guarded(async () => {
    const removed = await db.delete(betaMinga).where(eq(betaMinga.id, parsed.data)).returning({ id: betaMinga.id })
    return removed.length > 0 ? { ok: true } : { ok: false, error: "not_found" }
  })
}

/** Signs the person up. The place is taken first and counted after: if the minga went over its capacity the place is given back. */
export async function joinMingaAction(id: string): Promise<BetaIdeaResult> {
  const parsed = idSchema.safeParse(id)
  if (!parsed.success) return invalid
  return guarded<Plain>(async (userId) => {
    const [minga] = await db.select({ capacity: betaMinga.capacity, date: betaMinga.mingaDate }).from(betaMinga).where(eq(betaMinga.id, parsed.data)).limit(1)
    if (!minga) return { ok: false, error: "not_found" }
    if (minga.date < bogotaToday()) return { ok: false, error: "conflict" }
    const taken = await db.insert(betaMingaJoin).values({ mingaId: parsed.data, userId }).onConflictDoNothing().returning({ id: betaMingaJoin.mingaId })
    if (taken.length === 0) return { ok: true } // already signed up
    const [{ joined }] = await db.select({ joined: count() }).from(betaMingaJoin).where(eq(betaMingaJoin.mingaId, parsed.data))
    if (joined > minga.capacity) {
      await db.delete(betaMingaJoin).where(and(eq(betaMingaJoin.mingaId, parsed.data), eq(betaMingaJoin.userId, userId)))
      return { ok: false, error: "conflict" }
    }
    return { ok: true }
  })
}

export async function leaveMingaAction(id: string): Promise<BetaIdeaResult> {
  const parsed = idSchema.safeParse(id)
  if (!parsed.success) return invalid
  return guarded(async (userId) => {
    await db.delete(betaMingaJoin).where(and(eq(betaMingaJoin.mingaId, parsed.data), eq(betaMingaJoin.userId, userId), eq(betaMingaJoin.attended, false)))
    return { ok: true }
  })
}

const attendanceSchema = z.object({ mingaId: idSchema, userId: idSchema, attended: z.boolean() })

/** The team marks who really came. Only those hours count on the board. */
export async function setAttendanceAction(input: z.input<typeof attendanceSchema>): Promise<BetaIdeaResult> {
  const parsed = attendanceSchema.safeParse(input)
  if (!parsed.success) return invalid
  const { mingaId, userId: volunteerId, attended } = parsed.data
  return guarded(async () => {
    const changed = await db
      .update(betaMingaJoin)
      .set({ attended })
      .where(and(eq(betaMingaJoin.mingaId, mingaId), eq(betaMingaJoin.userId, volunteerId)))
      .returning({ id: betaMingaJoin.mingaId })
    return changed.length > 0 ? { ok: true } : { ok: false, error: "not_found" }
  })
}

// ---------------------------------------------------------------- Cerca de aquí

const placeSchema = z.object({
  category: z.enum(PLACE_CATEGORIES),
  name: z.string().trim().min(2).max(MAX_PLACE_NAME_LENGTH),
  note: z.string().trim().max(MAX_PLACE_NOTE_LENGTH).default(""),
  minutes: z.number().int().min(1).max(MAX_PLACE_MINUTES).nullable(),
  contact: z.string().trim().max(MAX_PLACE_CONTACT_LENGTH).default(""),
})

export async function createPlaceAction(input: z.input<typeof placeSchema>): Promise<BetaIdeaResult> {
  const parsed = placeSchema.safeParse(input)
  if (!parsed.success) return invalid
  return guarded(async () => {
    await db.insert(betaNearbyPlace).values({ id: randomUUID(), ...parsed.data })
    return { ok: true }
  })
}

export async function deletePlaceAction(id: string): Promise<BetaIdeaResult> {
  const parsed = idSchema.safeParse(id)
  if (!parsed.success) return invalid
  return guarded(async () => {
    const removed = await db.delete(betaNearbyPlace).where(eq(betaNearbyPlace.id, parsed.data)).returning({ id: betaNearbyPlace.id })
    return removed.length > 0 ? { ok: true } : { ok: false, error: "not_found" }
  })
}

// ---------------------------------------------------------------- Caminatas cortas

const trailSchema = z.object({
  name: z.string().trim().min(2).max(MAX_NAME_LENGTH),
  difficulty: z.enum(DIFFICULTIES),
  notes: z.string().trim().max(MAX_TRAIL_NOTES).default(""),
  points: z.custom<number[][]>(validPoints),
  /** Walking time typed by the team; null = the estimate of the track. */
  minutes: z.number().int().min(5).max(600).nullable(),
})

/** Length, climbing and (unless typed) walking time are measured again here from the points. */
export async function createTrailAction(input: z.input<typeof trailSchema>): Promise<BetaIdeaResult> {
  const parsed = trailSchema.safeParse(input)
  if (!parsed.success || !validPoints(parsed.data.points)) return invalid
  const { points, minutes, ...rest } = parsed.data
  const stats = trackStats(points)
  if (stats.distanceM < 50) return invalid
  return guarded(async () => {
    await db.insert(betaShortTrail).values({
      id: randomUUID(),
      ...rest,
      points,
      distanceM: stats.distanceM,
      gainM: stats.gainM,
      minutes: minutes ?? estimateMinutes(stats.distanceM, stats.gainM),
    })
    return { ok: true }
  })
}

export async function deleteTrailAction(id: string): Promise<BetaIdeaResult> {
  const parsed = idSchema.safeParse(id)
  if (!parsed.success) return invalid
  return guarded(async () => {
    const removed = await db.delete(betaShortTrail).where(eq(betaShortTrail.id, parsed.data)).returning({ id: betaShortTrail.id })
    return removed.length > 0 ? { ok: true } : { ok: false, error: "not_found" }
  })
}

// ---------------------------------------------------------------- Plan familiar

const answerSchema = z.object({ key: z.enum(FAMILY_QUESTIONS), answer: z.string().trim().max(MAX_ANSWER_LENGTH) })

/** Saves the answer of one question; an empty text takes it away so the page says it is missing again. */
export async function saveFamilyAnswerAction(input: z.input<typeof answerSchema>): Promise<BetaIdeaResult> {
  const parsed = answerSchema.safeParse(input)
  if (!parsed.success) return invalid
  const { key, answer } = parsed.data
  return guarded(async (userId) => {
    if (answer === "") {
      await db.delete(betaFamilyAnswer).where(eq(betaFamilyAnswer.key, key))
      return { ok: true }
    }
    const row = { answer, updatedBy: userId, updatedAt: new Date() }
    await db.insert(betaFamilyAnswer).values({ key, ...row }).onConflictDoUpdate({ target: betaFamilyAnswer.key, set: row })
    return { ok: true }
  })
}
