"use server"

import { and, asc, count, eq, ne } from "drizzle-orm"
import { z } from "zod"
import { auth } from "@/lib/auth"
import { listClosingAccounts } from "@/lib/auth/close-account"
import { getAdminSession } from "@/lib/auth/guards"
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "@/lib/auth/password-policy"
import { resetPasswordToTemporary } from "@/lib/auth/password-recovery"
import { getNoticeEmail, sendSecurityNotice } from "@/lib/auth/security-notice"
import { removeTwoFactor } from "@/lib/auth/two-factor"
import { db } from "@/lib/db"
import { equipmentComboRental, equipmentItemRental, session, user } from "@/lib/db/schema"
import { ROLES, isRole, type Role } from "@/lib/auth/roles"

/**
 * User management (admin only). Every action starts with getAdminSession().
 *
 * The Better Auth `admin` plugin only grants its permissions to a role literally
 * called "admin", which this app does not use ("administrador"), so calling its
 * endpoints with the caller's headers is always rejected. That is kept on
 * purpose: /api/auth/admin/* stays closed over HTTP, and the checks live here.
 */

export type UserRow = {
  id: string
  name: string
  email: string
  role: Role
  banned: boolean
  /** Second sign-in step on (section 33). */
  twoFactorEnabled: boolean
  /** Day it will be deleted, when its owner closed it. */
  deleteAt?: Date | null
  createdAt: Date
}

type ActionResult<T = undefined> =
  | (T extends undefined ? { ok: true } : { ok: true; data: T })
  | { ok: false; error: string }

const idSchema = z.string().min(1).max(100)

// ── List ──────────────────────────────────────────────────────────────────────

export async function listUsersAction(): Promise<ActionResult<UserRow[]>> {
  if (!(await getAdminSession())) return { ok: false, error: "fetch_failed" }

  try {
    const rows = await db
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        banned: user.banned,
        twoFactorEnabled: user.twoFactorEnabled,
        createdAt: user.createdAt,
      })
      .from(user)
      .orderBy(asc(user.createdAt))

    const closing = await listClosingAccounts({ db }).catch((error: unknown) => {
      // The list is still useful without this.
      console.error("[users] listClosingAccounts failed:", error)
      return new Map<string, Date>()
    })
    const users: UserRow[] = rows.map((r) => ({
      ...r,
      deleteAt: closing.get(r.id) ?? null,
      role: isRole(r.role) ? r.role : "visitante",
    }))

    return { ok: true, data: users }
  } catch (error) {
    console.error("[users] listUsersAction failed:", error)
    return { ok: false, error: "fetch_failed" }
  }
}

// ── Create ────────────────────────────────────────────────────────────────────

const createUserSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().toLowerCase().email().max(200),
  password: z.string().min(MIN_PASSWORD_LENGTH).max(MAX_PASSWORD_LENGTH),
  role: z.enum(ROLES),
  mustChangePassword: z.boolean(),
})

export type CreateUserInput = z.infer<typeof createUserSchema>

export async function createUserAction(
  input: CreateUserInput,
): Promise<ActionResult<UserRow>> {
  if (!(await getAdminSession())) return { ok: false, error: "create_failed" }

  const parsed = createUserSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: "create_failed" }
  const data = parsed.data

  try {
    const [existing] = await db
      .select({ id: user.id })
      .from(user)
      .where(eq(user.email, data.email))
      .limit(1)
    if (existing) return { ok: false, error: "email_taken" }

    // Called without headers = trusted server call (authorization checked above).
    // It creates the user WITHOUT opening a session for it.
    const result = await auth.api.createUser({
      body: {
        name: data.name,
        email: data.email,
        password: data.password,
        // The plugin types `role` as "user" | "admin", but it just writes the
        // string to the column, whose union is defined in lib/auth.ts.
        role: data.role as "user" | "admin",
        data: {
          mustChangePassword: data.mustChangePassword,
          emailVerified: true,
        },
      },
    })

    if (!result?.user?.id) return { ok: false, error: "create_failed" }

    return {
      ok: true,
      data: {
        id: result.user.id,
        name: data.name,
        email: data.email,
        role: data.role,
        banned: false,
        twoFactorEnabled: false,
        createdAt: new Date(result.user.createdAt),
      },
    }
  } catch (error) {
    console.error("[users] createUserAction failed:", error)
    const message = error instanceof Error ? error.message.toLowerCase() : ""
    const taken = ["unique", "duplicate", "already exists"].some((text) => message.includes(text))
    return { ok: false, error: taken ? "email_taken" : "create_failed" }
  }
}

// ── Update ────────────────────────────────────────────────────────────────────

const updateUserSchema = z.object({
  id: idSchema,
  role: z.enum(ROLES),
  banned: z.boolean(),
})

export type UpdateUserInput = z.infer<typeof updateUserSchema>

