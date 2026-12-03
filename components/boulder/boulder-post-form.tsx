"use client"

import { useState } from "react"
import { useForm, useWatch, type UseFormRegisterReturn } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { Star, CheckCircle2, Link2, CheckCircle, Upload } from "lucide-react"
import { bogotaToday } from "@/lib/date"
import { useLocale, useTranslations } from "next-intl"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { ContactField } from "@/components/contact-field"
import { submitBoulderPostAction } from "@/lib/boulder/post-actions"
import { getBoulderProblemOptions } from "@/lib/boulder/boulders"
import { detectPlatform } from "@/components/muro/social-embed"
import { MediaUploader } from "@/components/muro/media-uploader"
import { PrivacyConsentField } from "@/components/privacy-consent-field"
import { MultiSelectPopover } from "@/components/posts/multi-select-popover"
import { PostCategoryField, UrgencyLevelField } from "@/components/posts/post-category-field"
import { CATEGORY_REQUIRES_RATING, CATEGORY_REQUIRES_URGENCY } from "@/lib/posts/shared"

type Props = {
  /** Problem(s) preselected when this form is embedded in a specific boulder
   *  page. Left empty on the aggregated /boulder form, where tagging a
   *  problem is optional and the visitor can pick several. */
  defaultProblemIds?: string[]
}

