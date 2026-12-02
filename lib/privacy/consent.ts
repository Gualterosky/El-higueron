import { and, eq } from "drizzle-orm"
import { db } from "@/lib/db"
import { privacyConsent } from "@/lib/db/schema"
import { PRIVACY_POLICY_VERSION } from "@/lib/privacy/policy"

export type ConsentSubject =
  | "registro"
  | "reserva"
  | "muro"
  | "camping"
  | "boulder"
  | "equipos"
  | "comunidad"
  | "reply"
  | "chat"

export function consentInsert(
  subjectType: ConsentSubject,
  subjectId: string,
  purpose: "data_processing" | "public_contact" = "data_processing",
) {
  return db.insert(privacyConsent).values({
    id: crypto.randomUUID(),
    subjectType,
    subjectId,
    purpose,
    policyVersion: PRIVACY_POLICY_VERSION,
  })
}

/** Records a chat authorization once per conversation and notice version,
 *  instead of one identical row per message. */
export async function ensureChatConsent(sessionId: string): Promise<void> {
  const [existing] = await db
    .select({ id: privacyConsent.id })
    .from(privacyConsent)
    .where(
      and(
        eq(privacyConsent.subjectType, "chat"),
        eq(privacyConsent.subjectId, sessionId),
        eq(privacyConsent.policyVersion, PRIVACY_POLICY_VERSION),
      ),
    )
    .limit(1)
  if (!existing) await consentInsert("chat", sessionId)
}
