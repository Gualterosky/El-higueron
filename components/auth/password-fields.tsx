"use client"

import { useId } from "react"
import { useTranslations } from "next-intl"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "@/lib/auth/password-policy"

const FIELDS = [
  { name: "currentPassword", autoComplete: "current-password" },
  { name: "newPassword", autoComplete: "new-password" },
  { name: "confirm", autoComplete: "new-password" },
] as const

/** New password twice, and the current one when it is known. */
export function PasswordFields({ askCurrent }: { askCurrent: boolean }) {
  const t = useTranslations("ChangePassword")
  const id = useId()

  return FIELDS.filter((field) => askCurrent || field.name !== "currentPassword").map(
    ({ name, autoComplete }) => (
      <div key={name} className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-${name}`}>{t(name)}</Label>
        <Input
          id={`${id}-${name}`}
          name={name}
          type="password"
          autoComplete={autoComplete}
          required
          minLength={name === "currentPassword" ? undefined : MIN_PASSWORD_LENGTH}
          maxLength={MAX_PASSWORD_LENGTH}
          className="h-10 border-border bg-beige/50 focus-visible:ring-forest"
        />
      </div>
    ),
  )
}

/** Null when both new passwords can be sent. The server checks them again. */
export function usePasswordErrors() {
  const t = useTranslations("ChangePassword")

  return {
    check(form: FormData): string | null {
      const newPassword = String(form.get("newPassword") ?? "")
      if (newPassword.length < MIN_PASSWORD_LENGTH) return t("errors.tooShort")
      if (newPassword !== String(form.get("confirm") ?? "")) return t("errors.mismatch")
      return null
    },
    explain(error: string): string {
      switch (error) {
        case "too_short":
          return t("errors.tooShort")
        case "too_long":
          return t("errors.tooLong", { max: MAX_PASSWORD_LENGTH })
        case "same_password":
          return t("errors.samePassword")
        case "invalid_current":
          return t("errors.invalidCurrent")
        default:
          return t("errors.failed")
      }
    },
  }
}
