import { AvailabilityBadge } from "@/components/equipos/availability-badge"
import { ComboImage } from "@/components/equipos/combo-image"

type Props = {
  name: string
  imageUrl: string | null
  partImages: string[]
  available: boolean
  /** "1 × Carpa de acampar Simond MT500" with its prices, one per part (comboPartPrices). */
  parts: { id: string; text: string; normal: string | null; inCombo: string | null }[]
  priceText: string
  /** Only when the combo is cheaper than its items one by one. */
  savings: { separately: string; combo: string; amount: string } | null
  labels: {
    availability: string
    includes: string
    separately: string
    inCombo: string
    /** Read aloud before each price, since the strike-through is only visual. */
    normalPrice: string
    comboPrice: string
  }
}

/** Combo on the public /equipos page (section 6.b.2 of system_architecture.md). */
export function EquipmentComboCard({
  name,
  imageUrl,
  partImages,
  available,
  parts,
  priceText,
  savings,
  labels,
}: Props) {
  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-border/60 bg-white shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lg">
      <div className="relative aspect-[4/3] overflow-hidden bg-muted">
        <ComboImage
          imageUrl={imageUrl}
          partImages={partImages}
          alt={name}
          sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
          className="h-full w-full transition-transform duration-500 group-hover:scale-105"
          iconClassName="h-20 w-20"
        />
        <AvailabilityBadge available={available} label={labels.availability} />
      </div>

      <div className="flex flex-1 flex-col gap-4 p-5">
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-xl font-bold leading-tight text-forest">{name}</h3>
          <p className="shrink-0 rounded-lg bg-orange/10 px-2.5 py-1 text-right text-sm font-bold text-orange-dark">
            {priceText}
          </p>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{labels.includes}</p>
          <ul className="divide-y divide-border/60 text-sm text-foreground/90">
            {parts.map((part) => (
              <li key={part.id} className="flex items-start justify-between gap-3 py-2">
                <span className="min-w-0">{part.text}</span>
                <span className="flex shrink-0 flex-col items-end tabular-nums">
                  {part.normal && (
                    <span className={part.inCombo ? "text-xs text-muted-foreground line-through" : "font-medium"}>
                      <span className="sr-only">{labels.normalPrice} </span>
                      {part.normal}
                    </span>
                  )}
                  {part.inCombo && (
                    <span className="font-semibold text-forest">
                      <span className="sr-only">{labels.comboPrice} </span>
                      {part.inCombo}
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </div>

        {savings && (
          <div className="mt-auto space-y-3">
            <dl className="space-y-1 rounded-lg bg-beige/50 px-3 py-2.5 text-sm tabular-nums">
              <div className="flex justify-between gap-3 text-muted-foreground">
                <dt>{labels.separately}</dt>
                <dd className="line-through">{savings.separately}</dd>
              </div>
              <div className="flex justify-between gap-3 font-bold text-forest">
                <dt>{labels.inCombo}</dt>
                <dd>{savings.combo}</dd>
              </div>
            </dl>
            <p className="rounded-lg bg-forest px-3 py-2 text-center text-sm font-semibold text-white">{savings.amount}</p>
          </div>
        )}
      </div>
    </article>
  )
}
