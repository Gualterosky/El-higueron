/**
 * Static check of next-intl usage (`pnpm check:i18n`). Neither tsc, ESLint nor
 * `next build` detects these problems: they only show up at runtime.
 *
 *  1. es.json and en.json must have the same keys.
 *  2. Every literal key passed to t()/t.rich()/t.raw() must exist.
 *  3. Client components must not use a namespace that i18n/client-messages.ts
 *     leaves out of the browser.
 */
import fs from "node:fs"
import path from "node:path"
import ts from "typescript"
import { PANEL_ONLY_NAMESPACES, SERVER_ONLY_NAMESPACES } from "../i18n/client-messages"

const ROOT = process.cwd()
const SOURCE_DIRS = ["app", "components", "hooks", "lib"]
/** Client files allowed to use the panel namespaces. */
const PANEL_FILES =
  /^(app\/\[locale\]\/(admin|staff|cuenta)\/|components\/(admin|staff|cuenta|panel|reservas)\/)/

type Json = { [key: string]: Json | string | string[] }
type Binding = { name: string; namespace: string; scope: ts.Node }

const read = (file: string) => fs.readFileSync(path.join(ROOT, file), "utf8")
const messages = {
  es: JSON.parse(read("messages/es.json")) as Json,
  en: JSON.parse(read("messages/en.json")) as Json,
}
const problems: string[] = []

function listFiles(dir: string): string[] {
  return fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((entry) => {
    const file = `${dir}/${entry.name}`
    if (entry.isDirectory()) return listFiles(file)
    return /\.tsx?$/.test(entry.name) && !entry.name.includes(".test.") ? [file] : []
  })
}

function flatten(node: Json, prefix = ""): string[] {
  return Object.entries(node).flatMap(([key, value]) =>
    typeof value === "object" && !Array.isArray(value)
      ? flatten(value, `${prefix}${key}.`)
      : [prefix + key],
  )
}

function exists(locale: "es" | "en", key: string): boolean {
  let node: unknown = messages[locale]
  for (const part of key.split(".")) {
    if (typeof node !== "object" || node === null) return false
    node = (node as Record<string, unknown>)[part]
  }
  return node !== undefined
}

const files = SOURCE_DIRS.flatMap(listFiles)
const sources = new Map(files.map((file) => [file, read(file)]))

// 1. Same keys in both languages
const esKeys = new Set(flatten(messages.es))
const enKeys = new Set(flatten(messages.en))
for (const key of esKeys) if (!enKeys.has(key)) problems.push(`falta en en.json: ${key}`)
for (const key of enKeys) if (!esKeys.has(key)) problems.push(`falta en es.json: ${key}`)

// Client graph: "use client" files plus everything they import
function resolveImport(from: string, specifier: string): string | null {
  const base = specifier.startsWith("@/")
    ? specifier.slice(2)
    : specifier.startsWith(".")
      ? path.posix.join(path.posix.dirname(from), specifier)
      : null
  if (base === null) return null
  const candidate = ["", ".ts", ".tsx", "/index.ts", "/index.tsx"].find((end) => sources.has(base + end))
  return candidate === undefined ? null : base + candidate
}

const startsWith = (file: string, directive: string) =>
  new RegExp(`^\\s*["']${directive}["']`).test(sources.get(file) ?? "")
