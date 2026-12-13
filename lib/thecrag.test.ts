import assert from "node:assert/strict"
import { test } from "node:test"
import { MURO_ROUTES } from "./muro/routes"
import { THECRAG_AREAS, getTheCragAreaUrl, getTheCragUrl } from "./thecrag"

test("theCrag links open in the visitor's language", () => {
  assert.equal(getTheCragUrl("route", "123", "es"), "https://www.thecrag.com/es/escalar/colombia/route/123")
  assert.equal(getTheCragUrl("route", "123", "en"), "https://www.thecrag.com/en/climbing/colombia/route/123")
})

test("the wall and the boulder zone each link to their own area", () => {
  assert.equal(getTheCragAreaUrl("muro", "es"), "https://www.thecrag.com/es/escalar/colombia/area/9753139032")
  assert.equal(getTheCragAreaUrl("boulder", "en"), "https://www.thecrag.com/en/climbing/colombia/area/13431990894")
  assert.notEqual(THECRAG_AREAS.muro, THECRAG_AREAS.boulder)
})

test("every wall route has its own numeric theCrag id", () => {
  const ids = MURO_ROUTES.map((route) => route.theCragId)
  const areaIds: string[] = Object.values(THECRAG_AREAS)
  for (const id of ids) assert.match(id ?? "", /^\d+$/)
  assert.equal(new Set(ids).size, ids.length, "two routes share a theCrag id")
  assert.ok(!ids.some((id) => areaIds.includes(id ?? "")), "a route points to an area instead of its own page")
})
