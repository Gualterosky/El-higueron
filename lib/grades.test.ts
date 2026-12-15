import assert from "node:assert/strict"
import { test } from "node:test"
import { BOULDERS } from "./boulder/boulders"
import { gradeLevel, hardestLevel, levelMarks, routeLevel } from "./grades"
import { MURO_ROUTES } from "./muro/routes"
import { topoLineColor } from "./muro/topo"

test("wall grades map to three levels", () => {
  assert.equal(gradeLevel("5.8"), 1)
  assert.equal(gradeLevel("5.9"), 1)
  assert.equal(gradeLevel("5.10a"), 1)
  assert.equal(gradeLevel("5.10b"), 2)
  assert.equal(gradeLevel("5.10c"), 2)
  assert.equal(gradeLevel("5.11d"), 2)
  assert.equal(gradeLevel("5.12b"), 3)
  assert.equal(gradeLevel("5.13a"), 3)
  assert.equal(gradeLevel("5.14b"), 3)
})

test("boulder grades map to the same three levels", () => {
  assert.deepEqual(
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((v) => gradeLevel(`V${v}`)),
    [1, 1, 2, 2, 2, 2, 3, 3, 3, 3],
  )
})

test("anything that is not a grade is a project", () => {
  assert.equal(gradeLevel("Proyecto"), "project")
  assert.equal(gradeLevel("Por definir"), "project")
  assert.equal(gradeLevel(""), "project")
})

test("a route with two lines takes its hardest one", () => {
  assert.equal(routeLevel("5.9 / 5.11b"), 2)
  assert.equal(routeLevel("5.9"), 1)
  assert.equal(routeLevel("Proyecto"), "project")
  assert.equal(hardestLevel(["V3", "V6"]), 3)
  assert.equal(hardestLevel([]), "project")
})

test("marks repeat the level without colour", () => {
  assert.equal(levelMarks(1), "▮")
  assert.equal(levelMarks(3), "▮▮▮")
  assert.equal(levelMarks("project"), "–")
})

test("the level of each route has the color of its line in the topo", () => {
  const colors = { 1: "#ffd500", 2: "#f08a24", 3: "#d92d23", project: "#ffffff" }
  for (const route of MURO_ROUTES) {
    // The owner's topo draws MBS15 (5.9 / 5.11a) with the color of its easier line.
    const level = route.id === "MBS15" ? gradeLevel("5.9") : routeLevel(route.level)
    assert.equal(topoLineColor(route.id), colors[level], `${route.id} (${route.level})`)
  }
})

test("every route and every problem of the catalog has a level", () => {
  for (const route of MURO_ROUTES) {
    const level = routeLevel(route.level)
    assert.ok(level === "project" ? /proyecto/i.test(route.level) : level >= 1, `${route.id} has no level`)
  }
  for (const boulder of BOULDERS) {
    for (const problem of boulder.problems) {
      assert.notEqual(gradeLevel(problem.level), "project", `${boulder.id}-${problem.id} has no level`)
    }
  }
})
