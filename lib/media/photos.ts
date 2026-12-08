import { R2_BASE_URL } from "@/lib/media/r2-url"

/**
 * Photos used by the public pages. Each one has a single description per
 * language in messages (namespace "Photos", same key), so a photo always
 * travels with the text that describes it. Show them with `SitePhoto`.
 *
 * Describe what is seen in the photo, not the section it appears in.
 */
const PATHS = {
  // Landscape
  mountainMist: "Naturaleza-paisajes/IMG_20250816_072053834_HDR.jpg",
  mountainSunny: "Naturaleza-paisajes/IMG_20250928_155311746_HDR.jpg",
  mountainAfternoon: "Naturaleza-paisajes/IMG_20251227_174155207_HDR.jpg",
  mountainCloudy: "Naturaleza-paisajes/IMG_20251130_160815255_HDR.jpg",
  mountainClouds: "Naturaleza-paisajes/IMG_20250630_082403416_HDR.jpg",
  mountainDog: "Muro bendito sea/IMG_20250127_174825642_HDR.jpg",
  stoneSteps: "Naturaleza-paisajes/IMG_20250712_161127448_HDR.jpg",
  treeMist: "Naturaleza-paisajes/IMG_20250710_152822224_MFNR.jpg",
  bromeliad: "Naturaleza-paisajes/IMG_20250127_121755579_MFNR.jpg",
  meadowDog: "Naturaleza-paisajes/IMG_20250225_140005398_MFNR.jpg",
  meadowArrow: "Naturaleza-paisajes/IMG_20250225_135937239_HDR.jpg",
  // The leaf of the logo (Oreopanax bogotensis), given by the owner on 2026-12-08
  higueronLeaf: "Naturaleza-paisajes/hoja-higueron.webp",
  // Climbing
  wallTwoClimbers: "Muro bendito sea/IMG_20240914_102802.jpg",
  wallGroup: "Muro bendito sea/IMG_20240914_102757.jpg",
  wallSun: "Muro bendito sea/IMG_20251015_062609145_HDR.jpg",
  wallForest: "Muro bendito sea/IMG_20250111_141453567_SR.jpg",
  wallMountain: "Muro bendito sea/IMG_20250322_174755948_HDR.jpg",
  climberHigh: "Muro bendito sea/Img11.jpg",
  climberPockets: "Muro bendito sea/Img12.jpg",
  helmetsGroup: "Muro bendito sea/Img13.jpg",
  climberBelayer: "Muro bendito sea/Img14.jpg",
  climberYellow: "Muro bendito sea/Img15.jpg",
  climberMist: "Muro bendito sea/IMG_20250212_082236976_MFNR.jpg",
  // Boulder
  boulderPeople: "Boulders/IMG_20250920_092321682_HDR.jpg",
  boulderFestival: "Boulders/IMG_20250920_100731134_MFNR.jpg",
  boulderStoneWall: "Boulders/IMG_20250920_100954059_HDR.jpg",
  boulderSpotters: "Boulders/IMG_20250920_162115607_MFNR.jpg",
  boulderTall: "Boulders/IMG_20250914_143103460_MFNR.jpg",
  boulderMist: "Boulders/Img17.jpg",
  boulderMeadow: "Boulders/Img18.jpg",
  boulderMoss: "Boulders/Img22.jpg",
  boulderEdge: "Boulders/Img23.jpg",
  boulderTrees: "Boulders/IMG_20260430_120707095_HDR.jpg",
  // Camping
  tentMist: "Camping/IMG_20250920_125059918_HDR.jpg",
  tentsTwo: "Camping/IMG_20240914_110259.jpg",
  tentWhite: "Camping/IMG_20260116_175442021_MFNR.jpg",
  tentWhiteClose: "Camping/IMG_20260116_175452246_MFNR.jpg",
  tentBlue: "Camping/IMG_20260117_080602542_HDR.jpg",
  firepitLogs: "Camping/Fogata1.jpg",
  firepitGrass: "Camping/Fogata2.jpg",
  firepitWood: "Camping/Fogata3.jpg",
  firepitAshes: "Camping/Fogata4.jpg",
  firepitRock: "Camping/IMG_20260116_175500969_MFNR.jpg",
  campTrees: "Camping/IMG_20250129_074449185_HDR.jpg",
  stoneGrill: "Camping/IMG_20250225_134602260_HDR.jpg",
  campMeadowTrees: "Camping/IMG_20250225_134723182_MFNR.jpg",
  campMeadowMist: "Camping/IMG_20250225_134741147_HDR.jpg",
  campMeadow: "Camping/IMG_20250225_134909280_HDR.jpg",
} as const

export type PhotoName = keyof typeof PATHS

export const PHOTO_NAMES = Object.keys(PATHS) as PhotoName[]

export function photoUrl(name: PhotoName): string {
  return `${R2_BASE_URL}/${PATHS[name].split("/").map(encodeURIComponent).join("/")}`
}
