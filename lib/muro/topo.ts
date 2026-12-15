/**
 * Where each route runs on the wall photo (`public/topo/muro-pared.jpg`, a crop of the owner's
 * topo "Rutas bendito sea.png"), in pixels of the 712 x 904 photo. Points go from the foot of the
 * drawn line to the center of its anchor. They were measured from the pixels of each line, not by
 * eye (system_architecture.md, section 40.3).
 *
 * Routes 4 and 5 cross at the foot: 5 goes up to the right anchor and 4, drawn under it, to the
 * left one. Routes 7 and 8 share the line above their fork; 7 stops at the lower anchor.
 */
export const TOPO_PHOTO = {
  src: "/topo/muro-pared.jpg",
  width: 712,
  height: 904,
} as const

export type TopoPoint = readonly [x: number, y: number]

export const TOPO_PATHS: Record<string, readonly TopoPoint[]> = {
  MBS01: [[31.5, 773.5], [37.5, 724.5], [41.5, 649.5], [41.5, 625.5], [48.5, 587.5], [50.5, 573.5], [50.5, 562.5], [53.5, 517.5]],
  MBS02: [[52.5, 788.5], [54.5, 773.5], [60.5, 744.5], [65.5, 716.5], [72.5, 637.5], [85.5, 567.5], [98.5, 487.5], [99.5, 454.5], [105.5, 409.5], [117.5, 368.5], [130.5, 330.5]],
  MBS03: [[91.5, 803.5], [103.5, 765.5], [107.5, 737.5], [111.5, 643.5], [105.5, 604.5], [105.5, 594.5], [110.5, 573.5], [124.5, 537.5], [132.5, 503.5], [137.5, 467.5], [138.5, 452.5], [137.5, 427.5], [139.5, 405.5], [145.5, 376.5], [154.5, 346.5], [157.5, 341.5]],
  MBS04: [[144.5, 816.5], [149.5, 799.5], [151.5, 790.5], [150.5, 785.5], [142.5, 773.5], [134.5, 737.5], [131.5, 686.5], [131.5, 665.5], [125.5, 612.5], [124.5, 572.5], [121.5, 559.5], [110.5, 533.5], [95.5, 509.5]],
  MBS05: [[127.5, 816.5], [136.5, 773.5], [151.5, 677.5], [152.5, 637.5], [145.5, 603.5], [144.5, 584.5], [146.5, 574.5], [154.5, 552.5], [165.5, 533.5]],
  MBS06: [[184.5, 826.5], [181.5, 785.5], [187.5, 687.5], [188.5, 625.5], [194.5, 599.5], [201.5, 580.5], [209.5, 567.5], [226.5, 544.5], [233.5, 527.5], [237.5, 490.5], [244.5, 443.5], [264.5, 358.5], [270.5, 301.5], [272.5, 266.5], [280.5, 216.5], [283.5, 165.5]],
  MBS07: [[273.5, 838.5], [272.5, 768.5], [275.5, 733.5], [275.5, 677.5], [270.5, 615.5], [270.5, 600.5], [277.5, 544.5], [288.5, 491.5], [301.5, 414.5], [302.5, 406.5], [301.5, 359.5], [302.5, 347.5], [307.5, 336.5], [322.5, 308.5], [323.5, 299.5], [323.5, 256.5], [325.5, 218.5], [327.5, 167.5]],
  MBS08: [[280.5, 838.5], [289.5, 828.5], [295.5, 819.5], [299.5, 804.5], [301.5, 770.5], [310.5, 712.5], [313.5, 677.5], [313.5, 627.5], [315.5, 557.5], [327.5, 481.5], [331.5, 427.5], [332.5, 408.5], [331.5, 384.5], [327.5, 339.5], [323.5, 315.5], [323.5, 256.5], [328.5, 145.5], [326.5, 122.5], [326.5, 84.5], [327.5, 34.5]],
  MBS09: [[315.5, 858.5], [321.5, 834.5], [331.5, 787.5], [357.5, 692.5], [361.5, 673.5], [366.5, 635.5], [367.5, 576.5], [370.5, 550.5], [367.5, 511.5], [367.5, 486.5], [373.5, 413.5], [372.5, 387.5], [367.5, 350.5], [366.5, 326.5], [373.5, 231.5], [377.5, 154.5], [383.5, 103.5], [387.5, 56.5]],
  MBS10: [[339.5, 863.5], [346.5, 834.5], [357.5, 775.5], [373.5, 741.5], [385.5, 704.5], [396.5, 680.5], [400.5, 669.5], [403.5, 643.5], [402.5, 620.5], [392.5, 587.5]],
  MBS11: [[368.5, 860.5], [374.5, 845.5], [380.5, 823.5], [386.5, 796.5], [394.5, 767.5], [403.5, 746.5], [429.5, 692.5], [446.5, 654.5], [452.5, 634.5], [455.5, 602.5], [461.5, 591.5], [467.5, 584.5], [480.5, 567.5]],
  MBS12: [[404.5, 850.5], [417.5, 816.5], [425.5, 785.5], [441.5, 748.5], [459.5, 695.5], [472.5, 665.5], [502.5, 607.5], [522.5, 577.5], [527.5, 567.5], [537.5, 498.5], [539.5, 490.5], [551.5, 465.5], [551.5, 463.5], [562.5, 427.5]],
  MBS13: [[511.5, 849.5], [522.5, 694.5], [529.5, 672.5], [535.5, 659.5], [543.5, 619.5], [549.5, 605.5], [559.5, 571.5], [580.5, 478.5], [590.5, 433.5]],
  MBS14: [[646.5, 786.5], [641.5, 747.5], [626.5, 705.5], [624.5, 694.5], [624.5, 679.5], [613.5, 598.5], [604.5, 571.5], [602.5, 561.5], [607.5, 526.5], [612.5, 502.5], [620.5, 470.5], [631.5, 435.5]],
  MBS15: [[671.5, 812.5], [668.5, 747.5], [669.5, 641.5], [672.5, 600.5], [669.5, 572.5], [662.5, 554.5], [663.5, 544.5], [668.5, 518.5], [662.5, 472.5]],
}

