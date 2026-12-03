"use client"

import { useTranslations } from "next-intl"

type EmailCodeError =
  | "connection"
  | "rate_limited"
  | "invalid_code"
  | "expired_code"
  | "email_failed"
  | "wait"
  | "validation"
  | "taken"
  | "failed"

/** Texts shared by the forms that use email codes. */
export function useEmailCodeErrors() {
  const t = useTranslations("EmailCode")
  const tPage = useTranslations("ErrorPage")
  const tRateLimit = useTranslations("RateLimit")

  return (error: EmailCodeError): string => {
    if (error === "connection") return tPage("connection")
    if (error === "rate_limited") return tRateLimit("form")
    if (error === "validation") return t("errors.format")
    if (error === "taken") return t("errors.failed")
    return t(`errors.${error}`)
  }
}
