"use client"

import { useMemo, useState } from "react"
import { useForm, useWatch } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { AlertTriangle, CalendarDays, CalendarCheck, CheckCircle2, Info, Mail, Phone, Tent, Users } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { useRouter } from "@/i18n/navigation"
import { Link } from "@/i18n/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"
import { normalizeEmail, normalizePhone } from "@/lib/contacts/normalize"
import { submitReservationAction } from "@/lib/reservas/actions"
import { RENTAL_TENT, tentsNeededFor } from "@/lib/equipos/types"
import { PrivacyConsentField } from "@/components/privacy-consent-field"
import { bogotaToday } from "@/lib/date"
import {
  MAX_NIGHTS,
  MAX_PEOPLE,
  calcDepartureDate,
  calcReservationTotals,
  formatCop,
} from "@/lib/reservas/pricing"

type Props = {
  /** null = no tents in inventory, so the rental option is hidden. */
  tent: { pricePerNight: number | null; maxTents: number; names: string[] } | null
  campingPricePerNight: number
}

/** Fields drawn as a line, like the rest of the page (system_architecture.md, section 26.9). */
const FIELD =
  "h-11 rounded-none border-0 border-b-2 border-forest/40 bg-transparent px-0 text-base shadow-none focus-visible:border-forest focus-visible:bg-forest/5 focus-visible:ring-0 aria-invalid:border-destructive md:text-lg"

function isoToDmy(iso: string): string {
  const [y, m, d] = iso.split("-")
  return y && m && d ? `${d}/${m}/${y}` : iso
}

function FieldError({ message }: { message?: string }) {
  return message ? (
    <p className="text-xs text-destructive" role="alert">
      {message}
    </p>
  ) : null
}

function ForestRules() {
  const t = useTranslations("Reservas.form")
  const rules = useTranslations("Visita.rules")
  const keys = ["nature", "trash", "fire", "safety"] as const
  return (
    <aside className="rounded-xl border border-forest/20 bg-forest/5 p-4 text-sm">
      <h3 className="font-semibold text-forest">{t("forestRules")}</h3>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
        {keys.map((key) => <li key={key}><strong>{rules(`${key}.title`)}:</strong> {rules(`${key}.description`)}</li>)}
      </ul>
      <p className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs">
        <Link href="/terminos-y-condiciones" className="py-1 underline">{t("termsLink")}</Link>
        <Link href="/politica-de-privacidad" className="py-1 underline">{t("privacyLink")}</Link>
        <Link href="/politica-de-reembolsos" className="py-1 underline">{t("refundsLink")}</Link>
      </p>
    </aside>
  )
}