export async function updateUserAction(
  input: UpdateUserInput,
): Promise<ActionResult> {
  if (!(await getAdminSession())) return { ok: false, error: "update_failed" }

  const parsed = updateUserSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: "update_failed" }
  const data = parsed.data

  try {
    const [current] = await db
      .select({ role: user.role })
      .from(user)
      .where(eq(user.id, data.id))
      .limit(1)
    if (!current) return { ok: false, error: "update_failed" }

    // The panel resets passwords, removes the second step and deletes only accounts that are
    // not administrators. If it could lower an administrator to staff, one administrator
    // could take another's account (lower, reset, raise again). Their role changes by script.
    if (current.role === "administrador" && data.role !== "administrador") {
      return { ok: false, error: "admin_role_locked" }
    }

    // Never leave the site without a working administrator.
    const losesAdminAccess = data.role !== "administrador" || data.banned
    if (current.role === "administrador" && losesAdminAccess) {
      const [others] = await db
        .select({ total: count() })
        .from(user)
        .where(
          and(eq(user.role, "administrador"), eq(user.banned, false), ne(user.id, data.id)),
        )
      if (others.total === 0) return { ok: false, error: "last_admin" }
    }

    const update = db
      .update(user)
      .set({ role: data.role, banned: data.banned, updatedAt: new Date() })
      .where(eq(user.id, data.id))

    // A blocked account must lose the sessions it already has open.
    if (data.banned) {
      await db.batch([update, db.delete(session).where(eq(session.userId, data.id))])
    } else {
      await update
    }

    return { ok: true }
  } catch (error) {
    console.error("[users] updateUserAction failed:", error)
    return { ok: false, error: "update_failed" }
  }
}

// ── Reset password ────────────────────────────────────────────────────────────

/** The temporary password is returned once: it is not stored nor written to any log. */
export async function resetUserPasswordAction(
  id: string,
): Promise<ActionResult<{ temporaryPassword: string }>> {
  if (!(await getAdminSession())) return { ok: false, error: "reset_failed" }
  if (!idSchema.safeParse(id).success) return { ok: false, error: "reset_failed" }

  try {
    const result = await resetPasswordToTemporary({ auth, db }, id)
    if (!result.ok) return result
    sendSecurityNotice(await getNoticeEmail(id), "password_reset")
    return { ok: true, data: { temporaryPassword: result.temporaryPassword } }
  } catch (error) {
    console.error("[users] resetUserPasswordAction failed:", error)
    return { ok: false, error: "reset_failed" }
  }
}

// ── Remove the second step (lost phone) ──────────────────────────────────────

/**
 * For a staff member who lost the phone and the backup codes. Not for administrators:
 * the main one uses a backup code or `pnpm auth:quitar-segundo-paso` (section 33).
 */
export async function removeUserTwoFactorAction(id: string): Promise<ActionResult> {
  const admin = await getAdminSession()
  if (!admin) return { ok: false, error: "remove_2fa_failed" }
  if (!idSchema.safeParse(id).success || id === admin.user.id) return { ok: false, error: "remove_2fa_failed" }

  try {
    const [target] = await db
      .select({ role: user.role, twoFactorEnabled: user.twoFactorEnabled })
      .from(user)
      .where(eq(user.id, id))
      .limit(1)
    if (!target || target.role === "administrador") return { ok: false, error: "remove_2fa_failed" }
    // Nothing to remove: the row may be left from a setup that was never confirmed.
    await removeTwoFactor({ db }, id)
    if (target.twoFactorEnabled) sendSecurityNotice(await getNoticeEmail(id), "two_factor_removed")
    return { ok: true }
  } catch (error) {
    console.error("[users] removeUserTwoFactorAction failed:", error)
    return { ok: false, error: "remove_2fa_failed" }
  }
}

// ── Delete ────────────────────────────────────────────────────────────────────

export async function deleteUserAction(id: string): Promise<ActionResult> {
  if (!(await getAdminSession())) return { ok: false, error: "delete_failed" }
  if (!idSchema.safeParse(id).success) return { ok: false, error: "delete_failed" }

  try {
    const [target] = await db
      .select({ role: user.role })
      .from(user)
      .where(eq(user.id, id))
      .limit(1)
    if (!target) return { ok: false, error: "delete_failed" }
    if (target.role === "administrador") return { ok: false, error: "cannot_delete_admin" }

    // Rentals keep their history, but the FK to the person who registered them
    // has no ON DELETE rule: without this, deleting that staff user always failed.
    await db.batch([
      db
        .update(equipmentItemRental)
        .set({ registeredByUserId: null })
        .where(eq(equipmentItemRental.registeredByUserId, id)),
      db
        .update(equipmentComboRental)
        .set({ registeredByUserId: null })
        .where(eq(equipmentComboRental.registeredByUserId, id)),
      db.delete(user).where(eq(user.id, id)),
    ])

    return { ok: true }
  } catch (error) {
    console.error("[users] deleteUserAction failed:", error)
    return { ok: false, error: "delete_failed" }
  }
}
