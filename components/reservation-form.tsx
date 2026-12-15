"use client"

import { useMemo, useState } from "react"
import { useForm, useWatch } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { AlertTriangle, CalendarDays, CalendarCheck, CheckCircle2, Info, Layers, Mail, Phone, Tent, Users } from "lucide-react"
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
import { isGroupRequest, type BookingRules } from "@/lib/reservas/types"
import { whatsappUrl } from "@/lib/legal-info"
import { PrivacyConsentField } from "@/components/privacy-consent-field"
import { ComboImage } from "@/components/equipos/combo-image"
import { bogotaToday } from "@/lib/date"
import {
  calcDepartureDate,
  calcReservationTotals,
  formatCop,
} from "@/lib/reservas/pricing"

/** A combo the panel offers in bookings (section 6.b.3), already described by the page. */
export type ReservationFormCombo = {
  id: string
  name: string
  /** Per night (COP). */
  price: number
  /** The same objects one by one, per night; null if one has no price. */
  listPrice: number | null
  maxUnits: number
  tentsPerUnit: number
  imageUrl: string | null
  /** Pictures of the objects it includes, shown as a mosaic when imageUrl is null. */
  partImages: string[]
  details: string | null
  /** "1 ×Carpa de acampar Simond MT500 + 1 × Colchón inflable" */
  contents: string
}

