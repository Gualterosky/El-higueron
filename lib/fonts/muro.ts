import { Protest_Guerrilla } from "next/font/google"

/** Muro heading font. One file per zone so each font only loads in its own zone. */
export const muroFont = Protest_Guerrilla({ subsets: ["latin"], weight: "400", variable: "--font-zone" })
