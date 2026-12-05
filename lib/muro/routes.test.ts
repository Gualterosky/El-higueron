import assert from "node:assert/strict"
import { test } from "node:test"
import { getMuroSummary, type MuroRouteMeta } from "./routes"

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
