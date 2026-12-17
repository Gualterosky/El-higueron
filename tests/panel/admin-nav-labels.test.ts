import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, it } from "node:test"
import { ADMIN_NAV_GROUPS } from "@/components/panel/admin-navigation"

/**
 * The side menu reads its labels from `translations.nav`, a `Record<string, string>` built by hand in
 * the admin layout: a missing key compiles and renders an empty link. Every item of the menu must be there.
 */
describe("admin side menu labels", () => {
  const layout = readFileSync(join(process.cwd(), "app", "[locale]", "admin", "layout.tsx"), "utf8")

  it("passes a label to the menu for every item of every group", () => {
    const missing = ADMIN_NAV_GROUPS.flatMap((group) => group.items.map((item) => item.labelKey)).filter((key) => !layout.includes(`t("nav.${key}")`))
    assert.deepEqual(missing, [])
  })
})
