/**
 * Better Auth needs an email for every account. Accounts created with a phone
 * get a technical one that receives nothing: never show it to the visitor.
 */
const PHONE_EMAIL_DOMAIN = "@phone.elhigueron.xyz"

export function phoneAccountEmail(digits: string): string {
  return `phone-${digits}${PHONE_EMAIL_DOMAIN}`
}

export function isPhoneAccountEmail(email: string): boolean {
  return email.toLowerCase().endsWith(PHONE_EMAIL_DOMAIN)
}