export function ReservationForm({ tent, campingPricePerNight }: Props) {
  const t = useTranslations("Reservas.form")
  const tConsent = useTranslations("PrivacyConsent")
  const tRateLimit = useTranslations("RateLimit")
  const router = useRouter()
  const locale = useLocale() === "en" ? "en" : "es"
  const [submitted, setSubmitted] = useState<{ emailSent: boolean; hadEmail: boolean } | null>(null)
  const [serverError, setServerError] = useState<string | null>(null)
  const [requestId] = useState(() => crypto.randomUUID())

  // The campsite's calendar operates in America/Bogota, not the visitor's timezone.
  const minDate = useMemo(() => {
    const today = bogotaToday()
    return calcDepartureDate(today, 1) ?? today
  }, [])

  const maxTentsFor = (people: number) => Math.max(0, Math.min(tent?.maxTents ?? 0, people))
  // Inventory name(s) of the rental tents, e.g. "Simond MT500"; the generic word if none is written.
  const tentName = tent?.names.length ? tent.names.join(" / ") : t("tentGenericName")

  const schema = useMemo(
    () =>
      z
        .object({
          name: z.string().trim().min(2, t("errorMin2")).max(100),
          contactEmail: z.string().trim().max(200).optional(),
          contactPhone: z.string().trim().max(50).optional(),
          arrivalDate: z.string().min(1, t("errorRequired")),
          nights: z.coerce.number({ error: t("errorNights") }).int(t("errorNights")).min(1, t("errorNights")).max(MAX_NIGHTS, t("errorNights")),
          numberOfPeople: z.coerce.number().int().min(1, t("errorMin1")).max(MAX_PEOPLE, t("errorMaxPeople")),
          needTent: z.boolean().optional(),
          tentCount: z.coerce.number().int().min(0).optional(),
          notes: z.string().max(500).optional(),
          privacyConsent: z.boolean().refine(Boolean, tConsent("required")),
        })
        .superRefine((data, ctx) => {
          if (!data.contactEmail && !data.contactPhone) {
            ctx.addIssue({ code: "custom", path: ["contactEmail"], message: t("errorContactRequired") })
          }
          if (data.contactEmail && !normalizeEmail(data.contactEmail)) {
            ctx.addIssue({ code: "custom", path: ["contactEmail"], message: t("errorInvalidEmail") })
          }
          if (data.contactPhone && !normalizePhone(data.contactPhone)) {
            ctx.addIssue({ code: "custom", path: ["contactPhone"], message: t("errorInvalidPhone") })
          }
          if (data.arrivalDate && data.arrivalDate < minDate) {
            ctx.addIssue({ code: "custom", path: ["arrivalDate"], message: t("errorCampingAdvance") })
          }
          if (data.needTent) {
            const max = maxTentsFor(data.numberOfPeople)
            if (!data.tentCount || data.tentCount < 1 || data.tentCount > max) {
              ctx.addIssue({ code: "custom", path: ["tentCount"], message: t("errorTentCount", { max }) })
            }
          }
        }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [t, tConsent, minDate, tent?.maxTents],
  )

  // zod 4: number fields arrive as text (input) and leave as numbers (output).
  type FormInput = z.input<typeof schema>
  type FormValues = z.output<typeof schema>

  const form = useForm<FormInput, unknown, FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { nights: 1, numberOfPeople: 1, needTent: false, tentCount: 1, privacyConsent: false },
  })

  const arrivalDate = useWatch({ control: form.control, name: "arrivalDate" })
  const nights = Number(useWatch({ control: form.control, name: "nights" }))
  const people = Number(useWatch({ control: form.control, name: "numberOfPeople" }))
  const needTent = Boolean(useWatch({ control: form.control, name: "needTent" }))
  const tentCountValue = useWatch({ control: form.control, name: "tentCount" })
  const privacyConsent = useWatch({ control: form.control, name: "privacyConsent" })
  const tentCount = needTent ? Number(tentCountValue) || 0 : 0

  const nightsValid = Number.isInteger(nights) && nights >= 1 && nights <= MAX_NIGHTS
  const peopleValid = Number.isInteger(people) && people >= 1 && people <= MAX_PEOPLE
  const departureDate = arrivalDate && nightsValid ? calcDepartureDate(arrivalDate, nights) : null
  const totals = calcReservationTotals({
    people: peopleValid ? people : 0,
    nights: nightsValid ? nights : 0,
    tents: tentCount,
    entryPricePerPersonNight: campingPricePerNight,
    tentPricePerNight: tent?.pricePerNight ?? null,
  })
  const showSummary = Boolean(arrivalDate && nightsValid && peopleValid)

  async function onSubmit(data: FormValues) {
    setServerError(null)
    try {
      const result = await submitReservationAction({
        name: data.name,
        contactEmail: data.contactEmail || undefined,
        contactPhone: data.contactPhone || undefined,
        numberOfPeople: data.numberOfPeople,
        arrivalDate: data.arrivalDate,
        nights: data.nights,
        tentCount: data.needTent ? (data.tentCount ?? 0) : 0,
        quotedCampingPricePerNight: campingPricePerNight,
        notes: data.notes || undefined,
        locale,
        requestId,
        privacyConsent: data.privacyConsent,
      })
      if (result.ok) setSubmitted({ emailSent: result.emailSent, hadEmail: Boolean(data.contactEmail) })
      else if (result.error === "price_changed") {
        setServerError(t("errorPriceChanged"))
        router.refresh()
      }
      else if (result.error === "unavailable") {
        setServerError(t("errorUnavailable", { dates: result.fullNights?.map(isoToDmy).join(", ") || t("selectedNights") }))
      }
      else if (result.error === "tents_unavailable") {
        setServerError(t("errorTentsUnavailable", { dates: result.fullNights?.map(isoToDmy).join(", ") || t("selectedNights") }))
      }
      else if (result.error === "cancelled") setServerError(t("errorPreviouslyCancelled"))
      else if (result.error === "rate_limited") setServerError(tRateLimit("form"))
      else setServerError(t("errorGeneral"))
    } catch {
      setServerError(t("errorGeneral"))
    }
  }

  if (submitted) {
    return (
      <div className="rounded-xl bg-forest/10 p-10 text-center">
        <CheckCircle2 className="mx-auto mb-4 h-14 w-14 text-forest" />
        <h3 className="mb-2 text-xl font-semibold text-forest">{t("successTitle")}</h3>
        <p className="text-muted-foreground">
          {submitted.emailSent ? t("successBodyEmail") : submitted.hadEmail ? t("successBodyEmailPending") : t("successBodyPhone")}
        </p>
        <div className="mt-6 text-left"><ForestRules /></div>
      </div>
    )
  }

  const errors = form.formState.errors

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6" noValidate>
      <div className="flex gap-3 rounded-xl border border-orange/30 bg-orange/10 p-4">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-orange-dark" aria-hidden />
        <div>
          <p className="mb-1 text-sm font-semibold text-foreground">{t("importantTitle")}</p>
          <p className="text-sm text-muted-foreground">
            {t("importantText", { price: formatCop(campingPricePerNight, locale) })}
          </p>
        </div>
      </div>

      <div className="flex gap-3 rounded-xl border border-forest/30 bg-forest/5 p-4">
        <Info className="mt-0.5 h-5 w-5 shrink-0 text-forest" aria-hidden />
        <p className="text-sm text-muted-foreground">{t("campingAdvanceNote")}</p>
      </div>

      <fieldset className="space-y-6">
        <legend className="mb-6 flex items-center gap-3">
          <span className="flex size-8 items-center justify-center rounded-full bg-forest text-sm font-semibold text-white" aria-hidden="true">1</span>
          <span className="font-title text-2xl text-forest">{t("steps.dates")}</span>
        </legend>
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="arrivalDate">
              <span className="flex items-center gap-1.5">
                <CalendarDays className="h-3.5 w-3.5 text-forest" />
                {t("arrivalDate")} <span className="text-destructive">*</span>
              </span>
            </Label>
            <Input className={FIELD} id="arrivalDate" type="date" min={minDate} suppressHydrationWarning {...form.register("arrivalDate")} />
            <FieldError message={errors.arrivalDate?.message} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="nights">
              <span className="flex items-center gap-1.5">
                <CalendarDays className="h-3.5 w-3.5 text-forest" />
                {t("nights")} <span className="text-destructive">*</span>
              </span>
            </Label>
            <Input className={FIELD} id="nights" type="number" min={1} max={MAX_NIGHTS} suppressHydrationWarning {...form.register("nights")} />
            <FieldError message={errors.nights?.message} />
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-xl border border-border bg-muted/30 px-4 py-3">
          <CalendarCheck className="h-5 w-5 shrink-0 text-forest" aria-hidden />
          <div>
            <p className="text-xs text-muted-foreground">{t("departureDate")}</p>
            <p className="text-sm font-semibold text-foreground">
              {departureDate ? isoToDmy(departureDate) : t("departurePending")}
            </p>
          </div>
        </div>
      </fieldset>

      <fieldset className="space-y-6">
        <legend className="mb-6 flex items-center gap-3">
          <span className="flex size-8 items-center justify-center rounded-full bg-forest text-sm font-semibold text-white" aria-hidden="true">2</span>
          <span className="font-title text-2xl text-forest">{t("steps.people")}</span>
        </legend>
        <div className="space-y-1.5">
          <Label htmlFor="numberOfPeople">
            <span className="flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5 text-forest" />
              {t("numberOfPeople")} <span className="text-destructive">*</span>
            </span>
          </Label>
          <Input
            className={FIELD}
            id="numberOfPeople"
            type="number"
            min={1}
            max={MAX_PEOPLE}
            suppressHydrationWarning
            {...form.register("numberOfPeople")}
          />
          <FieldError message={errors.numberOfPeople?.message} />
        </div>

        {tent ? (
          <div className="space-y-3 rounded-xl border border-border p-4">
            <div className="flex items-start gap-3">
              <input
                id="needTent"
                type="checkbox"
                className="mt-0.5 h-4 w-4 rounded border-border accent-forest"
                {...form.register("needTent")}
              />
              <div>
                <Label htmlFor="needTent" className="flex cursor-pointer items-center gap-1.5">
                  <Tent className="h-3.5 w-3.5 text-forest" />
                  {t("tentNeed")}
                </Label>
                <p className="mt-1 text-sm font-medium text-foreground">
                  {t("tentDetails", {
                    name: tentName,
                    seasons: RENTAL_TENT.seasons,
                    people: RENTAL_TENT.people,
                  })}
                </p>
                <p className="text-xs text-muted-foreground">
                  {tent.pricePerNight != null
                    ? t("tentHint", { price: formatCop(tent.pricePerNight, locale) })
                    : t("tentPriceTbc")}
                </p>
              </div>
            </div>
            {needTent ? (
              <div className="space-y-1.5 sm:max-w-[260px]">
                <Label htmlFor="tentCount">{t("tentQuantity")}</Label>
                {peopleValid ? (
                  <p className="text-xs text-muted-foreground">
                    {t("tentSuggestion", { people, count: tentsNeededFor(people), perTent: RENTAL_TENT.people })}
                  </p>
                ) : null}
                <Input
                  className={FIELD}
                  id="tentCount"
                  type="number"
                  min={1}
                  max={Math.max(1, maxTentsFor(peopleValid ? people : 1))}
                  suppressHydrationWarning
                  {...form.register("tentCount")}
                />
                <FieldError message={errors.tentCount?.message} />
              </div>
            ) : null}
          </div>
        ) : null}
      </fieldset>

      <fieldset className="space-y-6">
        <legend className="mb-6 flex items-center gap-3">
          <span className="flex size-8 items-center justify-center rounded-full bg-forest text-sm font-semibold text-white" aria-hidden="true">3</span>
          <span className="font-title text-2xl text-forest">{t("steps.contact")}</span>
        </legend>
        <div className="space-y-1.5">
          <Label htmlFor="name">
            {t("name")} <span className="text-destructive">*</span>
          </Label>
          <Input className={FIELD} id="name" placeholder={t("namePlaceholder")} suppressHydrationWarning {...form.register("name")} />
          <FieldError message={errors.name?.message} />
        </div>

        <div className="space-y-3">
          <div>
            <p className="text-sm font-medium text-foreground">
              {t("contactTitle")} <span className="text-destructive">*</span>
            </p>
            <p className="text-xs text-muted-foreground">{t("contactHint")}</p>
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="contactEmail">
                <span className="flex items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5 text-forest" />
                  {t("email")}
                </span>
              </Label>
              <Input
                className={FIELD}
                id="contactEmail"
                type="email"
                autoComplete="email"
                placeholder={t("emailPlaceholder")}
                suppressHydrationWarning
                {...form.register("contactEmail")}
              />
              <FieldError message={errors.contactEmail?.message} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="contactPhone">
                <span className="flex items-center gap-1.5">
                  <Phone className="h-3.5 w-3.5 text-forest" />
                  {t("phone")}
                </span>
              </Label>
              <Input
                className={FIELD}
                id="contactPhone"
                type="tel"
                autoComplete="tel"
                placeholder={t("phonePlaceholder")}
                suppressHydrationWarning
                {...form.register("contactPhone")}
              />
              <FieldError message={errors.contactPhone?.message} />
            </div>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="notes">{t("notes")}</Label>
          <Textarea className={cn(FIELD, "h-auto min-h-20")} id="notes" placeholder={t("notesPlaceholder")} rows={3} {...form.register("notes")} />
        </div>
      </fieldset>

      {showSummary ? (
        <div className="rounded-xl border border-forest/30 bg-forest/5 px-5 py-4">
          <p className="mb-3 text-sm font-semibold text-forest">{t("summaryTitle")}</p>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">
                {t("summaryEntry", {
                  people,
                  nights,
                  price: formatCop(campingPricePerNight, locale),
                })}
              </dt>
              <dd className="shrink-0 font-medium text-foreground">{formatCop(totals.entryTotal, locale)}</dd>
            </div>
            {tentCount > 0 ? (
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">
                  {tent?.pricePerNight != null
                    ? t("summaryTent", { count: tentCount, nights, price: formatCop(tent.pricePerNight, locale), name: tentName })
                    : t("summaryTentTbc", { count: tentCount, name: tentName })}
                </dt>
                <dd className="shrink-0 font-medium text-foreground">
                  {totals.tentTotal != null ? formatCop(totals.tentTotal, locale) : t("toBeConfirmed")}
                </dd>
              </div>
            ) : null}
            <div className="flex justify-between gap-4 border-t border-forest/20 pt-2">
              <dt className="font-semibold text-foreground">{t("summaryTotal")}</dt>
              <dd className="text-xl font-bold text-forest">{formatCop(totals.total, locale)}</dd>
            </div>
          </dl>
          <p className="mt-3 text-xs text-muted-foreground">{t("summaryNote")}</p>
        </div>
      ) : null}

      <ForestRules />
      <p className="text-sm text-muted-foreground">{t("pendingNotice")}</p>

      <PrivacyConsentField
        id="reservationPrivacyConsent"
        purpose="reserva"
        checked={Boolean(privacyConsent)}
        onChange={(checked) => form.setValue("privacyConsent", checked, { shouldValidate: true })}
        error={errors.privacyConsent?.message}
      />

      {serverError ? (
        <p className="rounded-lg bg-destructive/10 px-4 py-3 text-sm text-destructive" role="alert">
          {serverError}
        </p>
      ) : null}

      <Button
        type="submit"
        size="lg"
        className="w-full bg-orange text-white hover:bg-orange-dark"
        disabled={form.formState.isSubmitting}
      >
        {form.formState.isSubmitting ? t("submitting") : t("submit")}
      </Button>
    </form>
  )
}
