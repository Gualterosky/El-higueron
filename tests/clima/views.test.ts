import "../helpers/env"
import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { ADMIN_NAV_GROUPS } from "@/components/panel/admin-navigation"
import { askModel, AiError, usageCost, type AiClient } from "@/lib/clima/ai/ask"
import { buildSystemPrompt } from "@/lib/clima/ai/prompts"
import { askBooking, askQuestions, bookingSchema } from "@/lib/clima/ai/tasks"
import { nightSky, skyEvents } from "@/lib/clima/astro"
import { checkBooking, type BookingLimits } from "@/lib/clima/booking"
import { createFormat } from "@/lib/clima/format"
import { findOccasions, gaqueDays } from "@/lib/clima/gaque-view"
import { rateDay } from "@/lib/clima/ratings"
import { SKY_EVENT_TEXTS } from "./sky-events"
import { buildWeatherView, checkNights, forecastDays, teamNights } from "@/lib/clima/view"
import { DEFAULT_OPENING_HOURS, DEFAULT_SITE_PRICES } from "@/lib/site-settings/types"
import en from "@/messages/en.json"
import es from "@/messages/es.json"
import { makeForecast, translator } from "./helpers"

const NOW = new Date("2026-12-16T10:30:00Z")
const TODAY = "2026-12-16"
const LOCALES = ["es", "en"] as const

/** Every kind of weather, so every text of the pages gets used. */
const VARIED = makeForecast(TODAY, [
  { day: { rain: 8, clouds: 100 }, night: { rain: 5, clouds: 100 } },
  { day: { rain: 2, clouds: 90 }, night: { rain: 1, clouds: 60 } },
  { day: { rain: 0.6, clouds: 50 }, night: { rain: 0, clouds: 20, min: 6 } },
  { day: { rain: 0, clouds: 10 }, night: { rain: 0, clouds: 10, min: 10 } },
  { day: { rain: 0, clouds: 40 }, night: { rain: 0, clouds: 40, min: 8 } },
  { day: { rain: 0, clouds: 40 }, night: { rain: 0, clouds: 45 } },
  { day: { rain: 0, clouds: 40 }, night: { rain: 0, clouds: 90 } },
  { day: { rain: 0, clouds: 40 }, night: { rain: 0.6, clouds: 40 } },
  { day: { rain: 0, clouds: 40 }, night: { rain: 0, clouds: 5 } },
])

describe("rules and sky", () => {
  const sky = nightSky("2026-12-19")
  const rate = (rain: number, night: { min: number; rain: number; clouds: number | null }) =>
    Object.fromEntries(rateDay({ date: "2026-12-19", day: { max: 16, rain, wind: 10, clouds: 50 }, night }, sky).map(({ activity, rating }) => [activity, rating]))

  it("rates with the rain, the cold and the clouds", () => {
    assert.equal(rate(0.4, { min: 10, rain: 0, clouds: 90 }).climb, "ideal")
    assert.equal(rate(0.5, { min: 10, rain: 0, clouds: 90 }).climb, "ok")
    assert.equal(rate(1, { min: 10, rain: 0, clouds: 90 }).climb, "poor")
    assert.equal(rate(0, { min: 8, rain: 0, clouds: 90 }).camp, "ok")
    assert.equal(rate(0, { min: 10, rain: 3, clouds: 90 }).camp, "poor")
    assert.equal(rate(0, { min: 10, rain: 0, clouds: 51 }).stars, "poor")
  })

  it("does not rate the stars without data of clouds", () => {
    assert.equal("stars" in rate(0, { min: 10, rain: 0, clouds: null }), false)
  })

  it("knows the full moon of December 2026 and the sunset of the park", () => {
    const { moon, sunset } = nightSky("2026-12-23")
    assert.ok(moon.percent >= 98, `${moon.percent}`)
    assert.match(sunset.toISOString(), /^2026-12-23T22:/)
    assert.ok(skyEvents(TODAY).every(({ date }) => date >= TODAY))
  })
})

