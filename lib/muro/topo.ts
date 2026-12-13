/**
 * Where each route runs on the wall photo (`public/topo/muro-pared.jpg`, a crop of the owner's
 * topo "Rutas bendito sea.png"). Points go from the base of the route (the numbered box) to its
 * anchor, in pixels of the 712 x 904 photo. They were traced by eye over the drawn lines, so they
 * are close but not exact: the owner checks them in the page (system_architecture.md, section 40).
 */
export const TOPO_PHOTO = {
  src: "/topo/muro-pared.jpg",
  width: 712,
  height: 904,
} as const

export type TopoPoint = readonly [x: number, y: number]

export const TOPO_PATHS: Record<string, readonly TopoPoint[]> = {
  MBS01: [[30, 780], [38, 700], [48, 610], [54, 555], [54, 520]],
  MBS02: [[52, 800], [62, 720], [85, 590], [98, 500], [108, 420], [125, 355], [130, 330]],
  MBS03: [[90, 812], [100, 760], [104, 700], [107, 640], [113, 585], [128, 525], [140, 440], [152, 375], [160, 335]],
  MBS04: [[142, 848], [150, 780], [152, 700], [148, 630], [150, 580], [162, 545], [166, 530]],
  MBS05: [[128, 830], [130, 760], [128, 680], [122, 600], [110, 545], [97, 522]],
  MBS06: [[183, 840], [185, 790], [190, 740], [205, 670], [225, 590], [236, 540], [246, 480], [252, 430], [262, 370], [275, 300], [279, 250], [283, 190]],
  MBS07: [[258, 850], [270, 740], [272, 600], [290, 480], [300, 390], [305, 345], [318, 318], [326, 260], [327, 175]],
  MBS08: [[290, 850], [300, 780], [328, 660], [333, 520], [332, 420], [328, 330], [327, 250], [327, 160], [327, 60], [327, 42]],
  MBS09: [[313, 872], [330, 790], [345, 680], [360, 560], [370, 450], [372, 330], [375, 230], [382, 140], [385, 70]],
  MBS10: [[338, 880], [350, 820], [375, 740], [398, 690], [405, 640], [395, 600]],
  MBS11: [[368, 875], [378, 820], [400, 750], [430, 680], [450, 620], [460, 590], [478, 578]],
  MBS12: [[405, 868], [420, 810], [440, 745], [470, 680], [500, 620], [525, 570], [545, 510], [560, 440]],
  MBS13: [[510, 865], [512, 780], [522, 690], [540, 630], [558, 580], [572, 530], [585, 470], [590, 440]],
  MBS14: [[648, 800], [640, 745], [620, 680], [607, 610], [604, 550], [612, 505], [626, 465], [632, 440]],
  MBS15: [[672, 825], [671, 740], [669, 660], [673, 605], [667, 545], [663, 500], [663, 478]],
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

/** Foot of the route (the numbered box): the first traced point. */
export function topoBase(id: string): TopoPoint | null {
  const points = TOPO_PATHS[id]
  return points && points.length > 0 ? points[0] : null
}
