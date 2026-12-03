import assert from "node:assert/strict"
import { test } from "node:test"
import { routeGrades } from "./route-grades"

test("the letter of the grade is ignored", () => {
  assert.deepEqual(routeGrades("5.10c"), ["5.10"])
  assert.deepEqual(routeGrades("5.9"), ["5.9"])
})

test("a route with two levels appears in both", () => {
  assert.deepEqual(routeGrades("5.9 / 5.11b"), ["5.9", "5.11"])
})

test("projects are their own group in both languages", () => {
  assert.deepEqual(routeGrades("Proyecto"), ["Proyecto"])
  assert.deepEqual(routeGrades("Project"), ["Project"])
})
