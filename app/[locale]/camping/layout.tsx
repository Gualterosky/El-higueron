import { campingFont } from "@/lib/fonts/camping"

export default function CampingLayout({ children }: { children: React.ReactNode }) {
  return <div className={`zone-type contents ${campingFont.variable}`}>{children}</div>
}
