import { formatDateTime } from "@/lib/format-date"
import { LEGAL_INFO } from "@/lib/legal-info"
import { escapeHtml, type EmailLocale, type RenderedEmail } from "./templates"

export type SecurityEvent =
  | "password_changed"
  | "password_reset"
  | "login_changed"
  | "account_closed"
  | "account_reopened"
  | "account_deleted"

/** Pure. Says what changed, never the new value: the inbox may belong to someone else by now. */
export function buildSecurityEmail(input: {
  locale: EmailLocale
  event: SecurityEvent
  at: Date
  siteUrl: string
  /** Only for `account_closed`: the last day to recover it. */
  deleteAt?: Date
}): RenderedEmail {
  const { locale, event, at, siteUrl, deleteAt } = input
  const es = locale === "es"
  const until = deleteAt ? formatDateTime(deleteAt, locale) : ""
  const title = {
    password_changed: es ? "Se cambió tu contraseña" : "Your password was changed",
    password_reset: es ? "Tu contraseña fue restablecida" : "Your password was reset",
    login_changed: es ? "Cambiaron tus datos de ingreso" : "Your sign-in details changed",
    account_closed: es ? "Tu cuenta se borrará en 30 días" : "Your account will be deleted in 30 days",
    account_reopened: es ? "Recuperaste tu cuenta" : "You recovered your account",
    account_deleted: es ? "Tu cuenta se borró" : "Your account was deleted",
  }[event]
  const body = {
    password_changed: es
      ? "La contraseña de tu cuenta de El Higuerón cambió y se cerraron las sesiones de otros dispositivos."
      : "The password of your El Higuerón account changed and the sessions on other devices were closed.",
    password_reset: es
      ? "El equipo de El Higuerón le puso una contraseña temporal a tu cuenta y se cerraron sus sesiones."
      : "The El Higuerón team gave your account a temporary password and its sessions were closed.",
    login_changed: es
      ? "Cambió el correo o el teléfono con el que entras a tu cuenta de El Higuerón."
      : "The email or phone you use to sign in to your El Higuerón account changed.",
    account_closed: es
      ? `Cerraste tu cuenta de El Higuerón y quedó bloqueada. Se borrará para siempre después del ${until}. Si cambias de idea, inicia sesión antes de esa fecha y la recuperas.`
      : `You closed your El Higuerón account and it is now blocked. It will be deleted for good after ${until}. If you change your mind, sign in before that date and you will recover it.`,
    account_reopened: es
      ? "Iniciaste sesión a tiempo: tu cuenta de El Higuerón ya no se va a borrar."
      : "You signed in on time: your El Higuerón account will not be deleted.",
    account_deleted: es
      ? "Pasaron los 30 días sin que iniciaras sesión y tu cuenta de El Higuerón se borró para siempre."
      : "The 30 days passed without you signing in and your El Higuerón account was deleted for good.",
  }[event]
  const when = `${es ? "Fecha" : "Date"}: ${formatDateTime(at, locale)} (${es ? "hora de Colombia" : "Colombia time"})`
  // With another email or without an account, recovering the password is not possible.
  const canRecover = event === "password_changed" || event === "password_reset"
  // Signing in is what recovers an account that is being closed.
  const canSignIn = event === "account_closed" || event === "account_reopened"
  const stepEs = canRecover ? "pon una contraseña nueva y " : canSignIn ? "inicia sesión, cambia tu contraseña y " : ""
  const stepEn = canRecover ? "set a new password and " : canSignIn ? "sign in, change your password and " : ""
  const help = es
    ? `Si no fuiste tú, ${stepEs}escríbenos a ${LEGAL_INFO.email} o al ${LEGAL_INFO.phone}.`
    : `If this was not you, ${stepEn}write to us at ${LEGAL_INFO.email} or ${LEGAL_INFO.phone}.`
  const path = canRecover ? "recuperar-contrasena" : event === "account_closed" ? "login" : null
  const label = canRecover
    ? es ? "Poner una contraseña nueva" : "Set a new password"
    : es ? "Iniciar sesión y recuperarla" : "Sign in and recover it"
  const button = path
    ? `<p style="margin:20px 0 0"><a href="${escapeHtml(`${siteUrl}/${locale}/${path}`)}" style="display:inline-block;background:#1f4d3a;color:#ffffff;text-decoration:none;font-size:14px;font-weight:bold;padding:10px 18px;border-radius:8px">${label}</a></p>`
    : ""

  const html = `<!doctype html><html lang="${locale}"><body style="margin:0;padding:24px;background:#f5f1e8;font-family:Arial,Helvetica,sans-serif">
<div style="max-width:580px;margin:0 auto;background:#ffffff;border-radius:12px;overflow:hidden">
<div style="background:#1f4d3a;color:#ffffff;padding:20px 28px"><h1 style="margin:0;font-size:20px;line-height:1.3">${escapeHtml(title)}</h1></div>
<div style="padding:24px 28px;color:#374151;font-size:14px;line-height:1.5">
<p style="margin:0 0 8px">${escapeHtml(body)}</p>
<p style="margin:0 0 16px">${escapeHtml(when)}</p>
<p style="margin:0">${escapeHtml(help)}</p>${button}
<p style="margin:28px 0 0;font-size:12px;color:#6b7280">El Higuerón · elhigueron.xyz</p>
</div></div></body></html>`

  return { subject: `${title} · El Higuerón`, html }
}
