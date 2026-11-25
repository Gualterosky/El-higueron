import { auth } from "@/lib/auth"
import { toNextJsHandler } from "better-auth/next-js"
import { NextResponse } from "next/server"

const handlers = toNextJsHandler(auth)
export const GET = handlers.GET

export function POST(request: Request) {
  // The public Better Auth endpoint bypasses the registration action's consent check.
  // Server-side auth.api.signUpEmail calls do not use this HTTP handler.
  if (new URL(request.url).pathname.replace(/\/$/, "") === "/api/auth/sign-up/email") {
    return NextResponse.json({ error: "Use the registration form" }, { status: 403 })
  }
  return handlers.POST(request)
}