const clientFiles = new Set<string>()
const queue = files.filter((file) => startsWith(file, "use client"))
while (queue.length) {
  const file = queue.pop()!
  // Server Actions are reached by reference, their code stays on the server.
  if (clientFiles.has(file) || startsWith(file, "use server")) continue
  clientFiles.add(file)
  const source = sources.get(file)!
  for (const match of source.matchAll(/(import type\s[^"']*)?(?:from\s+|import\s*\(\s*)["']([^"']+)["']/g)) {
    if (match[1]) continue
    const target = resolveImport(file, match[2])
    if (target) queue.push(target)
  }
}

function unwrap(node: ts.Expression): ts.Expression {
  while (ts.isAwaitExpression(node) || ts.isAsExpression(node) || ts.isParenthesizedExpression(node)) {
    node = node.expression
  }
  return node
}

/** Namespace of a useTranslations/getTranslations call; null when it isn't one or is dynamic. */
function namespaceOf(expression: ts.Expression): string | null {
  const call = unwrap(expression)
  if (!ts.isCallExpression(call) || !ts.isIdentifier(call.expression)) return null
  if (!["useTranslations", "getTranslations"].includes(call.expression.text)) return null
  const arg = call.arguments[0]
  if (!arg) return ""
  if (ts.isStringLiteral(arg)) return arg.text
  if (!ts.isObjectLiteralExpression(arg)) return null
  for (const property of arg.properties) {
    if (ts.isPropertyAssignment(property) && property.name.getText() === "namespace") {
      return ts.isStringLiteral(property.initializer) ? property.initializer.text : null
    }
  }
  return ""
}

function scopeOf(node: ts.Node): ts.Node {
  let current = node.parent
  while (!ts.isFunctionLike(current) && !ts.isSourceFile(current)) current = current.parent
  return current
}

function literalKeys(node: ts.Expression): string[] {
  const value = unwrap(node)
  if (ts.isStringLiteralLike(value)) return [value.text]
  if (ts.isConditionalExpression(value)) {
    return [...literalKeys(value.whenTrue), ...literalKeys(value.whenFalse)]
  }
  return []
}

for (const [file, source] of sources) {
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const bindings: Binding[] = []

  const register = (name: ts.BindingName, value: ts.Expression, scope: ts.Node) => {
    const namespace = namespaceOf(value)
    if (namespace === null || !ts.isIdentifier(name)) return
    bindings.push({ name: name.text, namespace, scope })

    // 3. Namespace not available in the browser
    if (!clientFiles.has(file)) return
    const top = namespace.split(".")[0]
    const serverOnly = (SERVER_ONLY_NAMESPACES as readonly string[]).includes(top)
    const panelOnly = (PANEL_ONLY_NAMESPACES as readonly string[]).includes(top)
    if (top === "" || serverOnly || (panelOnly && !PANEL_FILES.test(file))) {
      problems.push(`${file}: componente cliente usa "${top || "(sin namespace)"}", excluido en i18n/client-messages.ts`)
    }
  }

  const collect = (node: ts.Node) => {
    if (ts.isVariableDeclaration(node) && node.initializer) {
      const value = unwrap(node.initializer)
      if (ts.isArrayBindingPattern(node.name) && ts.isCallExpression(value)) {
        const list = value.arguments[0]
        if (list && ts.isArrayLiteralExpression(list)) {
          node.name.elements.forEach((element, index) => {
            const item = list.elements[index]
            if (ts.isBindingElement(element) && item) register(element.name, item, scopeOf(node))
          })
        }
      } else {
        register(node.name, value, scopeOf(node))
      }
    }
    ts.forEachChild(node, collect)
  }
  collect(tree)

  const findBinding = (name: string, node: ts.Node): Binding | undefined => {
    for (let current: ts.Node | undefined = node; current; current = current.parent) {
      const found = bindings.find((item) => item.name === name && item.scope === current)
      if (found) return found
    }
  }

  // 2. Literal keys must exist
  const check = (node: ts.Node) => {
    if (ts.isCallExpression(node) && node.arguments[0]) {
      const callee = node.expression
      const name = ts.isIdentifier(callee)
        ? callee.text
        : ts.isPropertyAccessExpression(callee) &&
            ts.isIdentifier(callee.expression) &&
            ["rich", "raw", "markup"].includes(callee.name.text)
          ? callee.expression.text
          : null
      const binding = name ? findBinding(name, node) : undefined
      if (binding) {
        for (const key of literalKeys(node.arguments[0])) {
          const full = binding.namespace ? `${binding.namespace}.${key}` : key
          for (const locale of ["es", "en"] as const) {
            if (!exists(locale, full)) {
              const line = tree.getLineAndCharacterOfPosition(node.getStart()).line + 1
              problems.push(`${file}:${line}: falta "${full}" en ${locale}.json`)
            }
          }
        }
      }
    }
    ts.forEachChild(node, check)
  }
  check(tree)
}

if (problems.length) {
  console.error(problems.join("\n"))
  console.error(`\n${problems.length} problema(s) de traducciones.`)
  process.exit(1)
}
console.log(`Traducciones correctas: ${files.length} archivos, ${esKeys.size} textos por idioma.`)
