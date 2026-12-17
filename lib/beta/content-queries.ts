import { asc, desc, eq, gte, inArray } from "drizzle-orm"
import { db } from "@/lib/db"
import { betaFamilyAnswer, betaMinga, betaMingaJoin, betaNearbyPlace, betaShortTrail, user } from "@/lib/db/schema"
import { isFamilyQuestion, isPlaceCategory, type PlaceCategory } from "./content"
import { hoursBoard, type MingaJoinRow } from "./minga"
import { isDifficulty, validPoints, type Difficulty, type TrackPoint } from "./trail"

/** Reads of Mingas, Cerca de aquí, Caminatas cortas and Plan familiar (section 45.10). Server only. */

export type MingaCard = {
  id: string
  title: string
  notes: string
  date: string
  startTime: string
  hours: number
  capacity: number
  joined: MingaJoinRow[]
  mine: boolean
}

export type MingaData = { mingas: MingaCard[]; board: ReturnType<typeof hoursBoard> }

/** Mingas from a month ago on (to mark attendance of the recent ones), and the hours of each volunteer. */
export async function getMingas(viewerId: string, since: string): Promise<MingaData> {
  const mingas = await db
    .select()
    .from(betaMinga)
    .where(gte(betaMinga.mingaDate, since))
    .orderBy(asc(betaMinga.mingaDate), asc(betaMinga.startTime))
    .limit(80)
  const joins = mingas.length
    ? await db
        .select({ mingaId: betaMingaJoin.mingaId, userId: betaMingaJoin.userId, name: user.name, attended: betaMingaJoin.attended })
        .from(betaMingaJoin)
        .innerJoin(user, eq(user.id, betaMingaJoin.userId))
        .where(inArray(betaMingaJoin.mingaId, mingas.map((minga) => minga.id)))
        .orderBy(asc(betaMingaJoin.createdAt))
    : []
  const everyJoin = await db
    .select({ userId: betaMingaJoin.userId, name: user.name, hours: betaMinga.hours, attended: betaMingaJoin.attended })
    .from(betaMingaJoin)
    .innerJoin(user, eq(user.id, betaMingaJoin.userId))
    .innerJoin(betaMinga, eq(betaMinga.id, betaMingaJoin.mingaId))
    .where(eq(betaMingaJoin.attended, true))
    .limit(5000)
  return {
    mingas: mingas.map((minga) => {
      const joined = joins.filter((join) => join.mingaId === minga.id).map(({ userId, name, attended }) => ({ userId, name, attended }))
      return {
        id: minga.id,
        title: minga.title,
        notes: minga.notes,
        date: minga.mingaDate,
        startTime: minga.startTime,
        hours: minga.hours,
        capacity: minga.capacity,
        joined,
        mine: joined.some((join) => join.userId === viewerId),
      }
    }),
    board: hoursBoard(everyJoin),
  }
}

export type PlaceRow = { id: string; category: PlaceCategory; name: string; note: string; minutes: number | null; contact: string }

export async function getPlaces(): Promise<PlaceRow[]> {
  const rows = await db
    .select({ id: betaNearbyPlace.id, category: betaNearbyPlace.category, name: betaNearbyPlace.name, note: betaNearbyPlace.note, minutes: betaNearbyPlace.minutes, contact: betaNearbyPlace.contact })
    .from(betaNearbyPlace)
    .orderBy(asc(betaNearbyPlace.minutes), asc(betaNearbyPlace.name))
    .limit(200)
  return rows.flatMap(({ category, ...row }) => (isPlaceCategory(category) ? [{ ...row, category }] : []))
}

export type TrailRow = {
  id: string
  name: string
  difficulty: Difficulty
  notes: string
  points: TrackPoint[]
  distanceM: number
  gainM: number
  minutes: number
}

export async function getTrails(): Promise<TrailRow[]> {
  const rows = await db.select().from(betaShortTrail).orderBy(desc(betaShortTrail.createdAt)).limit(50)
  return rows.flatMap(({ difficulty, points, id, name, notes, distanceM, gainM, minutes }) =>
    isDifficulty(difficulty) ? [{ id, name, difficulty, notes, points: validPoints(points) ? points : [], distanceM, gainM, minutes }] : [],
  )
}

/** The answers the team wrote, by question. */
export async function getFamilyAnswers(): Promise<Record<string, string>> {
  const rows = await db.select({ key: betaFamilyAnswer.key, answer: betaFamilyAnswer.answer }).from(betaFamilyAnswer)
  return Object.fromEntries(rows.filter((row) => isFamilyQuestion(row.key)).map((row) => [row.key, row.answer]))
}
