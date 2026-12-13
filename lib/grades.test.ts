import assert from "node:assert/strict"
import { test } from "node:test"
import { BOULDERS } from "./boulder/boulders"
import { gradeLevel, hardestLevel, levelMarks, routeLevel } from "./grades"
import { MURO_ROUTES } from "./muro/routes"

test("wall grades map to five levels", () => {
  assert.equal(gradeLevel("5.8"), 1)
  assert.equal(gradeLevel("5.9"), 1)
  assert.equal(gradeLevel("5.10a"), 2)
  assert.equal(gradeLevel("5.10c"), 2)
  assert.equal(gradeLevel("5.11d"), 3)
  assert.equal(gradeLevel("5.12b"), 4)
  assert.equal(gradeLevel("5.13a"), 5)
  assert.equal(gradeLevel("5.14b"), 5)
})

test("boulder grades map to the same five levels", () => {
  assert.deepEqual(
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((v) => gradeLevel(`V${v}`)),
    [1, 1, 2, 2, 3, 3, 4, 4, 5, 5],
  )
})

test("anything that is not a grade is a project", () => {
  assert.equal(gradeLevel("Proyecto"), "project")
  assert.equal(gradeLevel("Por definir"), "project")
  assert.equal(gradeLevel(""), "project")
})

test("a route with two lines takes its hardest one", () => {
  assert.equal(routeLevel("5.9 / 5.11b"), 3)
  assert.equal(routeLevel("5.9"), 1)
  assert.equal(routeLevel("Proyecto"), "project")
  assert.equal(hardestLevel(["V3", "V5"]), 3)
  assert.equal(hardestLevel([]), "project")
})

test("marks repeat the level without colour", () => {
  assert.equal(levelMarks(1), "▮")
  assert.equal(levelMarks(5), "▮▮▮▮▮")
  assert.equal(levelMarks("project"), "–")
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
