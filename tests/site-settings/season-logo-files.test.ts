import assert from "node:assert/strict"
import { test } from "node:test"
import { SEASON_ICON_FILES } from "@/lib/site-settings/season-logo-files"
import { SEASON_LOGOS } from "@/lib/site-settings/season-logo"

test("the share picture reads the same icon the site shows for each season", async () => {
  for (const [season, logo] of Object.entries(SEASON_LOGOS)) {
    const file = SEASON_ICON_FILES[season as keyof typeof SEASON_ICON_FILES]
    assert.equal(file.path, logo.icon, season)
    assert.ok((await file.read()).length > 0, season)
  }
})
