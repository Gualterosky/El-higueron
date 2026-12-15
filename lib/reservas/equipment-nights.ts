import { sql } from "drizzle-orm"

type Executor = { execute: (query: ReturnType<typeof sql>) => PromiseLike<{ rows: Record<string, unknown>[] }> }

/** Nights on which the equipment of these combos (mattresses…, not tents) no longer fits in the
 *  inventory (migration 0055). Kept apart from occupancy.ts so tests can pass their own database. */
export async function findEquipmentFullNights(db: Executor, combos: unknown, nights: string[]): Promise<string[]> {
  if (nights.length === 0) return []
  const list = sql.join(nights.map((night) => sql`${night}`), sql`, `)
  const { rows } = await db.execute(sql`
    select distinct e.date from camping_night_equipment e
    join camping_equipment_needs(${JSON.stringify(combos)}::jsonb) n on n.model_key = e.model_key
    where e.date in (${list}) and e.booked_units + n.units > camping_equipment_stock(n.model_key)
    order by 1`)
  return rows.map((row) => String(row.date))
}
