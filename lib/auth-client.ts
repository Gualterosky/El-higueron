"use client"

import { createAuthClient } from "better-auth/react"
import { inferAdditionalFields } from "better-auth/client/plugins"
import { phoneNumberClient, twoFactorClient } from "better-auth/client/plugins"
import type { auth } from "@/lib/auth"

export const authClient = createAuthClient({
  // twoFactorClient without a page: the login form shows the code step itself
  // when the answer says `twoFactorRedirect` (components/auth/login-form.tsx).
  plugins: [inferAdditionalFields<typeof auth>(), phoneNumberClient(), twoFactorClient()],
})

export const { signIn, signUp, signOut, useSession } = authClient
