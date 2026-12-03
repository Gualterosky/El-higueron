import { Peralta } from "next/font/google"

/** Camping heading font. One file per zone so each font only loads in its own zone. */
export const campingFont = Peralta({ subsets: ["latin"], weight: "400", variable: "--font-zone" })
