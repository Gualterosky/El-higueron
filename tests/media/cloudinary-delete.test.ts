import "../helpers/env"
import assert from "node:assert/strict"
import { after, before, beforeEach, test } from "node:test"
import type { db as appDb } from "@/lib/db"
import { mediaDeletion } from "@/lib/db/schema"
import { deletePendingMedia, getCloudinaryConfig, parseCloudinaryUrl, signDestroy } from "@/lib/media/cloudinary-delete"
import { createTestDb, type TestDb } from "../helpers/test-db"

/** Nothing is sent to Cloudinary. */

let db: TestDb
let close: () => Promise<void>
const deps = () => ({ db: db as unknown as typeof appDb })
const config = { cloudName: "demo", apiKey: "k", apiSecret: "s" }
const URL_A = "https://res.cloudinary.com/demo/image/upload/v1/a.jpg"

before(async () => {
  ;({ db, close } = await createTestDb())
})
after(() => close())
beforeEach(async () => {
  await db.delete(mediaDeletion)
  await db.insert(mediaDeletion).values({ url: URL_A })
})

test("only files of this account are recognized", () => {
  assert.deepEqual(parseCloudinaryUrl(URL_A, "demo"), { type: "image", publicId: "a" })
  assert.deepEqual(parseCloudinaryUrl("https://res.cloudinary.com/demo/video/upload/q_auto/v1712/muro/mi%20video.mp4", "demo"), {
    type: "video", publicId: "muro/mi video",
  })
  for (const bad of [
    "https://res.cloudinary.com/otra/image/upload/v1/a.jpg",
    "https://sitio-falso.example/demo/image/upload/v1/a.jpg",
    "http://res.cloudinary.com/demo/image/upload/v1/a.jpg",
    "no es una direccion",
  ]) {
    assert.equal(parseCloudinaryUrl(bad, "demo"), null)
  }
})

test("the signature is the one Cloudinary expects", () => {
  assert.match(signDestroy("a", 1, "s"), /^[0-9a-f]{40}$/)
  assert.notEqual(signDestroy("a", 1, "s"), signDestroy("a", 1, "otro"))
})

test("without keys the files wait", async () => {
  assert.equal(getCloudinaryConfig({} as NodeJS.ProcessEnv), null)
  assert.equal(await deletePendingMedia(deps(), { config: null }), 0)
  assert.equal((await db.select().from(mediaDeletion)).length, 1)
})

test("a removed file leaves the list", async () => {
  assert.equal(await deletePendingMedia(deps(), { config, remove: async () => true }), 1)
  assert.equal((await db.select().from(mediaDeletion)).length, 0)
})

test("a failure is tried again, but not forever", async () => {
  let calls = 0
  const remove = async () => {
    calls += 1
    throw new Error("sin red")
  }
  for (let i = 0; i < 30; i += 1) await deletePendingMedia(deps(), { config, remove })
  assert.equal(calls, 24)
  assert.equal((await db.select().from(mediaDeletion)).length, 1)
})