describe("texts of the pages, in both languages", () => {
  for (const locale of LOCALES) {
    const t = translator(locale)
    const f = createFormat(locale)
    const days = forecastDays(VARIED, NOW)

    it(`builds both pages without missing texts (${locale})`, () => {
      const view = buildWeatherView(days, TODAY, t, locale)
      assert.equal(view.days.length, 9)
      assert.equal(view.calendar.length, 28)
      assert.equal(view.calendarOffset, 2)
      assert.ok(view.events.length > 5)
      assert.ok(view.weekend.length === 3)
      assert.ok(gaqueDays(days, t, locale).every(({ steps }) => steps.length >= 1))
      // The page that joins both moves everything with one chosen day.
      assert.deepEqual(gaqueDays(days, t, locale).map(({ date }) => date), view.days.map(({ date }) => date))
      const texts = JSON.stringify([view, gaqueDays(days, t, locale), findOccasions(days, TODAY, t, f)])
      assert.doesNotMatch(texts, /Panel\.beta|undefined|NaN|\{\w+\}|m\.\./)
    })

    it(`has text for a night that already started and for every event (${locale})`, () => {
      const late = forecastDays(VARIED, new Date("2026-12-17T01:00:00Z"))
      assert.equal(late[0].summary.day, null)
      assert.doesNotMatch(JSON.stringify([buildWeatherView(late, TODAY, t, locale), gaqueDays(late, t, locale)]), /Panel\.beta|undefined|NaN/)
      for (const key of SKY_EVENT_TEXTS) assert.ok(t(key, { day: "x", time: "x", covered: 1, rise: "x", percent: 1 }))
    })

    it(`tells the model the facts, short and in order (${locale})`, () => {
      const prompt = buildSystemPrompt({ locale, today: TODAY, days, prices: DEFAULT_SITE_PRICES, hours: DEFAULT_OPENING_HOURS, t })
      assert.ok(prompt.startsWith("Eres Mr. Gaque"))
      assert.ok(prompt.includes("2026-12-19"))
      assert.doesNotMatch(prompt, /Panel\.beta|undefined|NaN/)
      assert.ok(prompt.length < 12_000, `${prompt.length}`)
    })
  }

  it("the menu and the home of the panel have a name for every page", () => {
    const beta = ADMIN_NAV_GROUPS.find(({ key }) => key === "beta")
    assert.deepEqual(beta?.items.map(({ href }) => href), [
      "/admin/beta/clima-y-cielo",
      "/admin/beta/mr-gaque-clima",
      "/admin/beta/clima-con-mr-gaque",
      "/admin/beta/libreta",
      "/admin/beta/beta-en-la-linea",
      "/admin/beta/quien-va",
      "/admin/beta/arma-tu-plan",
      "/admin/beta/bono-de-regalo",
      "/admin/beta/pase-de-llegada",
      "/admin/beta/cupos-de-carro",
      "/admin/beta/calendario-de-cupos",
      "/admin/beta/mingas",
      "/admin/beta/plan-familiar",
      "/admin/beta/cotizador-de-grupos",
      "/admin/beta/cerca-de-aqui",
      "/admin/beta/caminatas-cortas",
      "/admin/beta/pasaporte-de-noches",
    ])
    for (const { Panel } of [es, en]) {
      assert.ok(Panel.adminNav.groups.beta && Panel.home.groups.beta)
      for (const key of ["betaWeather", "betaGaque", "betaFull", "betaLogbook", "betaTips", "betaWho", "betaPlan", "betaGift", "betaPass", "betaParking", "betaCalendar", "betaMinga", "betaFamily", "betaGroup", "betaNearby", "betaTrails", "betaPassport"] as const) {
        assert.ok(Panel.nav[key] && Panel.home.categories[key].title && Panel.home.categories[key].description)
      }
    }
  })
})

describe("team", () => {
  const t = translator("es")
  const f = createFormat("es")

  it("lists only nights with people, and never who they are", () => {
    const nights = teamNights(forecastDays(VARIED, NOW), [{ date: "2026-12-19", booked: 6 }, { date: "2026-12-20", booked: 0 }], t, f)
    assert.deepEqual(nights.map(({ date, people }) => [date, people]), [["2026-12-19", 6]])
  })

  it("compares only when there is a forecast and somebody said if it rained", () => {
    const night = (rain: number) => ({ rain, clouds: 50, min: 8 })
    const results = checkNights([
      { date: "2026-12-10", forecast: night(2), observed: ["rain"] },
      { date: "2026-12-11", forecast: night(2), observed: ["dry"] },
      { date: "2026-12-12", forecast: night(0), observed: ["dry", "stars"] },
      { date: "2026-12-13", forecast: night(0), observed: ["fog"] },
      { date: "2026-12-14", forecast: null, observed: ["rain"] },
    ], f).map(({ result }) => result)
    assert.deepEqual(results, ["hit", "miss", "hit", "pending", "pending"])
  })
})

