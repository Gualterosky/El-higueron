"use server"

import { and, asc, count, eq, ne } from "drizzle-orm"
import { z } from "zod"
import { auth } from "@/lib/auth"
import { getAdminSession } from "@/lib/auth/guards"
import { db } from "@/lib/db"
import { equipmentItemRental, session, user } from "@/lib/db/schema"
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
        createdAt: user.createdAt,
      })
      .from(user)
      .orderBy(asc(user.createdAt))

    const users: UserRow[] = rows.map((r) => ({
      ...r,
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
  // Same bounds as Better Auth (lib/auth.ts minPasswordLength / default max).
  password: z.string().min(7).max(128),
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

export async function resetUserPasswordAction(id: string): Promise<ActionResult> {
  if (!(await getAdminSession())) return { ok: false, error: "reset_failed" }
  if (!idSchema.safeParse(id).success) return { ok: false, error: "reset_failed" }

  try {
    // The target's role decides which default password to use.
    const [target] = await db
      .select({ role: user.role })
      .from(user)
      .where(eq(user.id, id))
      .limit(1)

    if (!target || target.role === "administrador") return { ok: false, error: "reset_failed" }

    const defaultPassword =
      target.role === "staff"
        ? process.env.DEFAULT_PASSWORD_STAFF
        : process.env.DEFAULT_PASSWORD_VISITANTE

    if (!defaultPassword) return { ok: false, error: "no_default_password" }

    const { internalAdapter, password } = await auth.$context
    const hashed = await password.hash(defaultPassword)
    const accounts = await internalAdapter.findAccounts(id)
    if (accounts.some((item) => item.providerId === "credential")) {
      await internalAdapter.updatePassword(id, hashed)
    } else {
      await internalAdapter.createAccount({
        userId: id,
        providerId: "credential",
        accountId: id,
        password: hashed,
      })
    }

    // Force a password change on next login and close sessions opened with the
    // old password.
    await db.batch([
      db
        .update(user)
        .set({ mustChangePassword: true, updatedAt: new Date() })
        .where(eq(user.id, id)),
      db.delete(session).where(eq(session.userId, id)),
    ])

    return { ok: true }
  } catch (error) {
    console.error("[users] resetUserPasswordAction failed:", error)
    return { ok: false, error: "reset_failed" }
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
      db.delete(user).where(eq(user.id, id)),
    ])

    return { ok: true }
  } catch (error) {
    console.error("[users] deleteUserAction failed:", error)
    return { ok: false, error: "delete_failed" }
  }
}
