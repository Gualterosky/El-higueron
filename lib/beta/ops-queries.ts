import { and, asc, eq, gt, inArray, lte } from "drizzle-orm"
import { db } from "@/lib/db"
import { betaParkingVehicle, betaSetting, contact, reservation, user } from "@/lib/db/schema"
import { getNightOccupancy, type NightOccupancy } from "@/lib/reservas/occupancy"
import {
  CALENDAR_DAYS,
  PARKING_DAYS,
  PARKING_SETTING_KEY,
  addDaysIso,
  dateRange,
  isParkingKind,
  nightsBetween,
  type CalendarReservation,
  type ParkingKind,
} from "./logistics"

/** Reads of Cupos de carro, Calendario de cupos and Pasaporte de noches (section 45.10). Server only. */

export type ParkingVehicle = { id: string; date: string; kind: ParkingKind; label: string; notes: string }

async function readParkingCapacity(): Promise<number | null> {
  const [row] = await db.select({ value: betaSetting.value }).from(betaSetting).where(eq(betaSetting.key, PARKING_SETTING_KEY)).limit(1)
  const capacity = row ? Number(row.value) : Number.NaN
  return Number.isInteger(capacity) && capacity >= 0 ? capacity : null
}

async function readVehicles(from: string, to: string): Promise<ParkingVehicle[]> {
  const rows = await db
    .select({ id: betaParkingVehicle.id, date: betaParkingVehicle.date, kind: betaParkingVehicle.kind, label: betaParkingVehicle.label, notes: betaParkingVehicle.notes })
    .from(betaParkingVehicle)
    .where(and(gt(betaParkingVehicle.date, addDaysIso(from, -1)), lte(betaParkingVehicle.date, to)))
    .orderBy(asc(betaParkingVehicle.date), asc(betaParkingVehicle.createdAt))
    .limit(500)
  return rows.flatMap(({ kind, ...row }) => (isParkingKind(kind) ? [{ ...row, kind }] : []))
}

/** The parking lot for the next days: its capacity (null = not set yet) and the vehicles expected. */
export async function getParking(today: string): Promise<{ capacity: number | null; days: string[]; vehicles: ParkingVehicle[] }> {
  const days = dateRange(today, PARKING_DAYS)
  const [capacity, vehicles] = await Promise.all([readParkingCapacity(), readVehicles(today, days[days.length - 1])])
  return { capacity, days, vehicles }
}

export type CalendarData = {
  nights: NightOccupancy[]
  reservations: CalendarReservation[]
  vehicles: ParkingVehicle[]
  parkingCapacity: number | null
}

/** The camping nights of the next 60 days with the bookings that fill them and the vehicles expected. */
export async function getCalendar(today: string): Promise<CalendarData> {
  const days = dateRange(today, CALENDAR_DAYS)
  const last = days[days.length - 1]
  const [nights, rows, vehicles, parkingCapacity] = await Promise.all([
    getNightOccupancy(days),
    db
      .select({
        id: reservation.id,
        name: reservation.name,
        contact: reservation.contactInfo,
        people: reservation.numberOfPeople,
        tents: reservation.tentCount,
        comboTents: reservation.comboTentCount,
        status: reservation.status,
        arrivalDate: reservation.arrivalDate,
        departureDate: reservation.departureDate,
      })
      .from(reservation)
      .where(and(eq(reservation.type, "camping"), inArray(reservation.status, ["pending", "confirmed"]), lte(reservation.arrivalDate, last), gt(reservation.departureDate, today)))
      .orderBy(asc(reservation.arrivalDate), asc(reservation.createdAt))
      .limit(300),
    readVehicles(today, last),
    readParkingCapacity(),
  ])
  const reservations = rows.flatMap(({ departureDate, tents, comboTents, ...row }) =>
    departureDate ? [{ ...row, tents: tents + comboTents, departureDate }] : [],
  )
  return { nights, reservations, vehicles, parkingCapacity }
}

export type PassportRow = { userId: string; name: string; nights: number; stays: number }

/**
 * Nights of finished camping stays (confirmed, departure date already past) of each account. The
 * booking is tied to the account through its contact; stays made without an account do not count.
 */
export async function getPassportBoard(today: string): Promise<PassportRow[]> {
  const rows = await db
    .select({ userId: user.id, name: user.name, arrivalDate: reservation.arrivalDate, departureDate: reservation.departureDate })
    .from(reservation)
    .innerJoin(contact, eq(contact.id, reservation.contactId))
    .innerJoin(user, eq(user.id, contact.userId))
    .where(and(eq(reservation.type, "camping"), eq(reservation.status, "confirmed"), lte(reservation.departureDate, today)))
    .limit(3000)
  const totals = new Map<string, PassportRow>()
  for (const row of rows) {
    if (!row.departureDate) continue
    const nights = nightsBetween(row.arrivalDate, row.departureDate)
    if (nights === 0) continue
    const entry = totals.get(row.userId) ?? { userId: row.userId, name: row.name, nights: 0, stays: 0 }
    entry.nights += nights
    entry.stays += 1
    totals.set(row.userId, entry)
  }
  return [...totals.values()].sort((a, b) => b.nights - a.nights || a.name.localeCompare(b.name)).slice(0, 100)
}
