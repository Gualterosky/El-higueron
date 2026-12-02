import { notFound } from "next/navigation"

/** Any address that does not exist shows app/[locale]/not-found.tsx, in its language. */
export default function UnknownPage() {
  notFound()
}
