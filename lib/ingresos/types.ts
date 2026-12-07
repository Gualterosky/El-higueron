/**
 * Visitor entries ("Ingresos"): each row is one group that arrived at the park,
 * registered by admin or staff from the panel. See system_architecture.md 6.c.
 *
 * - `escalada`: sport climbing only, paid per person for the whole day (one day).
 * - `boulder`: bouldering only; same rules and tariff as climbing.
 * - `camping`: paid per person per night; climbing is included in the price,
 *   so `climbers` only records how many of the group also climbed.
 */
export const VISITOR_ACTIVITIES = ["escalada", "boulder", "camping"] as const

export type VisitorActivity = (typeof VISITOR_ACTIVITIES)[number]

export function isVisitorActivity(value: unknown): value is VisitorActivity {
  return (VISITOR_ACTIVITIES as readonly unknown[]).includes(value)
}

/** One registered group, as the panel receives it (lib/ingresos/queries.ts). */
export type VisitorEntryRow = {
  id: string
  activity: VisitorActivity
  people: number
  /** How many of the group climbed. Always `people` for "escalada" and "boulder". */
  climbers: number
  /** ISO date (YYYY-MM-DD) of arrival. */
  entryDate: string
  /** "HH:MM", 24 h, Colombia time. "" when unknown (imported history). */
  entryTime: string
  /** ISO date; only for camping (null for climbing and boulder). */
  departureDate: string | null
  /** Camping nights; 0 for climbing and boulder (one day). */
  nights: number
  /** Tariff in force when it was registered: per person per day or per night. */
  unitPrice: number
  /** What the tariff says the group owes. */
  expectedTotal: number
  /** What the group actually paid (discounts, courtesies…). */
  amountPaid: number
  notes: string
  registeredByName: string | null
  createdAt: string
}

/** Limits shared by the form and the Server Actions. */
export const VISITOR_LIMITS = {
  maxPeople: 500,
  maxNights: 60,
  maxAmount: 100_000_000,
  maxNotes: 500,
} as const
