"use server"

import { randomUUID } from "crypto"
import { revalidatePath } from "next/cache"
import { eq } from "drizzle-orm"
import { z } from "zod"
import { db } from "@/lib/db"
import { wallMaintenanceLog } from "@/lib/db/schema"
import { getAdminSession } from "@/lib/auth/guards"
import { pastOrTodayDateSchema } from "@/lib/date"
import { getMuroRoute } from "@/lib/muro/routes"
import { boundedArray } from "@/lib/validation"
import {
  ANCHOR_TYPES,
  MAX_BOLT_NUMBER,
  MAX_NOTES_LENGTH,
  WALL_INAUGURATION_DATE,
  getRouteBoltCount,
} from "@/lib/muro/bitacora/types"

/**
 * Server actions for the wall maintenance log (Bitácora del Muro).
 * Admin only — see system_architecture.md sections 4 and 18.
 */

type WallLogError = "unauthorized" | "validation" | "not_found" | "failed"

export type WallLogResult = { ok: true } | { ok: false; error: WallLogError }

const entrySchema = z
  .object({
    routeId: z.string().trim(),
    boltNumbers: boundedArray(z.number().int().min(1).max(MAX_BOLT_NUMBER), MAX_BOLT_NUMBER, 1),
    changeDate: pastOrTodayDateSchema.refine((value) => value >= WALL_INAUGURATION_DATE),
    anchorType: z.enum(ANCHOR_TYPES).nullish(),
    notes: z.string().trim().max(MAX_NOTES_LENGTH).default(""),
  })
  .superRefine((data, ctx) => {
    const route = getMuroRoute(data.routeId)
    if (!route) {
      ctx.addIssue({ code: "custom", path: ["routeId"] })
      return
    }
    if (new Set(data.boltNumbers).size !== data.boltNumbers.length) {
      ctx.addIssue({ code: "custom", path: ["boltNumbers"] })
    }
    const count = getRouteBoltCount(route)
    if (count !== null && data.boltNumbers.some((n) => n > count)) {
      ctx.addIssue({ code: "custom", path: ["boltNumbers"] })
    }
  })

export type WallLogInput = z.input<typeof entrySchema>

function normalize(data: z.output<typeof entrySchema>) {
  return {
    routeId: data.routeId,
    boltNumbers: [...data.boltNumbers].sort((a, b) => a - b),
    changeDate: data.changeDate,
    anchorType: data.anchorType ?? null,
    notes: data.notes,
  }
}

function revalidateWallLog() {
  revalidatePath("/", "layout")
}

export async function createWallLogEntryAction(input: WallLogInput): Promise<WallLogResult> {
  const session = await getAdminSession()
  if (!session) return { ok: false, error: "unauthorized" }

  const parsed = entrySchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: "validation" }

  try {
    await db.insert(wallMaintenanceLog).values({
      id: randomUUID(),
      ...normalize(parsed.data),
      createdByUserId: session.user.id,
    })
    revalidateWallLog()
    return { ok: true }
  } catch (error) {
    console.error("[bitacora-muro] createWallLogEntryAction failed:", error)
    return { ok: false, error: "failed" }
  }
}

export async function updateWallLogEntryAction(
  id: string,
  input: WallLogInput,
): Promise<WallLogResult> {
  if (!(await getAdminSession())) return { ok: false, error: "unauthorized" }

  const parsed = entrySchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: "validation" }

  try {
    const result = await db
      .update(wallMaintenanceLog)
      .set({ ...normalize(parsed.data), updatedAt: new Date() })
      .where(eq(wallMaintenanceLog.id, id))
      .returning({ id: wallMaintenanceLog.id })
    if (result.length === 0) return { ok: false, error: "not_found" }
    revalidateWallLog()
    return { ok: true }
  } catch (error) {
    console.error("[bitacora-muro] updateWallLogEntryAction failed:", error)
    return { ok: false, error: "failed" }
  }
}

export async function deleteWallLogEntryAction(id: string): Promise<WallLogResult> {
  if (!(await getAdminSession())) return { ok: false, error: "unauthorized" }

  try {
    const result = await db
      .delete(wallMaintenanceLog)
      .where(eq(wallMaintenanceLog.id, id))
      .returning({ id: wallMaintenanceLog.id })
    if (result.length === 0) return { ok: false, error: "not_found" }
    revalidateWallLog()
    return { ok: true }
  } catch (error) {
    console.error("[bitacora-muro] deleteWallLogEntryAction failed:", error)
    return { ok: false, error: "failed" }
  }
}
