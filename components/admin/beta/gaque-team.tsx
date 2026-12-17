"use client"

import { useState } from "react"
import Image from "next/image"
import { Copy } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { toast } from "sonner"
import {
  briefingAction, postAction, questionsAction,
  type BriefingView, type PostView, type QuestionsView,
} from "@/lib/clima/beta-actions"
import { cn } from "@/lib/utils"
import { FOCUS, PRIMARY, SECONDARY, Tool } from "./beta-parts"
import { GaqueSays, GaqueStatus, useGaque } from "./gaque-parts"
import type { OccasionCard } from "./gaque-panel"

/** The only way out of this page: the person copies the text and decides what to do with it. */
function CopyButton({ text }: { text: string }) {
  const t = useTranslations("Panel.beta.briefing")
  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      toast.success(t("copied"))
    } catch {
      toast.error(t("copyError"))
    }
  }
  return (
    <button type="button" onClick={copy} className={SECONDARY}>
      <Copy aria-hidden="true" className="size-4" />
      {t("copy")}
    </button>
  )
}

export function GaqueBriefing() {
  const t = useTranslations("Panel.beta.briefing")
  const locale = useLocale()
  const gaque = useGaque<BriefingView>()
  const data = gaque.data

  return (
    <Tool title={t("title")} text={t("text")}>
      {!data && <button type="button" disabled={gaque.disabled} onClick={() => gaque.run(() => briefingAction(locale))} className={PRIMARY}>{t("submit")}</button>}
      {data && (
        <>
          <div className="flex flex-wrap items-start gap-8">
            <GaqueSays className="flex-[2_1_22rem]">
              {data.summary.map((text) => <p key={text}>{text}</p>)}
            </GaqueSays>
            <aside className="min-w-0 flex-[1_1_16rem] rounded-2xl bg-beige p-6">
              <h4 className="font-title text-2xl text-forest">{t("today")}</h4>
              <ul className="mt-3 list-disc space-y-2 pl-5">
                {data.tasks.map((task) => <li key={task}>{task}</li>)}
              </ul>
            </aside>
          </div>
          <div className="space-y-4 border-t border-border pt-6">
            <h4 className="font-title text-2xl leading-tight">{t("messagesTitle")}</h4>
            <p className="text-muted-foreground">{t(data.messages.length ? "messagesText" : "noMessages")}</p>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(20rem,100%),1fr))] items-start gap-5">
              {data.messages.map((message) => <MessageDraft key={message.night} message={message} />)}
            </div>
          </div>
        </>
      )}
      <GaqueStatus {...gaque} />
    </Tool>
  )
}

function MessageDraft({ message }: { message: BriefingView["messages"][number] }) {
  const t = useTranslations("Panel.beta.briefing")
  const [short, setShort] = useState(false)
  const text = short ? message.short : message.full
  return (
    <article className="rounded-2xl border border-border bg-background p-6">
      <p className="text-sm text-muted-foreground">{t("for", { people: message.people, day: message.night })}</p>
      <h5 className="mt-1 text-lg font-semibold">{message.subject}</h5>
      <p className="mt-3 whitespace-pre-line leading-relaxed">{text}</p>
      <div className="mt-5 flex flex-wrap gap-2.5">
        <CopyButton text={text} />
        <button type="button" onClick={() => setShort(!short)} className={SECONDARY}>{t(short ? "longer" : "shorter")}</button>
      </div>
    </article>
  )
}

