import assert from "node:assert/strict"
import { afterEach, test } from "node:test"
import { GET } from "@/app/api/guia-rutas/route"
import { GUIDE_IMAGE_URL } from "./guide-image"

const realFetch = globalThis.fetch
afterEach(() => {
  globalThis.fetch = realFetch
})

test("the guide is sent as a file to save, not as an image to open", async () => {
  globalThis.fetch = async (url) => {
    assert.equal(url, GUIDE_IMAGE_URL)
    return new Response("png")
  }
  const response = await GET()
  assert.equal(response.status, 200)
  assert.match(response.headers.get("content-disposition") ?? "", /^attachment; filename="Rutas-Bendito-Sea\.png"$/)
  assert.equal(await response.text(), "png")
})

test("if the storage fails, the visitor still gets the image on screen", async (t) => {
  t.mock.method(console, "error", () => {})
  globalThis.fetch = async () => new Response(null, { status: 500 })
  const response = await GET()
  assert.equal(response.status, 302)
  assert.equal(response.headers.get("location"), GUIDE_IMAGE_URL)
})
