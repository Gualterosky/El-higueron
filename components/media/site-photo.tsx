import Image from "next/image"
import { getTranslations } from "next-intl/server"
import { photoUrl, type PhotoName } from "@/lib/media/photos"

type Props = {
  name: PhotoName
  sizes: string
  className?: string
  priority?: boolean
}

/** Photo of the catalog with its own description. Fills its (relative) parent. */
export async function SitePhoto({ name, sizes, className = "object-cover", priority }: Props) {
  const t = await getTranslations("Photos")

  return (
    <Image src={photoUrl(name)} alt={t(name)} fill sizes={sizes} className={className} priority={priority} />
  )
}
