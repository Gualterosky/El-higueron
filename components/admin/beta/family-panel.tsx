"use client"

import { useState } from "react"
import { useTranslations } from "next-intl"
import { saveFamilyAnswerAction } from "@/lib/beta/content-actions"
import { AGE_KEYS, FAMILY_QUESTIONS, MAX_ANSWER_LENGTH, familyBringList, type AgeKey, type FamilyQuestion } from "@/lib/beta/content"
import { cn } from "@/lib/utils"
import { Choice, SECONDARY } from "./beta-parts"
import { FIELD, IdeaError, useIdeaAction } from "./idea-parts"

/** One question with its answer and a small editor. The editor keeps its own draft until saved. */
function Question({ question, answer }: { question: FamilyQuestion; answer: string | undefined }) {
  const t = useTranslations("Panel.beta.ideas.family")
  const { run, pending, error } = useIdeaAction()
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(answer ?? "")

  async function save(event: React.FormEvent) {
    event.preventDefault()
    const result = await run(() => saveFamilyAnswerAction({ key: question, answer: draft }))
    if (result?.ok) setEditing(false)
  }

  return (
    <li className="space-y-2 rounded-xl border border-forest/20 bg-white p-4">
      <h4 className="font-semibold">{t(`questions.${question}`)}</h4>
      {editing ? (
        <form onSubmit={save} className="space-y-3">
          <label htmlFor={`family-${question}`} className="sr-only">{t("answerLabel", { question: t(`questions.${question}`) })}</label>
          <textarea id={`family-${question}`} value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={MAX_ANSWER_LENGTH} rows={3} className={FIELD} />
          <IdeaError error={error} />
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={pending} className={cn(SECONDARY, "bg-forest text-white hover:bg-forest/90")}>{t("save")}</button>
            <button type="button" onClick={() => { setDraft(answer ?? ""); setEditing(false) }} className={SECONDARY}>{t("cancel")}</button>
          </div>
        </form>
      ) : (
        <>
          {answer ? <p className="whitespace-pre-line break-words">{answer}</p> : <p className="rounded-lg bg-[#ffd9a8] px-3 py-2 text-[#3d1d00]">{t("missing")}</p>}
          <button type="button" onClick={() => { setDraft(answer ?? ""); setEditing(true) }} className={SECONDARY}>{answer ? t("edit") : t("write")}</button>
        </>
      )}
    </li>
  )
}

/** Plan familiar: what to bring by age, and the answers the team gives to what parents ask. */
export function FamilyPanel({ answers }: { answers: Record<string, string> }) {
  const t = useTranslations("Panel.beta.ideas.family")
  const [ages, setAges] = useState<AgeKey[]>(["kids"])
  const toggle = (age: AgeKey) => setAges((current) => (current.includes(age) ? current.filter((value) => value !== age) : [...current, age]))

  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <section aria-labelledby="family-bring" className="space-y-4">
        <h3 id="family-bring" className="font-title text-2xl">{t("agesTitle")}</h3>
        <div role="group" aria-label={t("agesLabel")} className="flex flex-wrap gap-2">
          {AGE_KEYS.map((age) => (
            <Choice key={age} active={ages.includes(age)} onClick={() => toggle(age)}>{t(`ages.${age}`)}</Choice>
          ))}
        </div>
        <h4 className="font-semibold">{t("bringTitle")}</h4>
        <ul className="list-disc space-y-1.5 pl-5 text-base">
          {familyBringList(ages).map((key) => (
            <li key={key}>{t(`bring.${key}`)}</li>
          ))}
        </ul>
        <p className="text-sm text-muted-foreground">{t("bringHint")}</p>
      </section>
      <section aria-labelledby="family-answers" className="space-y-4">
        <h3 id="family-answers" className="font-title text-2xl">{t("answersTitle")}</h3>
        <p className="text-muted-foreground">{t("answersText")}</p>
        <ul className="space-y-3">
          {FAMILY_QUESTIONS.map((question) => (
            <Question key={`${question}:${answers[question] ?? ""}`} question={question} answer={answers[question]} />
          ))}
        </ul>
      </section>
    </div>
  )
}
