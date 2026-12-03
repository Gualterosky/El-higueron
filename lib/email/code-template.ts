import type { EmailCodePurpose } from "@/lib/auth/email-codes"
import { escapeHtml, type EmailLocale, type RenderedEmail } from "./templates"

/** Pure. The code goes only in the body: subjects are written to the server log. */
export function buildCodeEmail(input: {
  locale: EmailLocale
  purpose: EmailCodePurpose
  code: string
  minutes: number
}): RenderedEmail {
  const { locale, purpose, code, minutes } = input
  const es = locale === "es"
  const intro = {
    registro: es
      ? "Usa este código para crear tu cuenta en El Higuerón:"
      : "Use this code to create your El Higuerón account:",
    ingreso: es
      ? "Usa este código para confirmar tu correo y entrar a tu cuenta:"
      : "Use this code to confirm your email and sign in:",
    perfil: es
      ? "Usa este código para confirmar el nuevo correo de tu cuenta:"
      : "Use this code to confirm the new email of your account:",
    recuperar: es
      ? "Usa este código para poner una contraseña nueva en tu cuenta:"
      : "Use this code to set a new password for your account:",
  }[purpose]
  const title = es ? "Tu código de El Higuerón" : "Your El Higuerón code"
  const expiry = es ? `Vence en ${minutes} minutos.` : `It expires in ${minutes} minutes.`
  const warning = es
    ? "No compartas este código. Si no lo pediste, ignora este mensaje."
    : "Do not share this code. If you did not ask for it, ignore this message."

  const html = `<!doctype html><html lang="${locale}"><body style="margin:0;padding:24px;background:#f5f1e8;font-family:Arial,Helvetica,sans-serif">
<div style="max-width:580px;margin:0 auto;background:#ffffff;border-radius:12px;overflow:hidden">
<div style="background:#1f4d3a;color:#ffffff;padding:20px 28px"><h1 style="margin:0;font-size:20px;line-height:1.3">${escapeHtml(title)}</h1></div>
<div style="padding:24px 28px;color:#374151;font-size:14px;line-height:1.5">
<p style="margin:0 0 16px">${escapeHtml(intro)}</p>
<p style="margin:0 0 16px;padding:16px;background:#f5f1e8;border-radius:8px;text-align:center;font-size:32px;font-weight:bold;letter-spacing:8px;color:#1f4d3a">${escapeHtml(code)}</p>
<p style="margin:0 0 8px">${escapeHtml(expiry)}</p>
<p style="margin:0">${escapeHtml(warning)}</p>
<p style="margin:28px 0 0;font-size:12px;color:#6b7280">El Higuerón · elhigueron.xyz</p>
</div></div></body></html>`

  return { subject: title, html }
}
