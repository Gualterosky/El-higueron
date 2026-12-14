"use server"

import { z } from "zod"
import { getAdminSession } from "@/lib/auth/guards"
import {
  isContentSection,
  setHiddenSection,
  setSeason,
  setMaintenanceMode,
  setSitePrices,
  setCampingCapacity,
  setPendingReservationHours,
  setGroupBookingRules,
  setOpeningHours,
  type ContentSection,
} from "@/lib/site-settings"
import {
  isOpeningHours,
  isSeason,
  type OpeningHours,
  type Season,
  type SitePrices,
} from "@/lib/site-settings/types"
import { hasDatabaseError } from "@/lib/reservas/db-errors"
import { GROUP_PENDING_HOURS_OPTIONS, PENDING_HOURS_OPTIONS } from "@/lib/reservas/types"
import { MAX_ADVANCE_DAYS, MAX_NIGHTS } from "@/lib/reservas/pricing"

const groupBookingRulesSchema = z.object({
  maxOnlineNights: z.number().int().min(1).max(MAX_NIGHTS),
  maxAdvanceDays: z.number().int().min(1).max(MAX_ADVANCE_DAYS),
  groupSize: z.number().int().min(2).max(500).nullable(),
  groupPendingHours: z
    .number()
    .refine((hours) => (GROUP_PENDING_HOURS_OPTIONS as readonly number[]).includes(hours))
    .nullable(),
})

export type SetGroupBookingRulesResult =
  | { ok: true }
  | { ok: false; error: "unauthorized" | "invalid" | "failed" }

/** Most nights on the web and the group rule (Panel > Contenido, migration 0041). */
export async function setGroupBookingRulesAction(input: unknown): Promise<SetGroupBookingRulesResult> {
  if (!(await getAdminSession())) return { ok: false, error: "unauthorized" }
  const parsed = groupBookingRulesSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: "invalid" }
  try {
    await setGroupBookingRules(parsed.data)
    return { ok: true }
  } catch (error) {
    console.error("[reservas] setGroupBookingRulesAction failed:", error)
    return { ok: false, error: "failed" }
  }
}

const priceSchema = z.number().int().min(0).max(1_000_000)

const sitePricesSchema = z.object({
  climbing: priceSchema,
  camping: priceSchema,
  parkingCar: priceSchema,
  parkingMotorcycle: priceSchema,
})

export type SetSitePricesResult =
  | { ok: true; prices: SitePrices }
  | { ok: false; error: "unauthorized" | "invalid_price" | "failed" }

export type SetCampingCapacityResult =
  | { ok: true; capacity: number | null }
  | { ok: false; error: "unauthorized" | "invalid_capacity" | "reconcile_required" | "below_booked" | "failed" }

export type SetMaintenanceModeResult =
  | { ok: true; maintenanceMode: boolean }
  | { ok: false; error: "unauthorized" | "failed" }

export type SetHiddenSectionResult =
  | { ok: true; section: ContentSection; hidden: boolean }
  | { ok: false; error: "unauthorized" | "failed" | "invalid_section" }

export type SetSeasonResult =
  | { ok: true; season: Season }
  | { ok: false; error: "unauthorized" | "failed" }

export async function setSeasonAction(season: Season): Promise<SetSeasonResult> {
  if (!(await getAdminSession())) return { ok: false, error: "unauthorized" }
  if (!isSeason(season)) return { ok: false, error: "failed" }

  try {
    await setSeason(season)
    return { ok: true, season }
  } catch (error) {
    console.error("[site-settings] setSeasonAction failed:", error)
    return { ok: false, error: "failed" }
  }
}

export async function setSitePricesAction(input: SitePrices): Promise<SetSitePricesResult> {
  if (!(await getAdminSession())) return { ok: false, error: "unauthorized" }

  const parsed = sitePricesSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: "invalid_price" }

  try {
    await setSitePrices(parsed.data)
    return { ok: true, prices: parsed.data }
  } catch (error) {
    console.error("[site-settings] setSitePricesAction failed:", error)
    return { ok: false, error: "failed" }
  }
}

export type SetOpeningHoursResult =
  | { ok: true; hours: OpeningHours }
  | { ok: false; error: "unauthorized" | "invalid_hours" | "failed" }

export async function setOpeningHoursAction(input: OpeningHours): Promise<SetOpeningHoursResult> {
  if (!(await getAdminSession())) return { ok: false, error: "unauthorized" }
  // Only the four times: nothing else from the client reaches the database.
  const hours = {
    weekdays: { open: input?.weekdays?.open, close: input?.weekdays?.close },
    weekends: { open: input?.weekends?.open, close: input?.weekends?.close },
  }
  if (!isOpeningHours(hours)) return { ok: false, error: "invalid_hours" }

  try {
    await setOpeningHours(hours)
    return { ok: true, hours }
  } catch (error) {
    console.error("[site-settings] setOpeningHoursAction failed:", error)
    return { ok: false, error: "failed" }
  }
}

export async function setCampingCapacityAction(capacity: number | null): Promise<SetCampingCapacityResult> {
  if (!(await getAdminSession())) return { ok: false, error: "unauthorized" }
  if (!z.number().int().min(1).max(500).nullable().safeParse(capacity).success) {
    return { ok: false, error: "invalid_capacity" }
  }
  try {
    await setCampingCapacity(capacity)
    return { ok: true, capacity }
  } catch (error) {
    if (hasDatabaseError(error, "camping_legacy_unallocated")) return { ok: false, error: "reconcile_required" }
    if (hasDatabaseError(error, "camping_capacity_below_booked")) return { ok: false, error: "below_booked" }
    console.error("[reservas] setCampingCapacityAction failed:", error)
    return { ok: false, error: "failed" }
  }
}

export type SetPendingHoursResult =
  | { ok: true }
  | { ok: false; error: "unauthorized" | "failed" }

export async function setPendingReservationHoursAction(
  hours: number | null,
): Promise<SetPendingHoursResult> {
  if (!(await getAdminSession())) return { ok: false, error: "unauthorized" }
  if (hours !== null && !(PENDING_HOURS_OPTIONS as readonly number[]).includes(hours)) {
    return { ok: false, error: "failed" }
  }
  try {
    await setPendingReservationHours(hours)
    return { ok: true }
  } catch (error) {
    console.error("[reservas] setPendingReservationHoursAction failed:", error)
    return { ok: false, error: "failed" }
  }
}

export async function setMaintenanceModeAction(
  enabled: boolean,
): Promise<SetMaintenanceModeResult> {
  if (!(await getAdminSession())) {
    return { ok: false, error: "unauthorized" }
  }
  if (typeof enabled !== "boolean") return { ok: false, error: "failed" }

  try {
    await setMaintenanceMode(enabled)
    return { ok: true, maintenanceMode: enabled }
  } catch (error) {
    console.error("[site-settings] setMaintenanceModeAction failed:", error)
    return { ok: false, error: "failed" }
  }
}

export async function setHiddenSectionAction(
  section: string,
  hidden: boolean,
): Promise<SetHiddenSectionResult> {
  if (!(await getAdminSession())) {
    return { ok: false, error: "unauthorized" }
  }

  if (!isContentSection(section)) {
    return { ok: false, error: "invalid_section" }
  }
  if (typeof hidden !== "boolean") return { ok: false, error: "failed" }

  try {
    await setHiddenSection(section, hidden)
    return { ok: true, section, hidden }
  } catch (error) {
    console.error("[site-settings] setHiddenSectionAction failed:", error)
    return { ok: false, error: "failed" }
  }
}
