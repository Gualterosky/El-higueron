import { test } from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import { DEFAULT_HIDDEN_SECTIONS, type HiddenSections } from "../site-settings/types"
import { buildRobots, buildSitemap, NOT_IN_SITEMAP, PUBLIC_PAGES, visiblePublicPages } from "./public-pages"

const SITE = "https://elhigueron.xyz"
const LOCALE_DIR = path.join(process.cwd(), "app", "[locale]")
const allVisible = Object.fromEntries(
  Object.keys(DEFAULT_HIDDEN_SECTIONS).map((key) => [key, false]),
) as HiddenSections

/** Every `page.tsx` under app/[locale], as a path without the language ("/" for the home page). */
function pagePaths(dir = LOCALE_DIR, prefix = ""): string[] {
  const found: string[] = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) found.push(...pagePaths(path.join(dir, entry.name), `${prefix}/${entry.name}`))
    else if (entry.name === "page.tsx") found.push(prefix || "/")
  }
  return found
}

function isExcluded(pagePath: string): boolean {
  return Object.keys(NOT_IN_SITEMAP).some((rule) =>
    rule.endsWith("/*")
      ? pagePath === rule.slice(0, -2) || pagePath.startsWith(rule.slice(0, -1))
      : pagePath === rule,
  )
}

/** Panel switch the page (or a layout above it) checks with assertSectionVisible, if any. */
function sectionInCode(pagePath: string): string | undefined {
  const parts = pagePath === "/" ? [] : pagePath.slice(1).split("/")
  for (let depth = parts.length; depth >= 1; depth--) {
    const dir = path.join(LOCALE_DIR, ...parts.slice(0, depth))
    for (const file of ["page.tsx", "layout.tsx"]) {
      const full = path.join(dir, file)
      if (!fs.existsSync(full)) continue
      const match = fs.readFileSync(full, "utf8").match(/assertSectionVisible\("([a-zA-Z]+)"/)
      if (match) return match[1]
    }
  }
  return undefined
}

test("every page is in the sitemap or left out on purpose", () => {
  const listed = new Set(PUBLIC_PAGES.map((page) => page.path))
  const missing = pagePaths().filter((page) => !listed.has(page) && !isExcluded(page))
  assert.deepEqual(missing, [], "Add these pages to PUBLIC_PAGES or NOT_IN_SITEMAP (lib/seo/public-pages.ts)")
})

test("the sitemap lists no page that does not exist", () => {
  const existing = new Set(pagePaths())
  assert.deepEqual(PUBLIC_PAGES.map((page) => page.path).filter((page) => !existing.has(page)), [])
})

test("each page uses the same panel switch as its code", () => {
  for (const page of PUBLIC_PAGES) {
    assert.equal(page.section, sectionInCode(page.path), `${page.path}: switch in PUBLIC_PAGES vs assertSectionVisible`)
  }
})

test("a page hidden from the panel leaves the sitemap", () => {
  const paths = visiblePublicPages({ ...allVisible, tarifas: true, muro: true }, false).map((page) => page.path)
  assert.ok(!paths.includes("/tarifas"))
  assert.ok(!paths.some((page) => page.startsWith("/muro")))
  assert.ok(paths.includes("/camping"))
})

test("drafts stay out with the default switches", () => {
  const paths = visiblePublicPages(DEFAULT_HIDDEN_SECTIONS, false).map((page) => page.path)
  for (const draft of ["/historia", "/talleres", "/evento"]) assert.ok(!paths.includes(draft), draft)
})

test("in maintenance only the legal pages are listed", () => {
  const paths = visiblePublicPages(allVisible, true).map((page) => page.path)
  assert.deepEqual(paths.sort(), [
    "/politica-de-cookies",
    "/politica-de-privacidad",
    "/politica-de-reembolsos",
    "/terminos-y-condiciones",
  ])
})

test("each page appears in both languages, linked to each other", () => {
  const entries = buildSitemap(SITE, allVisible, false)
  const home = entries.filter((entry) => entry.alternates?.languages?.es === `${SITE}/es`)
  assert.deepEqual(home.map((entry) => entry.url).sort(), [`${SITE}/en`, `${SITE}/es`])
  assert.equal(home[0].alternates?.languages?.["x-default"], `${SITE}/es`)
  assert.ok(entries.some((entry) => entry.url === `${SITE}/en/tarifas`))
})

test("robots blocks panels and the API and points to the sitemap", () => {
  const robots = buildRobots(SITE)
  const rules = Array.isArray(robots.rules) ? robots.rules[0] : robots.rules
  for (const blocked of ["/api/", "/es/admin", "/en/admin", "/es/staff", "/es/cuenta"]) {
    assert.ok([rules.disallow].flat().includes(blocked), blocked)
  }
  assert.equal(robots.sitemap, `${SITE}/sitemap.xml`)
})
