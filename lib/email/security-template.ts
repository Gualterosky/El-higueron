import { formatDateTime } from "@/lib/format-date"
import { LEGAL_INFO } from "@/lib/legal-info"
import { escapeHtml, type EmailLocale, type RenderedEmail } from "./templates"

export type SecurityEvent =
  | "password_changed"
  | "password_reset"
  | "login_changed"
  | "phone_recovery_approved"
  | "email_in_use"
  | "account_closed"
  | "account_reopened"
  | "account_deleted"
  | "two_factor_enabled"
  | "two_factor_disabled"
  | "two_factor_removed"
  | "backup_codes_renewed"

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
    phone_recovery_approved: es ? "Aprobaron recuperar tu contraseña por teléfono" : "Recovering your password by phone was approved",
    email_in_use: es ? "Intentaron usar tu correo en otra cuenta" : "Someone tried to use your email on another account",
    account_closed: es ? "Tu cuenta se borrará en 30 días" : "Your account will be deleted in 30 days",
    account_reopened: es ? "Recuperaste tu cuenta" : "You recovered your account",
    account_deleted: es ? "Tu cuenta se borró" : "Your account was deleted",
    two_factor_enabled: es ? "Activaste el segundo paso de ingreso" : "You turned on the second sign-in step",
    two_factor_disabled: es ? "Desactivaste el segundo paso de ingreso" : "You turned off the second sign-in step",
    two_factor_removed: es ? "Se quitó tu segundo paso de ingreso" : "Your second sign-in step was removed",
    backup_codes_renewed: es ? "Tienes códigos de respaldo nuevos" : "You have new backup codes",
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
    phone_recovery_approved: es
      ? "El equipo de El Higuerón aprobó una solicitud para poner una contraseña nueva en tu cuenta usando tu teléfono. Quien tenga el código de esa solicitud puede cambiarla durante 48 horas."
      : "The El Higuerón team approved a request to set a new password on your account using your phone. Whoever has the code of that request can change it during 48 hours.",
    email_in_use: es
      ? "Alguien intentó usar este correo en El Higuerón (para crear una cuenta o para ponerlo en otro perfil), pero ya es el de tu cuenta, así que no se cambió nada ni se envió ningún código. Si fuiste tú, inicia sesión; si olvidaste la contraseña, puedes recuperarla."
      : "Someone tried to use this email at El Higuerón (to create an account or to add it to another profile), but it is already the email of your account, so nothing changed and no code was sent. If it was you, sign in; if you forgot your password, you can recover it.",
    account_closed: es
      ? `Cerraste tu cuenta de El Higuerón y quedó bloqueada. Se borrará para siempre después del ${until}. Si cambias de idea, inicia sesión antes de esa fecha y la recuperas.`
      : `You closed your El Higuerón account and it is now blocked. It will be deleted for good after ${until}. If you change your mind, sign in before that date and you will recover it.`,
    account_reopened: es
      ? "Iniciaste sesión a tiempo: tu cuenta de El Higuerón ya no se va a borrar."
      : "You signed in on time: your El Higuerón account will not be deleted.",
    account_deleted: es
      ? "Pasaron los 30 días sin que iniciaras sesión y tu cuenta de El Higuerón se borró para siempre."
      : "The 30 days passed without you signing in and your El Higuerón account was deleted for good.",
    two_factor_enabled: es
      ? "Desde ahora, al iniciar sesión en El Higuerón se te pide también el código de tu app de autenticación. Se cerraron las sesiones de otros dispositivos."
      : "From now on, signing in to El Higuerón also asks for the code of your authenticator app. The sessions on other devices were closed.",
    two_factor_disabled: es
      ? "Tu cuenta de El Higuerón ya no pide el código de la app de autenticación al iniciar sesión."
      : "Your El Higuerón account no longer asks for the code of the authenticator app when you sign in.",
    two_factor_removed: es
      ? "El equipo de El Higuerón quitó el segundo paso de tu cuenta y cerró sus sesiones. Puedes volver a activarlo en Mi perfil."
      : "The El Higuerón team removed the second step of your account and closed its sessions. You can turn it on again in My profile.",
    backup_codes_renewed: es
      ? "Se crearon 10 códigos de respaldo nuevos para tu cuenta de El Higuerón. Los anteriores ya no sirven."
      : "10 new backup codes were created for your El Higuerón account. The old ones no longer work.",
  }[event]
  const when = `${es ? "Fecha" : "Date"}: ${formatDateTime(at, locale)} (${es ? "hora de Colombia" : "Colombia time"})`
  // With another email or without an account, recovering the password is not possible.
  // Turning the second step off needs the password: if it was not them, someone knows it.
  const canRecover =
    event === "password_changed" ||
    event === "password_reset" ||
    event === "two_factor_disabled" ||
    event === "phone_recovery_approved"
  // Signing in is what recovers an account that is being closed.
  const canSignIn = event === "account_closed" || event === "account_reopened"
  const stepEs = canRecover ? "pon una contraseña nueva y " : canSignIn ? "inicia sesión, cambia tu contraseña y " : ""
  const stepEn = canRecover ? "set a new password and " : canSignIn ? "sign in, change your password and " : ""
  const ignorable = event === "email_in_use"
  const help = ignorable
    ? es
      ? `Si no fuiste tú, puedes ignorar este correo: tu cuenta sigue igual. Si tienes dudas, escríbenos a ${LEGAL_INFO.email} o al ${LEGAL_INFO.phone}.`
      : `If this was not you, you can ignore this email: your account has not changed. If you have questions, write to us at ${LEGAL_INFO.email} or ${LEGAL_INFO.phone}.`
    : es
    ? `Si no fuiste tú, ${stepEs}escríbenos a ${LEGAL_INFO.email} o al ${LEGAL_INFO.phone}.`
    : `If this was not you, ${stepEn}write to us at ${LEGAL_INFO.email} or ${LEGAL_INFO.phone}.`
  const path = canRecover ? "recuperar-contrasena" : event === "account_closed" || ignorable ? "login" : null
  const label = canRecover
    ? es ? "Poner una contraseña nueva" : "Set a new password"
    : ignorable
      ? es ? "Iniciar sesión" : "Sign in"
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
