import assert from "node:assert/strict"
import { test } from "node:test"
import { MURO_ROUTES } from "./routes"
import { TOPO_PATHS, TOPO_PHOTO, topoAnchor, topoBase, topoPathData } from "./topo"
import { WALL_MAX_HEIGHT, boltHeights, parseAnchorCount, parseHeightMeters } from "./profile"

test("heights are read from the catalog text", () => {
  assert.deepEqual(parseHeightMeters("12m"), { min: 12, max: 12 })
  assert.deepEqual(parseHeightMeters("8-16m"), { min: 8, max: 16 })
  assert.equal(parseHeightMeters("Por definir"), null)
  assert.equal(parseAnchorCount("9"), 9)
  assert.equal(parseAnchorCount("Por definir"), null)
})

test("the tallest route sets the scale", () => {
  assert.equal(WALL_MAX_HEIGHT, 33)
  for (const route of MURO_ROUTES) {
    const meters = parseHeightMeters(route.height)
    assert.ok(meters && meters.max <= WALL_MAX_HEIGHT, `${route.id} is taller than the scale`)
  }
})

test("bolts are spread between the first bolt and the anchor", () => {
  const heights = boltHeights(9, 12)
  assert.equal(heights.length, 9)
  assert.equal(heights[heights.length - 1], 12)
  assert.ok(heights[0] > 0 && heights[0] < 3)
  assert.deepEqual([...heights].sort((a, b) => a - b), heights)
  assert.deepEqual(boltHeights(1, 10), [10])
  assert.deepEqual(boltHeights(0, 10), [])
})

test("every route has a line traced on the wall photo", () => {
  for (const route of MURO_ROUTES) {
    const points = TOPO_PATHS[route.id]
    assert.ok(points && points.length >= 4, `${route.id} has no traced line`)
    for (const [x, y] of points) {
      assert.ok(x >= 0 && x <= TOPO_PHOTO.width && y >= 0 && y <= TOPO_PHOTO.height, `${route.id} leaves the photo`)
    }
    assert.match(topoPathData(route.id), /^M[\d.]+ [\d.]+( C[\d. ]+)+$/)
    // From the foot (low in the photo) up to the anchor (higher).
    assert.ok(topoBase(route.id)![1] > topoAnchor(route.id)![1], `${route.id} runs downwards`)
  }
  assert.equal(topoPathData("MBS99"), "")
  assert.equal(topoAnchor("MBS99"), null)
})
