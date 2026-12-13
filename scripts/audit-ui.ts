import { createRequire } from "node:module"
import { chromium, type Page } from "playwright-core"

/**
 * Accessibility (axe, WCAG 2.2 AA) and responsive check of every public page.
 *   pnpm build, then pnpm start, and in another terminal: pnpm audit:ui
 * Options: --base http://localhost:3000   --only /es/reservas
 * Uses the Chrome of this computer. It only visits pages: it sends no forms.
 */

const PATHS = [
  "", "/escalada", "/muro", "/muro/MBS01-H", "/boulder", "/boulder/BLDR01", "/camping", "/comunidad",
  "/equipos", "/visita", "/galeria", "/contacto", "/el-lugar", "/reservas", "/form", "/login", "/registro",
  "/politica-de-privacidad", "/politica-de-cookies", "/politica-de-reembolsos", "/terminos-y-condiciones",
  "/no-existe",
]
const WIDTHS = [320, 375, 768, 1024, 1440]

const option = (name: string) => {
  const index = process.argv.indexOf(`--${name}`)
  return index > 0 ? process.argv[index + 1] : undefined
}
const BASE = option("base") ?? "http://localhost:3000"
const PAGES = option("only")
  ? [option("only")!]
  : ["es", "en"].flatMap((locale) => PATHS.map((path) => `/${locale}${path}`))

const axeFile = createRequire(import.meta.url ?? __filename).resolve("axe-core/axe.min.js")

/** Elements that stick out of the screen and make the page scroll sideways. */
function findOverflow(page: Page) {
  return page.evaluate(() => {
    const width = document.documentElement.clientWidth
    const extra = document.documentElement.scrollWidth - width
    if (extra <= 1) return { extra: 0, elements: [] as string[] }
    const elements = [...document.body.querySelectorAll("*")]
      .filter((el) => el.getBoundingClientRect().right > width + 1)
      .slice(-3)
      .map((el) => `${el.tagName.toLowerCase()}.${String(el.getAttribute("class") ?? "").slice(0, 60)}`)
    return { extra, elements }
  })
}

type AxeResult = { violations: { id: string; impact: string; help: string; nodes: { html: string; target: string[]; failureSummary?: string }[] }[] }

async function main() {
  const browser = await chromium.launch({ channel: "chrome" })
  let problems = 0
  const seen = new Map<string, { help: string; impact: string; pages: Set<string>; samples: Set<string> }>()
  const context = await browser.newContext({ reducedMotion: "reduce" })
  // Nothing is sent outside this computer while checking.
  await context.route(/vercel-insights|\/_vercel\//, (route) => route.abort())
  const page = await context.newPage()
  const errors: string[] = []
  page.on("pageerror", (error) => errors.push(`${page.url()} ${error.message}`))

  for (const path of PAGES) {
    await page.setViewportSize({ width: 1440, height: 900 })
    const response = await page.goto(BASE + path, { waitUntil: "load" })
    const expected = path.endsWith("/no-existe") ? 404 : 200
    if (response?.status() !== expected) {
      problems += 1
      console.log(`STATUS ${path}: ${response?.status()}`)
      continue
    }
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 800 })
      await page.waitForTimeout(150)
      const { extra, elements } = await findOverflow(page)
      if (extra > 0) {
        problems += 1
        console.log(`OVERFLOW ${path} at ${width}px: ${extra}px  ${elements.join(" | ")}`)
      }
      if (width !== 375 && width !== 1440) continue
      await page.addScriptTag({ path: axeFile })
      const result = (await page.evaluate(() =>
        (window as unknown as { axe: { run: (o: unknown) => Promise<unknown> } }).axe.run({
          runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"],
        }),
      )) as AxeResult
      for (const violation of result.violations) {
        const entry = seen.get(violation.id) ?? { help: violation.help, impact: violation.impact, pages: new Set(), samples: new Set() }
        entry.pages.add(`${path}@${width}`)
        for (const node of violation.nodes.slice(0, 4)) {
          if (entry.samples.size < 14) entry.samples.add(`${node.html.slice(0, 170)}\n        ${(node.failureSummary ?? "").split("\n")[1]?.trim().slice(0, 150) ?? ""}`)
        }
        seen.set(violation.id, entry)
      }
    }
  }
  await browser.close()

  for (const [id, entry] of [...seen].sort((a, b) => b[1].pages.size - a[1].pages.size)) {
    problems += 1
    console.log(`\nA11Y ${id} [${entry.impact}] ${entry.help} — ${entry.pages.size} views, e.g. ${[...entry.pages].slice(0, 4).join(", ")}`)
    for (const sample of entry.samples) console.log(`    · ${sample}`)
  }
  for (const error of new Set(errors)) {
    problems += 1
    console.log(`JS ${error}`)
  }
  console.log(`\n${PAGES.length} pages, ${WIDTHS.length} widths, ${problems} problems.`)
  process.exit(problems ? 1 : 0)
}

void main()