describe("booking by chat", () => {
  const limits: BookingLimits = { today: TODAY, maxNights: 5, maxAdvanceDays: 90, maxPeople: 20, maxTents: 4, campingPrice: 40_000, tentPrice: 30_000 }
  const words = { arrivalDate: "2026-12-19", nights: 1, people: 2, tents: 1 }

  it("the site calculates the departure and the total", () => {
    const draft = checkBooking(words, limits)
    assert.equal(draft.departureDate, "2026-12-20")
    assert.equal(draft.totals?.total, 110_000)
    assert.deepEqual([draft.missing, draft.issues], [[], []])
  })

  it("says what is missing and does not invent a price", () => {
    const draft = checkBooking({ ...words, people: null }, limits)
    assert.deepEqual(draft.missing, ["people"])
    assert.equal(draft.totals, null)
  })

  it("does not believe impossible data of the model", () => {
    const issues = (change: Partial<typeof words>) => checkBooking({ ...words, ...change }, limits).issues
    assert.deepEqual(issues({ arrivalDate: TODAY }), ["pastDate"])
    assert.deepEqual(issues({ arrivalDate: "2028-01-01" }), ["tooFar"])
    assert.deepEqual(issues({ nights: 0 }), ["nights"])
    assert.deepEqual(issues({ people: 200 }), ["people"])
    assert.deepEqual(issues({ tents: 3 }), ["tents"])
    assert.deepEqual(checkBooking({ ...words, arrivalDate: "2026-02-31" }, limits).missing, ["arrivalDate"])
  })
})

describe("questions to the model", () => {
  type Request = { max_completion_tokens: number; messages: { content: string }[]; response_format: { json_schema: { strict: boolean } } }
  function fakeClient(content: string, finish = "stop") {
    const sent: Request[] = []
    const client = {
      chat: {
        completions: {
          create: async (request: Request) => {
            sent.push(request)
            return { choices: [{ finish_reason: finish, message: { content } }], usage: { prompt_tokens: 2000, completion_tokens: 100, prompt_tokens_details: { cached_tokens: 1000 } } }
          },
        },
      },
    } as unknown as AiClient
    return { client, sent }
  }
  const booking = JSON.stringify({ reply: "Listo", arrivalDate: null, nights: 1, people: 2, tents: null })

  it("has a maximum length and a fixed shape", async () => {
    const { client, sent } = fakeClient(booking)
    const { data } = await askBooking(client, "reglas", ["para 2, mi correo es ana@example.com y mi celular 3001234567"])
    assert.equal(data.people, 2)
    assert.equal(sent[0].max_completion_tokens, 300)
    assert.equal(sent[0].response_format.json_schema.strict, true)
    assert.doesNotMatch(sent[0].messages[1].content, /ana@example|3001234567/)
  })

  it("takes contacts out of the messages of the chat", async () => {
    const { client, sent } = fakeClient(JSON.stringify({ groups: [], ideas: [] }))
    await askQuestions(client, "", ["¿puedo ir? escríbeme a luis@example.com", "mi número es +57 300 123 4567"])
    assert.doesNotMatch(sent[0].messages[1].content, /luis@example|123 4567/)
  })

  it("refuses a cut answer, a broken one and one with another shape", async () => {
    const input = { name: "x", schema: bookingSchema, system: "", user: "", maxTokens: 10 }
    for (const [content, finish] of [[booking, "length"], ["not json", "stop"], ["{}", "stop"]]) {
      await assert.rejects(askModel(fakeClient(content, finish).client, input), AiError)
    }
  })

  it("calculates the cost with the discount of the repeated part", () => {
    const { usd } = usageCost({ prompt_tokens: 2000, completion_tokens: 100, total_tokens: 2100, prompt_tokens_details: { cached_tokens: 1000 } })
    assert.equal(usd.toFixed(5), "0.00016")
  })
})
