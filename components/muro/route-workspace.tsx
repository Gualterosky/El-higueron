"use client"

import { useRef, useState, useSyncExternalStore, type ReactNode } from "react"
import { useTranslations } from "next-intl"
import { ExternalLink, User } from "lucide-react"
import { GradeBadge } from "@/components/grades/grade-badge"
import { RouteProfile } from "@/components/muro/route-profile"
import { TheCragLink } from "@/components/thecrag/thecrag-link"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type { GradeLevel } from "@/lib/grades"

type TabKey = "description" | "tips" | "ascents" | "register"

/** The address only changes with a new page, so there is nothing to subscribe to. */
const subscribeToNothing = () => () => {}

type Props = {
  number: number
  name: string
  grade: string
  level: GradeLevel
  height: string
  anchors: string
  description: string
  builders: string
  tips: string[]
  meters: number | null
  anchorCount: number | null
  maxMeters: number
  theCragHref?: string
  /** Server-rendered content of the "Ascensos" and "Registrar" tabs, and what goes under the tabs. */
  ascents: ReactNode
  register: ReactNode
  after: ReactNode
}

/**
 * Body of a route page: tabs on the left (description, tips, ascents, register), the profile
 * and the main buttons on the right. It also shows the quick card for people who arrive from the
 * QR at the wall (`?vista=pared`). It lives in one client component because the buttons of the
 * side column and of the card change the tab.
 */
