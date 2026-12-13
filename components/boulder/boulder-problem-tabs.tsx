"use client"

import Image from "next/image"
import { GradeBadge } from "@/components/grades/grade-badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

export type ProblemTab = {
  id: string
  number: number
  name: string
  grade: string
  description: string
  image: string
}

/** One tab per problem of the block: its photo, its grade on the difficulty colour and its text
 *  (system_architecture.md, section 40). The texts arrive ready, from the server. */
export function BoulderProblemTabs({ problems, label }: { problems: ProblemTab[]; label: string }) {
  if (problems.length === 0) return null

  return (
    <Tabs defaultValue={problems[0].id}>
      <TabsList aria-label={label} className="h-auto w-full flex-wrap justify-start gap-1 bg-transparent p-0">
        {problems.map((problem) => (
          <TabsTrigger
            key={problem.id}
            value={problem.id}
            className="flex-none gap-2 rounded-full border border-border bg-card px-4 py-2 data-[state=active]:border-forest data-[state=active]:bg-forest data-[state=active]:text-white"
          >
            <span className="font-title text-base">{problem.number}</span>
            {problem.name}
          </TabsTrigger>
        ))}
      </TabsList>

      {problems.map((problem) => (
        <TabsContent key={problem.id} value={problem.id} className="mt-6">
          <div className="grid items-start gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-10">
            <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-forest/10">
              <Image
                src={problem.image}
                alt={problem.name}
                fill
                sizes="(min-width: 768px) 40vw, 100vw"
                className="object-cover"
              />
              <GradeBadge grade={problem.grade} showName className="absolute left-3 top-3 px-3 py-1" />
            </div>
            <div>
              <p className="font-title text-3xl text-forest">{problem.name}</p>
              <p className="mt-4 leading-relaxed text-muted-foreground">{problem.description}</p>
            </div>
          </div>
        </TabsContent>
      ))}
    </Tabs>
  )
}
