import Image from "next/image"
import { getTranslations } from "next-intl/server"
import { photoUrl, type PhotoName } from "@/lib/media/photos"
import { cn } from "@/lib/utils"

/**
 * Photos floating around the title (system_architecture.md, section 26.9). Position and size are
 * shares of the cover, so the layout keeps its shape at every width. On phones only four stay,
 * pushed to the edges so they never cover the title.
 */
const FLOATING: { photo: PhotoName; className: string }[] = [
  { photo: "mountainSunny", className: "-left-[6%] top-[5%] w-[52%] aspect-[4/3] md:left-[4%] md:top-[8%] md:w-[21%]" },
  { photo: "bromeliad", className: "hidden md:block left-[30%] -top-[5%] w-[15%] aspect-square" },
  { photo: "climberMist", className: "hidden md:block right-[29%] top-[5%] w-[13%] aspect-[3/4]" },
  { photo: "tentBlue", className: "-right-[5%] top-[16%] w-[44%] aspect-[4/3] md:right-[4%] md:top-[10%] md:w-[20%]" },
  { photo: "climberPockets", className: "left-[6%] bottom-[6%] w-[36%] aspect-[3/4] md:left-[9%] md:bottom-[8%] md:w-[15%]" },
  { photo: "boulderMist", className: "hidden md:block left-[33%] -bottom-[3%] w-[20%] aspect-[3/2]" },
  { photo: "mountainDog", className: "-right-[6%] bottom-[12%] w-[54%] aspect-[4/3] md:right-[8%] md:bottom-[9%] md:w-[21%]" },
]

const DELAYS = ["", "animation-delay-100", "animation-delay-200", "animation-delay-300", "animation-delay-400"]

export async function GalleryHero() {
  const t = await getTranslations("Galeria")

  return (
    <section className="relative grid h-[calc(100svh-4rem)] min-h-[34rem] max-h-[56rem] place-items-center overflow-clip bg-forest">
      {FLOATING.map(({ photo, className }, index) => (
        <div
          key={photo}
          aria-hidden="true"
          className={cn(
            "animate-fade-in absolute overflow-clip rounded-xl shadow-[0_16px_34px_rgb(0_0_0/0.35)] transition-transform duration-300 hover:scale-[1.04] motion-reduce:transition-none",
            DELAYS[index % DELAYS.length],
            className,
          )}
        >
          <Image src={photoUrl(photo)} alt="" fill sizes="(min-width: 768px) 22vw, 55vw" className="object-cover" />
        </div>
      ))}
      <div className="relative z-10 px-5 text-center text-shadow-lg">
        <h1 className="animate-fade-in-up mb-4 text-5xl text-white md:text-7xl">{t("hero.title")}</h1>
        <p className="font-subtitle animate-fade-in-up animation-delay-100 mx-auto max-w-xl text-pretty text-lg text-white/90 md:text-xl">
          {t("hero.subtitle")}
        </p>
      </div>
    </section>
  )
}