type Props = {
  /** null = no tents in inventory, so the rental option is hidden. */
  tent: { pricePerNight: number | null; maxTents: number; names: string[] } | null
  /** Combos switched on for bookings in the panel; empty = the section is hidden. */
  combos: ReservationFormCombo[]
  campingPricePerNight: number
  /** Camping capacity per night from the panel: bigger groups go by WhatsApp. */
  maxPeople: number
  /** Web limits from the panel (section 32.4 of system_architecture.md). */
  rules: Pick<BookingRules, "maxOnlineNights" | "maxAdvanceDays" | "groupSize" | "groupPendingHours">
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

/** WhatsApp link that says what the person wants, for what the web form does not take. */
function WhatsappLink({ message, children }: { message: string; children: React.ReactNode }) {
  return (
    <a href={whatsappUrl(message)} target="_blank" rel="noopener noreferrer" className="font-medium text-forest underline underline-offset-2">
      {children}
    </a>
  )
}

export function ReservationForm({ tent, combos, campingPricePerNight, maxPeople, rules }: Props) {
  const maxNights = rules.maxOnlineNights
  const t = useTranslations("Reservas.form")
  const tConsent = useTranslations("PrivacyConsent")
  const tRateLimit = useTranslations("RateLimit")
  const router = useRouter()
  const locale = useLocale() === "en" ? "en" : "es"
  const [submitted, setSubmitted] = useState<{ emailSent: boolean; hadEmail: boolean } | null>(null)
  const [serverError, setServerError] = useState<string | null>(null)
  const [requestId] = useState(() => crypto.randomUUID())
  // How many of each combo (text while typing); missing = 0.
  const [comboInput, setComboInput] = useState<Record<string, string>>({})

  // The campsite's calendar operates in America/Bogota, not the visitor's timezone.
  const minDate = useMemo(() => {
    const today = bogotaToday()
    return calcDepartureDate(today, 1) ?? today
  }, [])
  const maxAdvanceDays = rules.maxAdvanceDays
  const maxDate = useMemo(() => calcDepartureDate(bogotaToday(), maxAdvanceDays) ?? undefined, [maxAdvanceDays])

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
          nights: z.coerce.number({ error: t("errorNights", { max: maxNights }) })
            .int(t("errorNights", { max: maxNights }))
            .min(1, t("errorNights", { max: maxNights }))
            .max(maxNights, t("errorNights", { max: maxNights })),
          numberOfPeople: z.coerce.number().int().min(1, t("errorMin1")).max(maxPeople, t("errorMaxPeople", { max: maxPeople })),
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
          if (maxDate && data.arrivalDate > maxDate) {
            ctx.addIssue({ code: "custom", path: ["arrivalDate"], message: t("errorTooFarAhead", { max: maxAdvanceDays }) })
          }
          if (data.needTent) {
            const max = maxTentsFor(data.numberOfPeople)
            if (!data.tentCount || data.tentCount < 1 || data.tentCount > max) {
              ctx.addIssue({ code: "custom", path: ["tentCount"], message: t("errorTentCount", { max }) })
            }
          }
        }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [t, tConsent, minDate, maxDate, maxAdvanceDays, tent?.maxTents, maxNights, maxPeople],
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
  const comboQuantities = combos.map((combo) => {
    const raw = (comboInput[combo.id] ?? "").trim()
    const quantity = raw === "" ? 0 : Number(raw)
    return { combo, quantity, valid: Number.isInteger(quantity) && quantity >= 0 && quantity <= combo.maxUnits }
  })
  const chosenCombos = comboQuantities.filter((entry) => entry.valid && entry.quantity > 0)
  const comboTents = chosenCombos.reduce((sum, entry) => sum + entry.quantity * entry.combo.tentsPerUnit, 0)
  const maxTentsTotal = tent?.maxTents ?? 0
  const comboTentsError = comboTents > 0 && tentCount + comboTents > maxTentsTotal

  const nightsValid = Number.isInteger(nights) && nights >= 1 && nights <= maxNights
  const peopleValid = Number.isInteger(people) && people >= 1 && people <= maxPeople
  const isGroup = peopleValid && isGroupRequest(people, rules)
  const departureDate = arrivalDate && nightsValid ? calcDepartureDate(arrivalDate, nights) : null
  const totals = calcReservationTotals({
    people: peopleValid ? people : 0,
    nights: nightsValid ? nights : 0,
    tents: tentCount,
    entryPricePerPersonNight: campingPricePerNight,
    tentPricePerNight: tent?.pricePerNight ?? null,
    combos: chosenCombos.map((entry) => ({ quantity: entry.quantity, pricePerNight: entry.combo.price })),
  })
  const showSummary = Boolean(arrivalDate && nightsValid && peopleValid)

  async function onSubmit(data: FormValues) {
    setServerError(null)
    // The combo fields live outside the form schema: check them here.
    if (comboQuantities.some((entry) => !entry.valid) || comboTentsError) return
    try {
      const result = await submitReservationAction({
        name: data.name,
        contactEmail: data.contactEmail || undefined,
        contactPhone: data.contactPhone || undefined,
        numberOfPeople: data.numberOfPeople,
        arrivalDate: data.arrivalDate,
        nights: data.nights,
        tentCount: data.needTent ? (data.tentCount ?? 0) : 0,
        combos: chosenCombos.map((entry) => ({
          comboId: entry.combo.id,
          quantity: entry.quantity,
          quotedPricePerNight: entry.combo.price,
        })),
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
      else if (result.error === "combos_unavailable") {
        setServerError(t("errorCombosUnavailable", { dates: result.fullNights?.map(isoToDmy).join(", ") || t("selectedNights") }))
      }
      else if (result.error === "combos_changed") {
        setServerError(t("errorCombosChanged"))
        router.refresh()
      }
      // The panel may have changed a limit after this page was opened.
      else if (result.error === "too_many_nights") {
        setServerError(t("errorNights", { max: result.limit ?? maxNights }))
        router.refresh()
      }
      else if (result.error === "too_far_ahead") {
        setServerError(t("errorTooFarAhead", { max: result.limit ?? maxAdvanceDays }))
        router.refresh()
      }
      else if (result.error === "too_many_people") {
        setServerError(t("errorMaxPeople", { max: result.limit ?? maxPeople }))
        router.refresh()
      }
      else if (result.error === "pending_exists") setServerError(t("errorPendingExists"))
      else if (result.error === "already_submitted") setServerError(t("errorAlreadySubmitted"))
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
            <Input className={FIELD} id="arrivalDate" type="date" min={minDate} max={maxDate} suppressHydrationWarning {...form.register("arrivalDate")} />
            <FieldError message={errors.arrivalDate?.message} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="nights">
              <span className="flex items-center gap-1.5">
                <CalendarDays className="h-3.5 w-3.5 text-forest" />
                {t("nights")} <span className="text-destructive">*</span>
              </span>
            </Label>
            <Input className={FIELD} id="nights" type="number" min={1} max={maxNights} suppressHydrationWarning {...form.register("nights")} />
            <FieldError message={errors.nights?.message} />
            <p className="text-xs text-muted-foreground">
              {t("nightsLimitHint", { max: maxNights })}{" "}
              <WhatsappLink message={t("whatsappLongStay")}>{t("whatsappCta")}</WhatsappLink>
            </p>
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
            max={maxPeople}
            suppressHydrationWarning
            {...form.register("numberOfPeople")}
          />
          <FieldError message={errors.numberOfPeople?.message} />
          <p className="text-xs text-muted-foreground">
            {t("peopleLimitHint", { max: maxPeople })}{" "}
            <WhatsappLink message={t("whatsappBigGroup")}>{t("whatsappCta")}</WhatsappLink>
          </p>
          {isGroup && rules.groupPendingHours !== null ? (
            <p className="rounded-lg border border-orange/30 bg-orange/10 px-3 py-2 text-sm text-foreground" role="status">
              {t("groupNotice", { size: rules.groupSize ?? people, hours: rules.groupPendingHours })}
            </p>
          ) : null}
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

        {combos.length > 0 ? (
          <div className="space-y-3 rounded-xl border border-border p-4">
            <div>
              <p className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                <Layers className="h-3.5 w-3.5 text-forest" aria-hidden />
                {t("combosTitle")}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">{t("combosHint")}</p>
            </div>
            {comboQuantities.map(({ combo, valid }) => (
              <div key={combo.id} className="flex flex-wrap items-end justify-between gap-3 border-t border-border/60 pt-3">
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <ComboImage
                    imageUrl={combo.imageUrl}
                    partImages={combo.partImages}
                    className="h-14 w-14 rounded-lg"
                  />
                  <div className="min-w-0">
                    <p className="font-medium text-foreground">{combo.name}</p>
                    <p className="text-xs text-muted-foreground">{combo.contents}</p>
                    {combo.details ? <p className="mt-0.5 whitespace-pre-line text-xs text-muted-foreground">{combo.details}</p> : null}
                    <p className="mt-1 text-sm">
                      <span className="font-semibold text-forest">{t("comboPrice", { price: formatCop(combo.price, locale) })}</span>
                      {combo.listPrice != null && combo.listPrice > combo.price ? (
                        <span className="ml-2 text-xs text-muted-foreground">
                          <s>{formatCop(combo.listPrice, locale)}</s>{" "}
                          {t("comboSavings", { amount: formatCop(combo.listPrice - combo.price, locale) })}
                        </span>
                      ) : null}
                    </p>
                  </div>
                </div>
                <div className="w-28 space-y-1.5">
                  <Label htmlFor={`combo-${combo.id}`}>{t("comboQuantity")}</Label>
                  <Input
                    className={FIELD}
                    id={`combo-${combo.id}`}
                    type="number"
                    min={0}
                    max={combo.maxUnits}
                    step={1}
                    inputMode="numeric"
                    placeholder="0"
                    value={comboInput[combo.id] ?? ""}
                    aria-invalid={!valid || undefined}
                    onChange={(e) => setComboInput((current) => ({ ...current, [combo.id]: e.target.value }))}
                  />
                  <FieldError message={valid ? undefined : t("errorComboCount", { max: combo.maxUnits })} />
                </div>
              </div>
            ))}
            <FieldError
              message={comboTentsError ? t("errorComboTents", { asked: tentCount + comboTents, max: maxTentsTotal }) : undefined}
            />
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
            {chosenCombos.map(({ combo, quantity }) => (
              <div key={combo.id} className="flex justify-between gap-4">
                <dt className="text-muted-foreground">
                  {t("summaryCombo", { name: combo.name, count: quantity, nights, price: formatCop(combo.price, locale) })}
                </dt>
                <dd className="shrink-0 font-medium text-foreground">
                  {formatCop(quantity * nights * combo.price, locale)}
                </dd>
              </div>
            ))}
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
