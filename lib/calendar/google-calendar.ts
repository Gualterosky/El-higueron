import "server-only"
import { JWT, OAuth2Client } from "google-auth-library"
import type { ReservationRow } from "@/lib/reservas/queries"

const CALENDAR_SCOPE = "https://www.googleapis.com/auth/calendar.events"

export function hasCalendarCredentials(): boolean {
  return Boolean(process.env.GOOGLE_CALENDAR_ID &&
    ((process.env.GOOGLE_CALENDAR_CLIENT_EMAIL && process.env.GOOGLE_CALENDAR_PRIVATE_KEY) ||
      (process.env.GOOGLE_OAUTH_CLIENT_ID && process.env.GOOGLE_OAUTH_CLIENT_SECRET && process.env.GOOGLE_OAUTH_REFRESH_TOKEN)))
}

/** Feature flag for the unfinished Calendar projection. Credentials alone do not enable it. */
export function isCalendarSyncEnabled(): boolean {
  return process.env.GOOGLE_CALENDAR_ENABLED === "true" && hasCalendarCredentials()
}

async function accessToken(): Promise<string> {
  let token: string | null | undefined
  if (process.env.GOOGLE_OAUTH_CLIENT_ID && process.env.GOOGLE_OAUTH_CLIENT_SECRET && process.env.GOOGLE_OAUTH_REFRESH_TOKEN) {
    const client = new OAuth2Client(process.env.GOOGLE_OAUTH_CLIENT_ID, process.env.GOOGLE_OAUTH_CLIENT_SECRET)
    client.setCredentials({ refresh_token: process.env.GOOGLE_OAUTH_REFRESH_TOKEN })
    token = (await client.getAccessToken()).token
  } else {
    const client = new JWT({
      email: process.env.GOOGLE_CALENDAR_CLIENT_EMAIL,
      key: process.env.GOOGLE_CALENDAR_PRIVATE_KEY?.replace(/\\n/g, "\n"),
      scopes: [CALENDAR_SCOPE],
      subject: process.env.GOOGLE_CALENDAR_IMPERSONATE || undefined,
    })
    token = (await client.getAccessToken()).token
  }
  if (!token) throw new Error("calendar_auth_failed")
  return token
}

class CalendarHttpError extends Error {
  constructor(readonly status: number) {
    super(`calendar_http_${status}`)
  }
}

async function calendarRequest(
  method: string,
  eventId?: string,
  body?: Record<string, unknown>,
  query?: string,
): Promise<{ id?: string; extendedProperties?: { private?: { reservationId?: string } } }> {
  const url = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(process.env.GOOGLE_CALENDAR_ID!)}/events${eventId ? `/${encodeURIComponent(eventId)}` : ""}${query ? `?${query}` : ""}`
  const response = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${await accessToken()}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(12_000),
  })
  if (!response.ok) throw new CalendarHttpError(response.status)
  return response.status === 204 ? {} : response.json()
}

function eventBody(booking: ReservationRow) {
  return {
    summary: `${booking.status === "confirmed" ? "Confirmada" : "Pre-reserva"} camping · ${booking.numberOfPeople} personas`,
    description: `Reserva interna ${booking.id}. El cupo numérico se controla en Neon.`,
    start: { date: booking.arrivalDate },
    end: { date: booking.departureDate },
    transparency: "opaque",
    visibility: "private",
    extendedProperties: { private: { reservationId: booking.id } },
  }
}

/** An event is an operational mirror, never the authority for remaining capacity. */
export async function syncCalendarEvent(booking: ReservationRow): Promise<void> {
  if (!isCalendarSyncEnabled()) throw new Error("calendar_not_configured")
  const eventId = booking.calendarEventId
  if (!eventId) return // Historical reservations never acquired a calendar event.
  if (booking.status === "cancelled") {
    let existing: Awaited<ReturnType<typeof calendarRequest>>
    try {
      existing = await calendarRequest("GET", eventId)
    } catch (error) {
      if (error instanceof CalendarHttpError && error.status === 404) {
        // 404 may mean an invalid calendarId, not just a missing event.
        await calendarRequest("GET", undefined, undefined, "maxResults=1")
        return
      }
      throw error
    }
    if (existing.extendedProperties?.private?.reservationId !== booking.id) {
      throw new Error("calendar_event_id_conflict")
    }
    try {
      await calendarRequest("DELETE", eventId)
    } catch (error) {
      if (!(error instanceof CalendarHttpError && error.status === 404)) throw error
    }
    return
  }
  if (booking.type !== "camping" || !booking.departureDate) return

  try {
    await calendarRequest("POST", undefined, { id: eventId, ...eventBody(booking) })
  } catch (error) {
    if (!(error instanceof CalendarHttpError && error.status === 409)) throw error
    const existing = await calendarRequest("GET", eventId)
    if (existing.extendedProperties?.private?.reservationId !== booking.id) {
      throw new Error("calendar_event_id_conflict")
    }
  }
  await calendarRequest("PATCH", eventId, eventBody(booking))
}
