/**
 * Cerca de aquí, Plan familiar, Cotizador para grupos and Pasaporte de noches (Beta,
 * system_architecture.md section 45.10). Pure rules; texts live under `Panel.beta.ideas`.
 */

import { MAX_NIGHTS } from "@/lib/reservas/pricing"

// ---------------------------------------------------------------- Cerca de aquí

export const PLACE_CATEGORIES = ["eat", "shop", "transport", "health", "sleep", "other"] as const
export type PlaceCategory = (typeof PLACE_CATEGORIES)[number]
export const isPlaceCategory = (value: string): value is PlaceCategory => (PLACE_CATEGORIES as readonly string[]).includes(value)
export const MAX_PLACE_NAME_LENGTH = 60
export const MAX_PLACE_NOTE_LENGTH = 160
export const MAX_PLACE_CONTACT_LENGTH = 80
export const MAX_PLACE_MINUTES = 180

// ---------------------------------------------------------------- Plan familiar

export const AGE_KEYS = ["baby", "kids", "preteens", "teens"] as const
export type AgeKey = (typeof AGE_KEYS)[number]

/** Questions parents ask. The team writes each answer once; until then the page says it is missing. */
export const FAMILY_QUESTIONS = ["walk", "bathroom", "slope", "stroller", "fire"] as const
export type FamilyQuestion = (typeof FAMILY_QUESTIONS)[number]
export const isFamilyQuestion = (value: string): value is FamilyQuestion => (FAMILY_QUESTIONS as readonly string[]).includes(value)
export const MAX_ANSWER_LENGTH = 400

const BRING_BY_AGE: Record<AgeKey, string[]> = {
  baby: ["diapers", "blanket", "ground"],
  kids: ["spare", "sun", "snacks"],
  preteens: ["shoes", "rain", "light"],
  teens: ["id", "warm"],
}

/** Keys of the "what to bring" list (under `family.bring`): the basics plus what each age asks for, without repeats. */
export function familyBringList(ages: AgeKey[]): string[] {
  const chosen = AGE_KEYS.filter((age) => ages.includes(age))
  return [...new Set(["water", ...chosen.flatMap((age) => BRING_BY_AGE[age])])]
}

// ---------------------------------------------------------------- Cotizador para grupos

export const GROUP_OCCASIONS = ["birthday", "company", "school", "reunion"] as const
export type GroupOccasion = (typeof GROUP_OCCASIONS)[number]
export const MAX_GROUP_PEOPLE = 200
export const MAX_EXTRAS = 8
export const MAX_EXTRA_NAME_LENGTH = 40
export const MAX_EXTRA_PRICE = 10_000_000
export const MAX_DISCOUNT = 50

export type GroupExtra = { name: string; price: number; perPerson: boolean }
export type GroupInput = { people: number; nights: number; extras: GroupExtra[]; discountPercent: number }
export type GroupQuote = {
  entry: number
  extras: { name: string; amount: number }[]
  subtotal: number
  discount: number
  total: number
  perPerson: number
}

const whole = (value: number, min: number, max: number) => (Number.isFinite(value) ? Math.min(max, Math.max(min, Math.trunc(value))) : min)

/** Entry at the tariff of the panel (day of climbing, or camping per night) plus the extras the team types. */
export function calcGroupQuote(input: GroupInput, prices: { climbing: number; camping: number }): GroupQuote {
  const people = whole(input.people, 1, MAX_GROUP_PEOPLE)
  const nights = whole(input.nights, 0, MAX_NIGHTS)
  const entry = nights > 0 ? people * nights * prices.camping : people * prices.climbing
  const extras = input.extras
    .filter((extra) => extra.name.trim() !== "")
    .slice(0, MAX_EXTRAS)
    .map((extra) => ({ name: extra.name.trim().slice(0, MAX_EXTRA_NAME_LENGTH), amount: whole(extra.price, 0, MAX_EXTRA_PRICE) * (extra.perPerson ? people : 1) }))
  const subtotal = entry + extras.reduce((sum, extra) => sum + extra.amount, 0)
  const discount = Math.round((subtotal * whole(input.discountPercent, 0, MAX_DISCOUNT)) / 100)
  const total = subtotal - discount
  return { entry, extras, subtotal, discount, total, perPerson: Math.ceil(total / people) }
}

// ---------------------------------------------------------------- Pasaporte de noches

export const PASSPORT_LEVELS = [
  { key: "first", nights: 1 },
  { key: "repeat", nights: 3 },
  { key: "resident", nights: 6 },
  { key: "neighbor", nights: 10 },
] as const
export type PassportLevelKey = (typeof PASSPORT_LEVELS)[number]["key"]

export function passportLevel(nights: number): { current: PassportLevelKey | null; next: { key: PassportLevelKey; missing: number } | null } {
  const reached = PASSPORT_LEVELS.filter((level) => nights >= level.nights)
  const next = PASSPORT_LEVELS.find((level) => nights < level.nights)
  return { current: reached.at(-1)?.key ?? null, next: next ? { key: next.key, missing: next.nights - nights } : null }
}

/** Stamps to draw: at least eight, and enough rows to hold the next goal and the nights already earned. */
export const passportStamps = (nights: number) => Math.max(8, Math.ceil((nights + 1) / 4) * 4)
