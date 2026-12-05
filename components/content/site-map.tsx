import { ExternalContentGate } from "@/components/external-media-consent"
import { cn } from "@/lib/utils"

/** Google Maps link to Camping El Higuerón: one place for the contact and visit pages. */
export const MAPS_URL = "https://maps.app.goo.gl/TDdgkTqjRL3mNb816"

const MAPS_EMBED_URL =
  "https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d1773.7359684558824!2d-73.9733160248513!3d4.563568754935271!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x8e3f97004a994e65%3A0x456db2104dfe6214!2sCamping%20El%20Higuer%C3%B3n!5e0!3m2!1ses-419!2sco!4v1777846746167!5m2!1ses-419!2sco"

/**
 * Embedded Google Maps. It loads only after the visitor accepts external content
 * (cookie policy); before that, the gate shows a button and the plain link.
 */
export function SiteMap({ title, height = 420, className }: { title: string; height?: number; className?: string }) {
  return (
    <div className={cn("overflow-hidden rounded-2xl shadow-sm", className)}>
      <ExternalContentGate provider="Google Maps" href={MAPS_URL}>
        <iframe
          src={MAPS_EMBED_URL}
          width="100%"
          height={height}
          style={{ border: 0 }}
          allowFullScreen
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          title={title}
          className="w-full"
        />
      </ExternalContentGate>
    </div>
  )
}
