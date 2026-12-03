import assert from "node:assert/strict"
import { existsSync } from "node:fs"
import path from "node:path"
import { test } from "node:test"
import { SEASON_LOGOS } from "@/lib/site-settings/season-logo"
import { DEFAULT_SEASON, SEASONS, isSeason, toSeason } from "@/lib/site-settings/types"

test("an unknown season falls back to the default one", () => {
  assert.equal(toSeason("verano"), "verano")
  assert.equal(toSeason("invierno"), "invierno")
  for (const value of ["", "otoño", null, undefined, 1, {}]) {
    assert.equal(isSeason(value), false)
    assert.equal(toSeason(value), DEFAULT_SEASON)
  }
})

test("every season has its logo and tab icon in public/", () => {
  for (const season of SEASONS) {
    const { src, icon } = SEASON_LOGOS[season]
    for (const file of [src, icon]) {
      assert.ok(existsSync(path.join(process.cwd(), "public", file)), `missing ${file}`)
    }
  }
})
