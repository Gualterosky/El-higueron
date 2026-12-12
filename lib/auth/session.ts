import { cache } from "react"
import { headers } from "next/headers"
import { redirect, unstable_rethrow } from "next/navigation"
import { isAPIError } from "better-auth/api"
import { auth } from "@/lib/auth"
import { readWithRetry, type RetryResult } from "@/lib/auth/retry"
import {
  homePathForRole,
  isRole,
  type Role,
} from "@/lib/auth/roles"
import { needsTwoFactorSetup } from "@/lib/auth/two-factor-policy"

export type AppUser = {
  id: string
  name: string
  email: string
  image?: string | null
  role: Role
  mustChangePassword: boolean
  /** Second sign-in step (section 33). Administrators cannot use the panel without it. */
  twoFactorEnabled: boolean
}

export type AppSession = {
  session: {
    id: string
    token: string
    userId: string
    expiresAt: Date
    /** When this sign-in happened (a refresh of the expiry does not change it). */
    createdAt?: Date
  }
  user: AppUser
}

function toAppSession(
  raw: NonNullable<Awaited<ReturnType<typeof auth.api.getSession>>>,
): AppSession {
  const role = isRole(raw.user.role) ? raw.user.role : "visitante"
  return {
    session: {
      id: raw.session.id,
      token: raw.session.token,
      userId: raw.session.userId,
      expiresAt: raw.session.expiresAt,
      createdAt: raw.session.createdAt ? new Date(raw.session.createdAt) : undefined,
    },
    user: {
      id: raw.user.id,
      name: raw.user.name,
      email: raw.user.email,
      image: raw.user.image,
      role,
      mustChangePassword: Boolean(raw.user.mustChangePassword),
      twoFactorEnabled: Boolean(raw.user.twoFactorEnabled),
    },
  }
}

/** Thrown when the database did not answer: nobody knows if there is a session. */
export class SessionUnavailableError extends Error {
  constructor() {
    super("The session could not be checked because the database did not answer.")
    this.name = "SessionUnavailableError"
  }
}

/** Deduped per request: layout and page both check the session, one DB read. */
const readSession = cache(async (): Promise<RetryResult<AppSession | null>> => {
  // Must stay outside readWithRetry so Next.js can opt the route into dynamic rendering.
  const requestHeaders = await headers()

  const result = await readWithRetry<AppSession | null>(
    async () => {
      try {
        const raw = await auth.api.getSession({ headers: requestHeaders })
        // Better Auth only blocks banned users at sign-in; a session opened before
        // the ban must stop working too.
        return raw && !raw.user.banned ? toAppSession(raw) : null
      } catch (error) {
        // The session was deleted while it was being read: a real answer.
        if (isAPIError(error) && error.status === "UNAUTHORIZED") return null
        throw error
      }
    },
    // Let Next.js control-flow errors through (dynamic bailout, redirect, notFound).
    { rethrow: unstable_rethrow },
  )

  if (!result.ok) console.error("[auth] session check failed twice:", result.error)
  return result
})

/** Session, or `null` if there is none or it could not be checked. Never grants access on failure. */
export async function getSession(): Promise<AppSession | null> {
  const result = await readSession()
  return result.ok ? result.value : null
}

/** Pages only. If the database fails it throws (error.tsx) instead of sending to /login. */
export async function requireSession(locale: string): Promise<AppSession> {
  const result = await readSession()
  if (!result.ok) {
    throw new SessionUnavailableError()
  }
  if (!result.value) {
    redirect(`/${locale}/login`)
  }
  return result.value
}

export async function requireRole(
  locale: string,
  allowed: Role[],
): Promise<AppSession> {
  const session = await requireSession(locale)

  if (session.user.mustChangePassword) {
    redirect(`/${locale}/cambiar-contrasena`)
  }

  // Before the role check: an administrator without it may not see any panel.
  if (needsTwoFactorSetup(session.user)) {
    redirect(`/${locale}/segundo-paso`)
  }

  if (!allowed.includes(session.user.role)) {
    redirect(`/${locale}${homePathForRole(session.user.role)}`)
  }

  return session
}

export async function requirePasswordChange(locale: string): Promise<AppSession> {
  const session = await requireSession(locale)
  if (!session.user.mustChangePassword) {
    redirect(`/${locale}${homePathForRole(session.user.role)}`)
  }
  return session
}

/** Only for /segundo-paso: an account that must turn on the second step and has not yet. */
export async function requireTwoFactorSetup(locale: string): Promise<AppSession> {
  const session = await requireSession(locale)
  if (session.user.mustChangePassword) {
    redirect(`/${locale}/cambiar-contrasena`)
  }
  if (!needsTwoFactorSetup(session.user)) {
    redirect(`/${locale}${homePathForRole(session.user.role)}`)
  }
  return session
}
