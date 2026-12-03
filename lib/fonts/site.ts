import { Faculty_Glyphic, Inter, Joti_One, Salsa } from "next/font/google"

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" })
const jotiOne = Joti_One({ subsets: ["latin"], weight: "400", variable: "--font-joti-one" })
const salsa = Salsa({ subsets: ["latin"], weight: "400", variable: "--font-salsa" })
const facultyGlyphic = Faculty_Glyphic({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-faculty-glyphic",
})

/** Fonts used on every page: body, brand name, headings and subtitles. */
export const siteFontVariables = [inter, jotiOne, salsa, facultyGlyphic]
  .map((font) => font.variable)
  .join(" ")
