"use client"

import { useState, useTransition } from "react"
import { useLocale, useTranslations } from "next-intl"
import { BadgeCheck, Loader2, MessageCircle, RotateCcw, XCircle } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Textarea } from "@/components/ui/textarea"
import { useRouter } from "@/i18n/navigation"
import {
  rejectPhoneRequestAction,
  revertPhoneRequestAction,
  verifyPhoneRequestAction,
  type ReviewResult,
} from "@/lib/auth/phone-review-actions"
import type { PhoneReviewItem } from "@/lib/auth/phone-review-count"
import { runAction } from "@/lib/client/run-action"
import { formatPhoneDisplay } from "@/lib/contacts/normalize"
import { formatDateTime } from "@/lib/format-date"

const REJECT_REASONS = ["code_mismatch", "other_number", "no_message", "other"] as const
type RejectReason = (typeof REJECT_REASONS)[number]

type DialogState =
  | { mode: "verify"; item: PhoneReviewItem }
  | { mode: "reject"; item: PhoneReviewItem }
  | { mode: "revert"; item: PhoneReviewItem }
  /** After deciding: the reminder to answer the person by WhatsApp. */
  | { mode: "message"; item: PhoneReviewItem; link: string }

/** The text inside a wa.me link, to show it before opening WhatsApp. */
function messageText(link: string): string {
  try {
    return new URL(link).searchParams.get("text") ?? ""
  } catch {
    return ""
  }
}

/**
 * /admin/verificaciones and /staff/verificaciones (system_architecture.md 35). The
 * reviewer compares the WhatsApp chat (number and code) with each request.
 */
