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

/** Saying yes again to the same notice adds nothing: the first record stays (unique index). */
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
  }).onConflictDoNothing()
}