export function RouteWorkspace({
  number,
  name,
  grade,
  level,
  height,
  anchors,
  description,
  builders,
  tips,
  meters,
  anchorCount,
  maxMeters,
  theCragHref,
  ascents,
  register,
  after,
}: Props) {
  const t = useTranslations("MuroRoute")
  const tCrag = useTranslations("TheCrag")
  const [tab, setTab] = useState<TabKey>("description")
  const [wallDismissed, setWallDismissed] = useState(false)
  const tabsRef = useRef<HTMLDivElement>(null)

  // Read in the browser, not with useSearchParams: that would leave the static page empty.
  const wallRequested = useSyncExternalStore(
    subscribeToNothing,
    () => new URLSearchParams(window.location.search).get("vista") === "pared",
    () => false,
  )
  const wallOpen = wallRequested && !wallDismissed

  function closeWall() {
    setWallDismissed(true)
    window.history.replaceState(null, "", window.location.pathname)
  }

  function goToRegister() {
    closeWall()
    setTab("register")
    // After the dialog has released the page, so the scroll is not blocked.
    window.setTimeout(() => tabsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50)
  }

  const tabClass =
    "h-12 flex-none rounded-none border-0 border-b-2 border-transparent bg-transparent px-4 text-base shadow-none data-[state=active]:border-orange data-[state=active]:bg-transparent data-[state=active]:text-forest data-[state=active]:shadow-none dark:data-[state=active]:bg-transparent"

  return (
    <section className="py-12 lg:py-16">
      <div className="container mx-auto px-4 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-14">
          <div ref={tabsRef} className="min-w-0 scroll-mt-24">
            <Tabs value={tab} onValueChange={(value) => setTab(value as TabKey)} className="gap-0">
              <TabsList
                aria-label={t("tabs.label")}
                className="h-auto w-full justify-start overflow-x-auto rounded-none border-b border-border bg-transparent p-0"
              >
                {(["description", "tips", "ascents", "register"] as const).map((key) => (
                  <TabsTrigger key={key} value={key} className={tabClass}>
                    {t(`tabs.${key}`)}
                  </TabsTrigger>
                ))}
              </TabsList>

              <TabsContent value="description" className="pt-8">
                <h2 className="sr-only">{t("descriptionTitle")}</h2>
                <p className="max-w-2xl text-lg leading-relaxed text-foreground/85">{description}</p>
                <div className="mt-8 flex max-w-2xl items-center gap-3 rounded-xl border border-border bg-beige p-4">
                  <User aria-hidden="true" className="h-5 w-5 shrink-0 text-forest" />
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                      {t("buildersLabel")}
                    </p>
                    <p className="font-medium text-foreground">{builders}</p>
                  </div>
                </div>
              </TabsContent>

              <TabsContent value="tips" className="pt-4">
                <h2 className="sr-only">{t("tipsTitle")}</h2>
                <ol>
                  {tips.map((tip, index) => (
                    <li key={tip} className="flex gap-5 border-b border-border py-5 last:border-b-0">
                      <span aria-hidden="true" className="font-title text-3xl leading-none text-orange-dark">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <span className="max-w-2xl pt-1 text-lg leading-relaxed text-foreground/85">{tip}</span>
                    </li>
                  ))}
                </ol>
              </TabsContent>

              <TabsContent value="ascents" className="pt-8">
                {ascents}
              </TabsContent>

              <TabsContent value="register" className="pt-8">
                <div className="max-w-2xl rounded-xl bg-white p-6 shadow-sm">
                  <h2 className="mb-6 text-lg font-semibold text-foreground">{t("registerTitle")}</h2>
                  {register}
                </div>
              </TabsContent>
            </Tabs>

            <div className="mt-12">{after}</div>
          </div>

          <aside className="flex flex-col gap-4 lg:sticky lg:top-24 lg:self-start">
            <RouteProfile
              name={name}
              heightLabel={height}
              meters={meters}
              anchors={anchorCount}
              maxMeters={maxMeters}
            />
            <Button
              size="lg"
              className="h-12 w-full bg-orange text-white hover:bg-orange-dark"
              onClick={goToRegister}
            >
              {t("actions.register")}
            </Button>
            {theCragHref ? (
              <TheCragLink
                href={theCragHref}
                label={tCrag("routeButton")}
                newTabLabel={tCrag("newTab")}
                className="h-12 w-full"
              />
            ) : null}
          </aside>
        </div>
      </div>

      <Dialog open={wallOpen} onOpenChange={(open) => (open ? setWallDismissed(false) : closeWall())}>
        <DialogContent
          showCloseButton={false}
          className="max-w-[calc(100%-2rem)] gap-5 rounded-3xl border-0 bg-forest p-7 text-white sm:max-w-md"
        >
          <DialogHeader className="gap-1 text-left sm:text-left">
            <DialogDescription className="text-white/80">{t("wallCard.intro")}</DialogDescription>
            <div className="flex items-baseline gap-4">
              <span aria-hidden="true" className="font-title text-7xl leading-none text-orange-light">
                {String(number).padStart(2, "0")}
              </span>
              <DialogTitle className="font-title text-3xl font-normal leading-tight text-white">{name}</DialogTitle>
            </div>
          </DialogHeader>

          <dl className="grid grid-cols-3 gap-2 border-y border-white/25 py-4 text-center">
            <div>
              <dt className="text-xs text-white/75">{t("labels.nivel")}</dt>
              <dd className="mt-1.5 flex justify-center">
                <GradeBadge grade={grade} level={level} />
              </dd>
            </div>
            <div>
              <dt className="text-xs text-white/75">{t("labels.altura")}</dt>
              <dd className="mt-1 font-title text-2xl">{height}</dd>
            </div>
            <div>
              <dt className="text-xs text-white/75">{t("labels.chapas")}</dt>
              <dd className="mt-1 font-title text-2xl">{anchors}</dd>
            </div>
          </dl>

          <div className="grid gap-3">
            <Button size="lg" className="h-12 bg-orange text-white hover:bg-orange-dark" onClick={goToRegister}>
              {t("actions.register")}
            </Button>
            {theCragHref ? (
              <Button
                asChild
                size="lg"
                variant="outline"
                className="h-12 border-white/60 bg-transparent text-white hover:bg-white hover:text-forest"
              >
                <a href={theCragHref} target="_blank" rel="noopener noreferrer">
                  {tCrag("routeButton")}
                  <ExternalLink aria-hidden="true" className="ml-2 h-4 w-4" />
                  <span className="sr-only">{tCrag("newTab")}</span>
                </a>
              </Button>
            ) : null}
            <Button variant="ghost" className="h-11 text-orange-light hover:bg-white/10 hover:text-orange-light" onClick={closeWall}>
              {t("wallCard.full")} ↓
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  )
}