export function PhoneVerificationsPanel({
  pending,
  history,
  currentUserId,
}: {
  pending: PhoneReviewItem[]
  history: PhoneReviewItem[]
  currentUserId: string
}) {
  const t = useTranslations("Panel.verifications")
  const locale = useLocale()
  const router = useRouter()
  const [dialog, setDialog] = useState<DialogState | null>(null)
  const [reason, setReason] = useState<RejectReason>("code_mismatch")
  const [note, setNote] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function open(state: DialogState) {
    setReason("code_mismatch")
    setNote("")
    setError(null)
    setDialog(state)
  }

  function explain(error: string): string {
    const known = [
      "unauthorized",
      "not_found",
      "decided",
      "own_request",
      "gone",
      "taken",
      "no_account",
      "validation",
      "connection",
    ] as const
    return (known as readonly string[]).includes(error)
      ? t(`errors.${error as (typeof known)[number]}`)
      : t("errors.failed")
  }

  function run(item: PhoneReviewItem, action: () => Promise<ReviewResult>, success: string) {
    setError(null)
    startTransition(async () => {
      const result = await runAction(action)
      if (!result.ok) {
        setError(explain(result.error))
        if (result.error === "decided" || result.error === "not_found") router.refresh()
        return
      }
      toast.success(success)
      router.refresh()
      if (result.whatsappLink) setDialog({ mode: "message", item, link: result.whatsappLink })
      else setDialog(null)
    })
  }

  function confirm() {
    if (!dialog) return
    const { item } = dialog
    if (dialog.mode === "verify") {
      run(item, () => verifyPhoneRequestAction({ id: item.id }), t("toast.verified"))
    } else if (dialog.mode === "reject") {
      if (reason === "other" && !note.trim()) {
        setError(t("errors.noteRequired"))
        return
      }
      run(
        item,
        () => rejectPhoneRequestAction({ id: item.id, reason, note: note.trim() || undefined }),
        t("toast.rejected"),
      )
    } else if (dialog.mode === "revert") {
      if (note.trim().length < 3) {
        setError(t("errors.revertReason"))
        return
      }
      run(item, () => revertPhoneRequestAction({ id: item.id, reason: note.trim() }), t("toast.reverted"))
    }
  }

  const who = (item: PhoneReviewItem) => item.userName ?? t("noAccount")

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <h2 className="text-2xl font-semibold text-forest">{t("title")}</h2>
        <p className="max-w-3xl text-muted-foreground">{t("description")}</p>
      </div>

      <section className="space-y-3">
        <h3 className="text-lg font-semibold text-forest">{t("pendingTitle", { count: pending.length })}</h3>
        {pending.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border/60 px-4 py-6 text-center text-sm text-muted-foreground">
            {t("empty")}
          </p>
        ) : (
          <ul className="grid gap-3 lg:grid-cols-2">
            {pending.map((item) => {
              const own = item.userId === currentUserId
              return (
                <li key={item.id} className="space-y-3 rounded-xl border border-border/60 bg-beige/20 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-medium text-forest">{who(item)}</p>
                    <Badge variant="outline">{t(`purpose.${item.purpose as "registro"}`)}</Badge>
                  </div>
                  <dl className="grid grid-cols-2 gap-3 text-sm">
                    <div>
                      <dt className="text-xs uppercase tracking-wide text-muted-foreground">{t("phone")}</dt>
                      <dd className="font-mono text-base">{formatPhoneDisplay(item.phone)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs uppercase tracking-wide text-muted-foreground">{t("code")}</dt>
                      <dd className="font-mono text-xl tracking-[0.25em] text-forest">{item.code}</dd>
                    </div>
                  </dl>
                  <p className="text-xs text-muted-foreground">
                    {t("requested", { date: formatDateTime(item.createdAt, locale) })}
                  </p>
                  {own ? (
                    <p className="text-sm text-amber-700">{t("ownRequest")}</p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {item.userId ? (
                        <Button
                          type="button"
                          size="sm"
                          className="bg-forest text-white hover:bg-forest/90"
                          onClick={() => open({ mode: "verify", item })}
                        >
                          <BadgeCheck className="mr-1.5 h-4 w-4" aria-hidden="true" />
                          {t("verify")}
                        </Button>
                      ) : (
                        <p className="w-full text-sm text-muted-foreground">{t("noAccountHelp")}</p>
                      )}
                      <Button type="button" size="sm" variant="outline" onClick={() => open({ mode: "reject", item })}>
                        <XCircle className="mr-1.5 h-4 w-4" aria-hidden="true" />
                        {t("reject")}
                      </Button>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <section className="space-y-3">
        <h3 className="text-lg font-semibold text-forest">{t("historyTitle")}</h3>
        {history.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("historyEmpty")}</p>
        ) : (
          <ul className="divide-y divide-border/60 rounded-xl border border-border/60">
            {history.map((item) => (
              <li key={item.id} className="flex flex-col gap-2 px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 space-y-1">
                  <p className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-forest">{who(item)}</span>
                    <span className="font-mono text-muted-foreground">{formatPhoneDisplay(item.phone)}</span>
                    <Badge variant="outline">{t(`purpose.${item.purpose as "registro"}`)}</Badge>
                    <Badge variant={item.status === "verified" ? "default" : "secondary"}>
                      {t(`status.${item.status as "verified"}`)}
                    </Badge>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {t("decidedBy", {
                      name: item.reviewerName ?? t("unknownReviewer"),
                      date: formatDateTime(item.revertedAt ?? item.reviewedAt ?? item.createdAt, locale),
                    })}
                    {item.status === "rejected" && item.rejectReason
                      ? ` · ${t(`reasons.${item.rejectReason as RejectReason}`)}`
                      : null}
                    {item.note ? ` · ${item.note}` : null}
                    {item.revertReason ? ` · ${item.revertReason}` : null}
                    {item.purpose === "recuperar" && item.passwordChangedAt ? ` · ${t("passwordChanged")}` : null}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  {item.messageLink ? (
                    <Button type="button" size="sm" variant="ghost" onClick={() => open({ mode: "message", item, link: item.messageLink! })}>
                      <MessageCircle className="mr-1.5 h-4 w-4" aria-hidden="true" />
                      {t("message")}
                    </Button>
                  ) : null}
                  {item.status === "verified" && item.userId && item.userId !== currentUserId ? (
                    <Button type="button" size="sm" variant="outline" onClick={() => open({ mode: "revert", item })}>
                      <RotateCcw className="mr-1.5 h-4 w-4" aria-hidden="true" />
                      {t("revert")}
                    </Button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Dialog open={dialog !== null} onOpenChange={(value) => (value ? null : setDialog(null))}>
        <DialogContent>
          {dialog?.mode === "message" ? (
            <>
              <DialogHeader>
                <DialogTitle>{t("messageTitle")}</DialogTitle>
                <DialogDescription>
                  {t("messageDescription", { name: who(dialog.item), phone: formatPhoneDisplay(dialog.item.phone) })}
                </DialogDescription>
              </DialogHeader>
              <p className="whitespace-pre-line rounded-lg bg-beige/40 p-3 text-sm">{messageText(dialog.link)}</p>
              <DialogFooter>
                <Button type="button" variant="ghost" onClick={() => setDialog(null)}>
                  {t("close")}
                </Button>
                <Button asChild className="bg-[#1f8f4e] text-white hover:bg-[#1f8f4e]/90">
                  <a href={dialog.link} target="_blank" rel="noopener noreferrer">
                    <MessageCircle className="mr-1.5 h-4 w-4" aria-hidden="true" />
                    {t("openWhatsApp")}
                  </a>
                </Button>
              </DialogFooter>
            </>
          ) : dialog ? (
            <>
              <DialogHeader>
                <DialogTitle>{t(`${dialog.mode}Title`)}</DialogTitle>
                <DialogDescription>
                  {dialog.mode === "verify"
                    ? t("verifyDescription", {
                        phone: formatPhoneDisplay(dialog.item.phone),
                        code: dialog.item.code,
                      })
                    : dialog.mode === "reject"
                      ? t("rejectDescription", { phone: formatPhoneDisplay(dialog.item.phone) })
                      : t(
                          dialog.item.purpose === "recuperar"
                            ? dialog.item.passwordChangedAt
                              ? "revertRecoveryUsed"
                              : "revertRecovery"
                            : "revertDescription",
                          { name: who(dialog.item), phone: formatPhoneDisplay(dialog.item.phone) },
                        )}
                </DialogDescription>
              </DialogHeader>

              {dialog.mode === "reject" ? (
                <div className="space-y-3">
                  <RadioGroup value={reason} onValueChange={(value) => setReason(value as RejectReason)}>
                    {REJECT_REASONS.map((key) => (
                      <div key={key} className="flex items-center gap-2">
                        <RadioGroupItem id={`reason-${key}`} value={key} />
                        <Label htmlFor={`reason-${key}`} className="font-normal">
                          {t(`reasons.${key}`)}
                        </Label>
                      </div>
                    ))}
                  </RadioGroup>
                  <div className="space-y-1.5">
                    <Label htmlFor="reject-note">{t("note")}</Label>
                    <Textarea id="reject-note" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
                  </div>
                </div>
              ) : dialog.mode === "revert" ? (
                <div className="space-y-1.5">
                  <Label htmlFor="revert-reason">{t("revertReason")}</Label>
                  <Textarea id="revert-reason" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
                </div>
              ) : null}

              {error ? (
                <p className="text-sm text-destructive" role="alert">
                  {error}
                </p>
              ) : null}

              <DialogFooter>
                <Button type="button" variant="ghost" onClick={() => setDialog(null)} disabled={isPending}>
                  {t("cancel")}
                </Button>
                <Button
                  type="button"
                  disabled={isPending}
                  onClick={confirm}
                  variant={dialog.mode === "verify" ? "default" : "destructive"}
                  className={dialog.mode === "verify" ? "bg-forest text-white hover:bg-forest/90" : undefined}
                >
                  {isPending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden="true" /> : null}
                  {t(`${dialog.mode}Confirm`)}
                </Button>
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  )
}
