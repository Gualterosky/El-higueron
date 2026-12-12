import assert from "node:assert/strict"
import { test } from "node:test"
import { normalizeAnnouncementLink } from "@/lib/announcement/url"

test("a path of this site, the full link of this site and the link of another site are kept", () => {
  assert.equal(normalizeAnnouncementLink("/camping"), "/camping")
  assert.equal(normalizeAnnouncementLink("  /es/eventos?x=1#a "), "/es/eventos?x=1#a")
  assert.equal(normalizeAnnouncementLink("https://elhigueron.xyz/es/camping"), "https://elhigueron.xyz/es/camping")
  assert.equal(normalizeAnnouncementLink("https://www.ventanadelaluna.com/"), "https://www.ventanadelaluna.com/")
  assert.equal(normalizeAnnouncementLink("http://ejemplo.com/a?b=c"), "http://ejemplo.com/a?b=c")
})

test("a link without https gets it, as long as it looks like a site", () => {
  assert.equal(normalizeAnnouncementLink("www.ventanadelaluna.com/rutas"), "https://www.ventanadelaluna.com/rutas")
  assert.equal(normalizeAnnouncementLink("sitio.com:8080/x"), "https://sitio.com:8080/x")
  assert.equal(normalizeAnnouncementLink("camping"), null)
})

test("empty stays empty and anything that leaves the site by a trick is refused", () => {
  assert.equal(normalizeAnnouncementLink(""), "")
  assert.equal(normalizeAnnouncementLink("   "), "")
  assert.equal(normalizeAnnouncementLink(undefined), "")
  for (const bad of [
    "//otro-sitio.com/x", "/\\otro-sitio.com", "javascript:alert(1)", "JaVaScRiPt:alert(1)", "data:text/html,hola",
    "ftp://x.com/a", "file:///etc/passwd", "https://usuario:clave@x.com/", "https://x.com/\nSet-Cookie", "https://",
  ]) {
    assert.equal(normalizeAnnouncementLink(bad), null, bad)
  }
  assert.equal(normalizeAnnouncementLink(42), null)
  assert.equal(normalizeAnnouncementLink(`/${"a".repeat(600)}`), null)
})

test("mailto and tel work in the button only; a space inside is allowed", () => {
  assert.equal(normalizeAnnouncementLink("mailto:hola@elhigueron.xyz"), "mailto:hola@elhigueron.xyz")
  assert.equal(normalizeAnnouncementLink("tel:+573172973537"), "tel:+573172973537")
  assert.equal(normalizeAnnouncementLink("mailto:"), null)
  assert.equal(normalizeAnnouncementLink("mailto:a@b.co", "image"), null)
  assert.equal(normalizeAnnouncementLink("/media/Novedades/foto uno.jpg", "image"), "/media/Novedades/foto uno.jpg")
})
