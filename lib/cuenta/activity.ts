import { and, count, eq, inArray, isNotNull, isNull, or } from "drizzle-orm"
import type { db as appDb } from "@/lib/db"
import { boulderPost, campingPost, climbPost, contact, postReply, reservation } from "@/lib/db/schema"

type Db = Pick<typeof appDb, "select">

/**
 * Contacts that belong to a person. Only those its owner proved: an email with a
 * code (section 25), a phone with a WhatsApp message (section 35). Without that,
 * anybody who typed another person's phone would see their bookings.
 * The lists of /cuenta and the counters of its home page use this same rule.
 */
export function userContactIdsQuery({ db }: { db: Db }, userId: string) {
  return db
    .select({ id: contact.id })
    .from(contact)
    .where(
      and(
        eq(contact.userId, userId),
        or(
          and(isNotNull(contact.email), eq(contact.emailVerified, true)),
          and(isNull(contact.email), isNotNull(contact.phone), eq(contact.phoneVerified, true)),
        ),
      ),
    )
}

export type MyActivityCounts = { reservations: number; publications: number }

type Visibility = { muro: boolean; camping: boolean; boulder: boolean; reservas: boolean }

/**
 * Where the buttons of the empty lists of /cuenta lead. Publications are made on the
 * wall, camping and boulder pages: the first one visible. `null` = no button, because
 * the page is switched off in the panel.
 */
export function emptyListLinks(hidden: Visibility) {
  const publish = (["muro", "camping", "boulder"] as const).find((section) => !hidden[section])
  return {
    book: hidden.reservas ? null : ("/reservas" as const),
    publish: publish ? (`/${publish}` as const) : null,
  }
}

/**
 * How many rows /cuenta/reservas and /cuenta/publicaciones list for a person: every
 * booking (any status), and posts of the three families plus replies.
 */
export async function countMyActivity({ db }: { db: Db }, userId: string): Promise<MyActivityCounts> {
  const mine = userContactIdsQuery({ db }, userId)
  const total = async (rows: Promise<{ value: number }[]>) => Number((await rows)[0]?.value ?? 0)

  const [reservations, climb, camping, boulder, replies] = await Promise.all([
    total(db.select({ value: count() }).from(reservation).where(inArray(reservation.contactId, mine))),
    total(db.select({ value: count() }).from(climbPost).where(inArray(climbPost.contactId, mine))),
    total(db.select({ value: count() }).from(campingPost).where(inArray(campingPost.contactId, mine))),
    total(db.select({ value: count() }).from(boulderPost).where(inArray(boulderPost.contactId, mine))),
    total(db.select({ value: count() }).from(postReply).where(inArray(postReply.contactId, mine))),
  ])

  return { reservations, publications: climb + camping + boulder + replies }
}