/** Center of the numbered box of each route in the photo (about 36 px wide). */
const TOPO_BOXES: Record<string, TopoPoint> = {
  MBS01: [31.5, 794],
  MBS02: [52.5, 809],
  MBS03: [91, 824],
  MBS04: [140.5, 854],
  MBS05: [129, 839],
  MBS06: [184.5, 847],
  MBS07: [255, 862],
  MBS08: [291, 862],
  MBS09: [314.5, 880],
  MBS10: [338, 885],
  MBS11: [366, 882],
  MBS12: [405.5, 871],
  MBS13: [511.5, 871],
  MBS14: [649.5, 806],
  MBS15: [673.5, 833],
}

/** Marks of the photo that are drawn again over the line of the route. */
export type TopoMarks = {
  /** The line ends in an arrow instead of an anchor: its three corners, the tip first. */
  arrow?: readonly [TopoPoint, TopoPoint, TopoPoint]
  /** Center of the X drawn on the line. */
  cross?: TopoPoint
  /** Anchor in the middle of the line (routes with two grades). */
  middleAnchor?: TopoPoint
}

const TOPO_MARKS: Record<string, TopoMarks> = {
  MBS03: { arrow: [[164.5, 320], [142, 345.5], [170, 356]] },
  MBS13: { cross: [557, 585.5] },
  MBS14: { middleAnchor: [622.5, 628] },
  MBS15: { middleAnchor: [675, 590] },
}

export function topoMarks(id: string): TopoMarks {
  return TOPO_MARKS[id] ?? {}
}

/** Where a route is touched, when it is not the center of its box: box 4 is half hidden behind
 *  box 5, so it is touched on the part that can be seen. */
const TOPO_TOUCH: Record<string, TopoPoint> = { MBS04: [150, 856] }

/**
 * Color of each line in the photo, as drawn in the owner's topo: orange, red, white or yellow.
 * They are also the colors of the difficulty levels (--grade-N in app/globals.css).
 * The line keeps this color; a dark edge around it keeps it visible on the pale rock.
 */
const ORANGE = "#f08a24"
const RED = "#d92d23"
const WHITE = "#ffffff"
const YELLOW = "#ffd500"

export const TOPO_LINE_COLORS: Record<string, string> = {
  MBS01: ORANGE,
  MBS02: RED,
  MBS03: WHITE,
  MBS04: YELLOW,
  MBS05: YELLOW,
  MBS06: WHITE,
  MBS07: RED,
  MBS08: RED,
  MBS09: RED,
  MBS10: YELLOW,
  MBS11: ORANGE,
  MBS12: ORANGE,
  MBS13: ORANGE,
  MBS14: ORANGE,
  MBS15: YELLOW,
}

/** Color of the route's line in the photo; the fallback is only for an unknown id. */
export function topoLineColor(id: string): string {
  return TOPO_LINE_COLORS[id] ?? WHITE
}

const round = (value: number) => Math.round(value * 10) / 10

/** Smooth SVG path through the traced points (Catmull-Rom turned into cubic curves), so the
 *  highlight bends like the drawn line instead of cutting corners. Empty if the route is unknown. */
export function topoPathData(id: string): string {
  const points = TOPO_PATHS[id]
  if (!points || points.length === 0) return ""
  let data = `M${points[0][0]} ${points[0][1]}`
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i]
    const p1 = points[i]
    const p2 = points[i + 1]
    const p3 = points[i + 2] ?? p2
    const c1x = round(p1[0] + (p2[0] - p0[0]) / 6)
    const c1y = round(p1[1] + (p2[1] - p0[1]) / 6)
    const c2x = round(p2[0] - (p3[0] - p1[0]) / 6)
    const c2y = round(p2[1] - (p3[1] - p1[1]) / 6)
    data += ` C${c1x} ${c1y} ${c2x} ${c2y} ${p2[0]} ${p2[1]}`
  }
  return data
}

/** Top of the route (where its anchor is): the last traced point. */
export function topoAnchor(id: string): TopoPoint | null {
  const points = TOPO_PATHS[id]
  return points && points.length > 0 ? points[points.length - 1] : null
}

/** Center of the numbered box at the foot of the route. Null if the route is unknown. */
export function topoBox(id: string): TopoPoint | null {
  return TOPO_BOXES[id] ?? null
}

/** Where the route is touched on the photo: its numbered box. Null if the route is unknown. */
export function topoBase(id: string): TopoPoint | null {
  return TOPO_TOUCH[id] ?? topoBox(id)
}

/** Color of the number inside the box, as in the photo: white on red, black on the rest. */
export function topoNumberColor(id: string): string {
  return topoLineColor(id) === RED ? "#ffffff" : "#111111"
}