export function BoulderPostForm({ defaultProblemIds = [] }: Props) {
  const t = useTranslations("BoulderPost")
  const tConsent = useTranslations("PrivacyConsent")
  const tRateLimit = useTranslations("RateLimit")
  const locale = useLocale() === "en" ? "en" : "es"
  const tRoute = useTranslations("BoulderRoute")
  const [submitted, setSubmitted] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)
  const [hovered, setHovered] = useState(0)
  const [showSocialInput, setShowSocialInput] = useState(false)
  const [showUploadInput, setShowUploadInput] = useState(false)
  const [uploadedUrls, setUploadedUrls] = useState<string[]>([])
  const [selectedProblems, setSelectedProblems] = useState<string[]>(defaultProblemIds)

  const problemOptions = getBoulderProblemOptions()

  const schema = z
    .object({
      authorName: z.string().min(2, t("form.errorMin2")).max(100),
      visitDate: z.string().min(1, t("form.errorRequired")),
      problemIds: z.array(z.string()).max(20),
      category: z.enum(["incident", "review", "tip", "question"]),
      comment: z.string().min(5, t("form.errorMin5")).max(2000),
      contactInfo: z.string().min(3, t("form.errorRequired")).max(200),
      privacyConsent: z.boolean().refine(Boolean, tConsent("required")),
      rating: z.number().int().min(0).max(5),
      urgencyLevel: z.enum(["low", "medium", "high", "critical"]).optional(),
      socialMediaUrl: z
        .string()
        .refine((v) => !v || v.startsWith("https://"), {
          message: t("form.errorUrlInvalid"),
        })
        .optional(),
    })
    .superRefine((data, ctx) => {
      if (data.category === CATEGORY_REQUIRES_RATING && (data.rating < 1 || data.rating > 5)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["rating"], message: t("form.errorRating") })
      }
      if (data.category === CATEGORY_REQUIRES_URGENCY && !data.urgencyLevel) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["urgencyLevel"], message: t("form.errorRequired") })
      }
    })

  type FormValues = z.infer<typeof schema>

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      problemIds: defaultProblemIds,
      category: "review",
      rating: 0,
      privacyConsent: false,
    },
  })

  const rating = useWatch({ control: form.control, name: "rating" })
  const category = useWatch({ control: form.control, name: "category" })
  const urgencyLevel = useWatch({ control: form.control, name: "urgencyLevel" })
  const privacyConsent = useWatch({ control: form.control, name: "privacyConsent" })
  const socialMediaUrl = useWatch({ control: form.control, name: "socialMediaUrl" })

  function handleProblemsChange(next: string[]) {
    setSelectedProblems(next)
    form.setValue("problemIds", next, { shouldValidate: true })
  }

  async function onSubmit(data: FormValues) {
    setServerError(null)
    try {
      const result = await submitBoulderPostAction({
        ...data,
        mediaUrls: uploadedUrls.length > 0 ? uploadedUrls : null,
        locale,
      })
      if (result.ok) {
        setSubmitted(true)
      } else {
        setServerError(result.error === "rate_limited" ? tRateLimit("form") : t("form.errorGeneral"))
      }
    } catch {
      setServerError(t("form.errorGeneral"))
    }
  }

  if (submitted) {
    return (
      <div className="rounded-xl bg-forest/10 p-8 text-center">
        <CheckCircle2 className="mx-auto mb-3 h-12 w-12 text-forest" />
        <h4 className="mb-2 font-semibold text-forest">{t("form.successTitle")}</h4>
        <p className="text-sm text-muted-foreground">{t("form.successBody")}</p>
      </div>
    )
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
      <PostCategoryField
        value={category}
        onChange={(v) => form.setValue("category", v, { shouldValidate: true })}
      />

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="boulderAuthorName">
            {t("form.authorName")} <span className="text-destructive">*</span>
          </Label>
          <Input
            id="boulderAuthorName"
            placeholder={t("form.authorNamePlaceholder")}
            suppressHydrationWarning
            {...form.register("authorName")}
          />
          {form.formState.errors.authorName && (
            <p className="text-xs text-destructive" role="alert">
              {form.formState.errors.authorName.message}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="boulderVisitDate">
            {t("form.visitDate")} <span className="text-destructive">*</span>
          </Label>
          <Input
            id="boulderVisitDate"
            type="date"
            max={bogotaToday()}
            suppressHydrationWarning
            {...form.register("visitDate")}
          />
          {form.formState.errors.visitDate && (
            <p className="text-xs text-destructive" role="alert">
              {form.formState.errors.visitDate.message}
            </p>
          )}
        </div>
      </div>

      <div className="space-y-1.5">
        <Label>{t("form.problemIds")}</Label>
        <p className="text-xs text-muted-foreground">{t("form.problemIdsHint")}</p>
        <MultiSelectPopover
          label={t("form.problemSelectPlaceholder")}
          options={problemOptions.map((option) => ({
            value: option.value,
            label: `${tRoute(`${option.baseId}.name` as Parameters<typeof tRoute>[0])} · ${
              (tRoute.raw(`${option.baseId}.problems` as Parameters<typeof tRoute>[0]) as { name: string }[])[
                option.problemIndex
              ]?.name ?? option.problemId
            }`,
          }))}
          selected={selectedProblems}
          onChange={handleProblemsChange}
          placeholder={t("form.problemSelectPlaceholder")}
          selectedLabel={(count) => t("form.problemSelectedCount", { count })}
        />
        {form.formState.errors.problemIds && (
          <p className="text-xs text-destructive" role="alert">
            {form.formState.errors.problemIds.message}
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="boulderComment">
          {t("form.comment")} <span className="text-destructive">*</span>
        </Label>
        <Textarea
          id="boulderComment"
          placeholder={t("form.commentPlaceholder")}
          rows={4}
          {...form.register("comment")}
        />
        {form.formState.errors.comment && (
          <p className="text-xs text-destructive" role="alert">
            {form.formState.errors.comment.message}
          </p>
        )}
      </div>

      {category === CATEGORY_REQUIRES_RATING && (
        <div className="space-y-2">
          <Label>
            {t("form.rating")} <span className="text-destructive">*</span>
          </Label>
          <div className="flex gap-1">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                onClick={() => form.setValue("rating", star, { shouldValidate: true })}
                onMouseEnter={() => setHovered(star)}
                onMouseLeave={() => setHovered(0)}
                aria-label={`${star} de 5 estrellas`}
                className="rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Star
                  className={cn(
                    "h-8 w-8 transition-colors",
                    (hovered || rating) >= star
                      ? "fill-orange text-orange"
                      : "text-muted-foreground/40"
                  )}
                />
              </button>
            ))}
          </div>
          {form.formState.errors.rating && (
            <p className="text-xs text-destructive" role="alert">
              {form.formState.errors.rating.message}
            </p>
          )}
        </div>
      )}

      {category === CATEGORY_REQUIRES_URGENCY && (
        <UrgencyLevelField
          value={urgencyLevel}
          onChange={(v) => form.setValue("urgencyLevel", v, { shouldValidate: true })}
          error={form.formState.errors.urgencyLevel?.message}
        />
      )}

      <ContactField
        control={form.control}
        name="contactInfo"
        label={`${t("form.contactInfo")} *`}
        placeholder={t("form.contactInfoPlaceholder")}
        hint={t("form.contactInfoHint")}
      />

      {/* ── Multimedia ── */}
      <div className="space-y-2">
        <p className="text-sm font-medium text-foreground">{t("form.mediaSection")}</p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              if (showSocialInput) form.setValue("socialMediaUrl", "")
              setShowSocialInput((v) => !v)
            }}
            className={cn(
              "flex items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors",
              showSocialInput
                ? "border-forest bg-forest/10 text-forest"
                : "border-border text-muted-foreground hover:bg-muted/50"
            )}
          >
            <Link2 className="h-4 w-4" />
            {t("form.mediaTypeSocial")}
          </button>

          <button
            type="button"
            onClick={() => {
              if (showUploadInput) setUploadedUrls([])
              setShowUploadInput((v) => !v)
            }}
            className={cn(
              "flex items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors",
              showUploadInput
                ? "border-forest bg-forest/10 text-forest"
                : "border-border text-muted-foreground hover:bg-muted/50"
            )}
          >
            <Upload className="h-4 w-4" />
            {t("form.mediaTypeUpload")}
          </button>
        </div>

        {showSocialInput && (
          <SocialUrlField
            url={socialMediaUrl ?? ""}
            registration={form.register("socialMediaUrl")}
            error={form.formState.errors.socialMediaUrl?.message}
            t={t}
          />
        )}
        {showUploadInput && privacyConsent && (
          <MediaUploader
            onUrlsChange={setUploadedUrls}
            labels={{
              notConfigured: t("form.uploadNotConfigured"),
              dropHint: t("form.uploadDrop"),
              fileHint: t("form.uploadHint"),
            }}
          />
        )}
        {showUploadInput && !privacyConsent && (
          <p className="text-sm text-muted-foreground">{tConsent("uploadFirst")}</p>
        )}
      </div>

      <PrivacyConsentField
        id="boulderPrivacyConsent"
        purpose="publicacion"
        checked={Boolean(privacyConsent)}
        onChange={(checked) => form.setValue("privacyConsent", checked, { shouldValidate: true })}
        error={form.formState.errors.privacyConsent?.message}
      />

      {serverError && (
        <p className="rounded-lg bg-destructive/10 px-4 py-3 text-sm text-destructive" role="alert">
          {serverError}
        </p>
      )}

      <Button
        type="submit"
        className="w-full bg-orange text-white hover:bg-orange-dark"
        disabled={form.formState.isSubmitting}
      >
        {form.formState.isSubmitting ? t("form.submitting") : t("form.submit")}
      </Button>
    </form>
  )
}

type SocialUrlFieldProps = {
  url: string
  registration: UseFormRegisterReturn<"socialMediaUrl">
  error?: string
  t: ReturnType<typeof useTranslations>
}

function SocialUrlField({ url, registration, error, t }: SocialUrlFieldProps) {
  const platform = url.startsWith("https://") ? detectPlatform(url) : null

  const platformLabels: Record<string, string> = {
    youtube: "YouTube",
    instagram: "Instagram",
    facebook: "Facebook",
    tiktok: "TikTok",
    vimeo: "Vimeo",
    unknown: t("form.socialPlatformUnknown"),
  }

  return (
    <div className="space-y-1.5 pt-1">
      <Input
        type="url"
        placeholder={t("form.socialMediaUrlPlaceholder")}
        suppressHydrationWarning
        {...registration}
      />
      {platform && (
        <p className="flex items-center gap-1 text-xs text-forest">
          <CheckCircle className="h-3 w-3" />
          {platformLabels[platform]}
        </p>
      )}
      <p className="text-xs text-muted-foreground">{t("form.socialMediaUrlHint")}</p>
      {error && (
        <p className="text-xs text-destructive" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
