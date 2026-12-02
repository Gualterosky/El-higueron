import { auth } from "@/lib/auth"
import { toNextJsHandler } from "better-auth/next-js"

const handlers = toNextJsHandler(auth)
// Endpoints the site does not use answer 404: see DISABLED_AUTH_PATHS in
// lib/auth/create-auth.ts. That includes the public sign-up, which would skip
// the privacy consent of the registration form.
export const GET = handlers.GET
export const POST = handlers.POST
