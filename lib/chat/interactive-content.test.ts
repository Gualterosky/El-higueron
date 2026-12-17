import assert from "node:assert/strict"
import { test } from "node:test"
import {
  buildChatClimbingFacts,
  buildCardsCatalogPrompt,
  getChatCardsCatalog,
  MAX_CHAT_CARDS,
  resolveChatCards,
} from "@/lib/chat/interactive-content"
import { DEFAULT_HIDDEN_SECTIONS } from "@/lib/site-settings/types"

const HIDE_MURO = { ...DEFAULT_HIDDEN_SECTIONS, muro: true }

test("the catalog covers every public destination the chatbot can link to", () => {
  const catalog = getChatCardsCatalog("es")
  const ids = catalog.map((entry) => entry.id)

  for (let n = 1; n <= 15; n++) {
    assert.ok(ids.includes(`route-mbs${String(n).padStart(2, "0")}`), `missing route-mbs${n}`)
  }
  for (let n = 1; n <= 4; n++) {
    assert.ok(ids.includes(`boulder-bldr${String(n).padStart(2, "0")}`), `missing boulder-bldr${n}`)
  }
  for (const category of ["casco", "arnes", "crashpad", "gatos", "botas", "carpa"]) {
    assert.ok(ids.includes(`equipo-${category}`), `missing equipo-${category}`)
  }
  for (const section of ["escalada", "muro", "boulder", "camping", "equipos", "reservas", "visita", "galeria", "comunidad", "guias", "contacto", "el-lugar"]) {
    assert.ok(ids.includes(`sec-${section}`), `missing sec-${section}`)
  }

  // Every card links to an internal route (locale prefix is added by the client).
  assert.ok(catalog.every((entry) => entry.href.startsWith("/")))
  // No card image is a placeholder: cards must show real published photos.
  assert.ok(catalog.every((entry) => entry.imageUrl === null || !entry.imageUrl.includes("placeholder")))
})

test("a muro route card links to its own page and shows the wall, not a placeholder", () => {
  const [card] = resolveChatCards(["route-mbs09"], "es")
  assert.equal(card.title, "Bendito Sea")
  // The -H address: the one without it is for the QR codes and asks theCrag or El Higuerón.
  assert.equal(card.href, "/muro/MBS09-H")
  assert.ok(card.imageUrl?.includes("Muro%20bendito%20sea"))
  assert.equal(card.ctaLabel, "Ver la ruta")
})

test("boulder and equipment cards resolve localized titles, ctas and real images", () => {
  const [boulder] = resolveChatCards(["boulder-bldr01"], "en")
  assert.equal(boulder.title, "Primer Paso")
  assert.equal(boulder.href, "/boulder/BLDR01")
  assert.ok(boulder.imageUrl?.includes("Boulders"))
  assert.equal(boulder.ctaLabel, "View the block")

  const [casco] = resolveChatCards(["equipo-casco"], "en")
  assert.equal(casco.title, "Helmet")
  assert.equal(casco.href, "/equipos")
  assert.ok(casco.imageUrl?.includes("Equipos"))
})

test("equipment cards use the categories of the panel", () => {
  const categories = [
    { id: "casco", name: "Cascos", nameEn: "", hasSizes: false },
    { id: "a1b2", name: "Colchonetas", nameEn: "Mats", hasSizes: false },
    { id: "otros", name: "Otros", nameEn: "Other", hasSizes: false },
  ]
  assert.equal(resolveChatCards(["equipo-casco"], "en", undefined, categories)[0].title, "Cascos")
  assert.equal(resolveChatCards(["equipo-a1b2"], "en", undefined, categories)[0].title, "Mats")
  assert.deepEqual(resolveChatCards(["equipo-otros"], "es", undefined, categories), [])
  assert.match(buildCardsCatalogPrompt("es", undefined, categories), /equipo-a1b2: Colchonetas/)
})

test("selection is tolerant: unknown ids are dropped, ids dedupe by href, cap applies", () => {
  const cards = resolveChatCards(
    ["route-MBS09", "route-mbs09", "not-an-id", "equipo-casco", "sec-equipos", "sec-camping"],
    "es",
  )
  // route-mbs09 once, then only one of the two /equipos cards, capped at MAX_CHAT_CARDS
  assert.equal(cards.length, MAX_CHAT_CARDS)
  assert.deepEqual(cards.map((c) => c.id), ["route-mbs09", "equipo-casco"])
})

test("hidden sections are filtered from cards and from the model-facing catalog", () => {
  assert.deepEqual(resolveChatCards(["route-mbs09", "sec-muro"], "es", HIDE_MURO), [])

  const visible = resolveChatCards(["route-mbs09", "sec-boulder"], "es", HIDE_MURO)
  assert.deepEqual(visible.map((c) => c.id), ["sec-boulder"])

  const prompt = buildCardsCatalogPrompt("es", HIDE_MURO)
  assert.doesNotMatch(prompt, /route-mbs|sec-muro/)
  assert.match(prompt, /sec-boulder/)

  // Contacto has no switch, so it always survives; El Lugar goes when its page is off.
  assert.equal(resolveChatCards(["sec-contacto"], "es", HIDE_MURO).length, 1)
  assert.equal(resolveChatCards(["sec-el-lugar"], "es", HIDE_MURO).length, 1)
  assert.deepEqual(resolveChatCards(["sec-el-lugar"], "es", { ...DEFAULT_HIDDEN_SECTIONS, elLugar: true }), [])
})

test("the answer prompt uses current route facts instead of outdated knowledge-file facts", () => {
  const es = buildChatClimbingFacts("es")
  const en = buildChatClimbingFacts("en")
  assert.match(es, /MBS01 Jugo de Sangre: 5\.10c, 12m, 9 chapas/)
  assert.match(en, /MBS01 Jugo de Sangre: 5\.10c, 12m, 9 bolts/)
  assert.match(es, /BLDR01 Primer Paso: Mi Primer Pegue \(V0\), Gateo \(V0\)/)
  assert.match(en, /BLDR04 El dado: .*Sálgale \(V8\)/)
  assert.match(es, /theCrag.*Muro: https:\/\/www\.thecrag\.com\/es\/escalar\/colombia\/area\/9753139032/)
  assert.match(es, /Boulder: https:\/\/www\.thecrag\.com\/es\/escalar\/colombia\/area\/13431990894/)
  assert.match(en, /theCrag.*Wall: https:\/\/www\.thecrag\.com\/en\/climbing\/colombia\/area\/9753139032/)
  assert.match(en, /Boulder: https:\/\/www\.thecrag\.com\/en\/climbing\/colombia\/area\/13431990894/)
})