export function GaquePosts({ occasions }: { occasions: OccasionCard[] }) {
  const t = useTranslations("Panel.beta.occasions")
  const locale = useLocale()
  const [selected, setSelected] = useState(occasions[0]?.id)
  const [posts, setPosts] = useState<Partial<Record<OccasionCard["id"], PostView>>>({})
  const gaque = useGaque<PostView>()
  const occasion = occasions.find(({ id }) => id === selected)
  const post = occasion && posts[occasion.id]

  async function write(renew: boolean) {
    if (!occasion) return
    const { id } = occasion
    const data = await gaque.run(() => postAction(locale, id, renew))
    if (data) setPosts((current) => ({ ...current, [id]: data }))
  }

  return (
    <Tool title={t("title")} text={t("text")}>
      {!occasion ? (
        <p className="rounded-xl bg-beige/60 px-5 py-4">{t("none")}</p>
      ) : (
        <div className="flex flex-wrap items-start gap-8">
          <div className="min-w-0 flex-[1_1_15rem] space-y-2.5">
            {occasions.map(({ id, name, why }) => (
              <button
                key={id}
                type="button"
                aria-pressed={id === selected}
                onClick={() => setSelected(id)}
                className={cn(
                  "block min-h-11 w-full rounded-xl border-2 px-5 py-4 text-left motion-safe:transition-colors",
                  FOCUS,
                  id === selected ? "border-forest bg-beige" : "border-border bg-white hover:bg-beige/40",
                )}
              >
                <span className="block text-lg font-semibold text-forest">{name}</span>
                <span className="text-[15px] text-foreground/80">{why}</span>
              </button>
            ))}
          </div>
          <article className="min-w-0 flex-[2_1_22rem] overflow-hidden rounded-2xl border border-border bg-background">
            <div className="relative aspect-[16/9]">
              <Image src={occasion.photo} alt="" fill sizes="(min-width: 1024px) 45vw, 100vw" className="object-cover" />
            </div>
            <div className="space-y-4 p-6">
              {post ? (
                <>
                  <h4 className="font-title text-3xl leading-tight">{post.headline}</h4>
                  <p className="whitespace-pre-line text-lg leading-relaxed">{post.text}</p>
                  <p className="border-t border-border pt-4 text-[15px]"><strong>{t("whyNow")}:</strong> {occasion.why}</p>
                  <p className="text-[15px]"><strong>{t("confirm")}:</strong> {post.confirm}</p>
                  <div className="flex flex-wrap gap-2.5">
                    <CopyButton text={`${post.headline}\n\n${post.text}`} />
                    <button type="button" disabled={gaque.disabled} onClick={() => write(true)} className={SECONDARY}>{t("another")}</button>
                  </div>
                </>
              ) : (
                <button type="button" disabled={gaque.disabled} onClick={() => write(false)} className={PRIMARY}>{t("submit")}</button>
              )}
              <GaqueStatus {...gaque} />
            </div>
          </article>
        </div>
      )}
    </Tool>
  )
}

export function GaqueQuestions() {
  const t = useTranslations("Panel.beta.questions")
  const locale = useLocale()
  const gaque = useGaque<QuestionsView>()
  const data = gaque.data
  const most = data?.groups[0]?.count ?? 1

  return (
    <Tool title={t("title")} text={t("text")}>
      {!data && <button type="button" disabled={gaque.disabled} onClick={() => gaque.run(() => questionsAction(locale))} className={PRIMARY}>{t("submit")}</button>}
      {data && (
        <div className="flex flex-wrap items-start gap-10">
          <div className="min-w-0 flex-[3_1_24rem]">
            <p className="mb-4 font-semibold">{t("counted", { total: data.total, days: data.days })}</p>
            {data.groups.length === 0 && data.total > 0 && <p>{t("noGroups")}</p>}
            <ul className="space-y-4">
              {data.groups.map(({ label, count }) => (
                <li key={label}>
                  <span className="flex justify-between gap-4">
                    <span>{label}</span>
                    <strong className="tabular-nums">{count}</strong>
                  </span>
                  <span aria-hidden="true" className="mt-1.5 block h-3 rounded-full bg-beige">
                    <span className="block h-full rounded-full bg-forest" style={{ width: `${(count / most) * 100}%` }} />
                  </span>
                </li>
              ))}
            </ul>
          </div>
          {data.ideas.length > 0 && (
            <aside className="min-w-0 flex-[2_1_18rem] rounded-2xl bg-beige p-6">
              <h4 className="font-title text-2xl text-forest">{t("ideas")}</h4>
              <ul className="mt-2">
                {data.ideas.map(({ title, why }) => (
                  <li key={title} className="border-b border-[#cdb995] py-3 last:border-0">
                    <strong className="block font-semibold">{title}</strong>
                    <span className="text-foreground/80">{why}</span>
                  </li>
                ))}
              </ul>
            </aside>
          )}
        </div>
      )}
      <GaqueStatus {...gaque} />
    </Tool>
  )
}
