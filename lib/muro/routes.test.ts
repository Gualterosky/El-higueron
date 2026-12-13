import assert from "node:assert/strict"
import { test } from "node:test"
import {
  getMuroRoutePath,
  getMuroRouteSlugs,
  getMuroSummary,
  parseMuroRouteSlug,
  type MuroRouteMeta,
} from "./routes"

const route = (level: string, subLevels?: string[]): MuroRouteMeta => ({
  id: "MBS99",
  number: 99,
  level,
  subLevels,
  height: "Por definir",
  anchors: "Por definir",
  styleKey: "deportiva",
  image: "",
  builders: "",
})

test("the range goes from the easiest to the hardest grade, letters included", () => {
  const summary = getMuroSummary([route("5.10c"), route("5.13a"), route("5.9"), route("5.12d")])
  assert.deepEqual(summary, { routes: 4, easiest: "5.9", hardest: "5.13a" })
})

test("projects count as routes but not as grades; both levels of a mixed route count", () => {
  const summary = getMuroSummary([route("Proyecto"), route("5.9 / 5.11b", ["5.9", "5.11b"]), route("5.10a")])
  assert.deepEqual(summary, { routes: 3, easiest: "5.9", hardest: "5.11b" })
})

test("the real wall: 15 routes from 5.9 to 5.13a", () => {
  assert.deepEqual(getMuroSummary(), { routes: 15, easiest: "5.9", hardest: "5.13a" })
})

test("links inside the site use the -H address", () => {
  assert.equal(getMuroRoutePath("MBS01"), "/muro/MBS01-H")
})

test("-H opens the normal page, the bare id is the QR address, anything else is not found", () => {
  assert.deepEqual(
    [parseMuroRouteSlug("MBS01-H")?.route.id, parseMuroRouteSlug("MBS01-H")?.fromQr],
    ["MBS01", false],
  )
  assert.deepEqual([parseMuroRouteSlug("MBS14")?.route.id, parseMuroRouteSlug("MBS14")?.fromQr], ["MBS14", true])
  for (const slug of ["MBS99", "MBS99-H", "MBS01-h", "MBS14-5.9", "MBS01-H-H", ""]) {
    assert.equal(parseMuroRouteSlug(slug), null, slug)
  }
})

test("each route has exactly its QR address and its -H address", () => {
  const slugs = getMuroRouteSlugs()
  assert.equal(slugs.length, 30)
  assert.ok(slugs.includes("MBS01") && slugs.includes("MBS01-H"))
  assert.equal(new Set(slugs).size, slugs.length)
})
