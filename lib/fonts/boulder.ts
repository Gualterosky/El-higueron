import { Gasoek_One } from "next/font/google"

/** Boulder heading font. One file per zone so each font only loads in its own zone. */
export const boulderFont = Gasoek_One({ subsets: ["latin"], weight: "400", variable: "--font-zone" })
