import Image from "next/image"
import { Calendar, MapPin } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { Evento } from "@/lib/eventos/types"

export function EventoHero({ evento }: { evento: Evento }) {
  return (
    <section className="relative flex min-h-[70vh] items-center justify-center overflow-clip">
      <div className="absolute inset-0 z-0">
        <Image
          src={evento.imagenHero || "/placeholder.svg"}
          alt={evento.titulo}
          fill
          sizes="100vw"
          className="object-cover"
          priority
        />
        <div className="absolute inset-0 bg-forest/35 bg-gradient-to-b from-black/20 via-black/40 to-black/30" />
      </div>

      <div className="container relative z-10 mx-auto px-4 text-center text-shadow-lg lg:px-8">
        <span className="animate-fade-in-up mb-4 inline-block rounded-full bg-orange px-4 py-1.5 text-sm font-medium uppercase tracking-wider text-white text-shadow-none">
          {evento.etiqueta}
        </span>
        <h1 className="animate-fade-in-up animation-delay-100 mb-4 text-balance text-5xl text-white md:text-6xl lg:text-7xl">
          {evento.titulo}
        </h1>
        <p className="font-subtitle animate-fade-in-up animation-delay-200 mx-auto mb-8 max-w-2xl text-pretty text-lg text-white/90 md:text-xl">
          {evento.subtitulo}
        </p>

        <div className="animate-fade-in-up animation-delay-300 mb-8 flex flex-col items-center justify-center gap-4 text-white/90 sm:flex-row sm:gap-8">
          {evento.fecha && (
            <div className="flex items-center gap-2">
              <Calendar className="h-5 w-5 text-orange-light" />
              <span>{evento.fecha}</span>
            </div>
          )}
          {evento.lugar && (
            <div className="flex items-center gap-2">
              <MapPin className="h-5 w-5 text-orange-light" />
              <span>{evento.lugar}</span>
            </div>
          )}
        </div>

        {evento.textoCta && (
          <Button
            asChild
            size="lg"
            className="animate-fade-in-up animation-delay-400 bg-orange text-white text-shadow-none hover:bg-orange-dark"
          >
            <a href="#inscripcion">{evento.textoCta}</a>
          </Button>
        )}
      </div>
    </section>
  )
}
