import { MAX_NIGHTS, MAX_PEOPLE } from "@/lib/reservas/pricing"
import type { SitePrices } from "@/lib/site-settings/types"

/**
 * Arma tu plan (Beta, system_architecture.md section 45). Pure calculation with the prices of the
 * panel: climbing per person per day, camping per person per night (climbing included) and parking
 * per vehicle for the whole stay. The tent comes from the equipment inventory.
 */

export type PlanInput = {
  people: number
  /** 0 = only the day (climbing); 1 or more = camping that many nights. */
  nights: number
  tents: number
  cars: number
  motorcycles: number
}

export type PlanPrices = SitePrices & {
  /** Price of one tent per night; null while the inventory has none with a price. */
  tentPerNight: number | null
}

export type PlanResult = {
  entry: number
  tents: number | null
  parking: number
  total: number
  /** Total divided by people, rounded up to the peso so that everybody's share covers the total. */
  perPerson: number
  /** Tents were asked for but the inventory has no price: the total does not include them. */
  tentPriceMissing: boolean
}

const whole = (value: number, min: number, max: number) =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, Math.trunc(value))) : min

/** Puts every number of the form inside what the site accepts, so a typed 9999 is not a surprise. */
export function normalizePlan(input: PlanInput): PlanInput {
  const people = whole(input.people, 1, MAX_PEOPLE)
  return {
    people,
    nights: whole(input.nights, 0, MAX_NIGHTS),
    tents: whole(input.tents, 0, people),
    cars: whole(input.cars, 0, people),
    motorcycles: whole(input.motorcycles, 0, people),
  }
}

export function calcPlan(rawInput: PlanInput, prices: PlanPrices): PlanResult {
  const input = normalizePlan(rawInput)
  const camping = input.nights > 0
  const entry = camping
    ? input.people * input.nights * prices.camping
    : input.people * prices.climbing
  const tentPriceMissing = camping && input.tents > 0 && prices.tentPerNight === null
  const tents = !camping || input.tents === 0 ? 0 : prices.tentPerNight === null ? null : input.tents * input.nights * prices.tentPerNight
  const parking = input.cars * prices.parkingCar + input.motorcycles * prices.parkingMotorcycle
  const total = entry + (tents ?? 0) + parking
  return { entry, tents, parking, total, perPerson: Math.ceil(total / input.people), tentPriceMissing }
}

/** Keys of the "what to bring" list, under `Panel.beta.ideas.plan.bring`. General suggestions. */
export function bringList(input: PlanInput): string[] {
  const plan = normalizePlan(input)
  const camping = plan.nights > 0
  return [
    "id",
    "payment",
    "water",
    "sun",
    "layers",
    ...(camping ? ["warm", "light"] : []),
    ...(camping && plan.tents === 0 ? ["tent"] : []),
    "climbing",
  ]
}
