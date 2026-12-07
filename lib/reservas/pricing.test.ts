import assert from "node:assert/strict"
import { test } from "node:test"
import { buildReservationEmails } from "@/lib/email/templates"
import { calcReservationTotals, listCampingNights } from "@/lib/reservas/pricing"

test("the same stay uses the supplied camping rate, not a hardcoded default", () => {
  const stay = { people: 2, nights: 3, tents: 1, tentPricePerNight: 12000 }
  const oldRate = calcReservationTotals({ ...stay, entryPricePerPersonNight: 16000 })
  const newRate = calcReservationTotals({ ...stay, entryPricePerPersonNight: 20000 })

  assert.equal(oldRate.total, 132000)
  assert.equal(newRate.entryTotal, 120000)
  assert.equal(newRate.tentTotal, 36000)
  assert.equal(newRate.total, 156000)
})

test("emails quote the rate captured at booking, even when tents have no price", () => {
  const totals = calcReservationTotals({
    people: 2,
    nights: 2,
    tents: 1,
    entryPricePerPersonNight: 19500,
    tentPricePerNight: null,
  })
  const emails = buildReservationEmails({
    locale: "es",
    siteUrl: "https://elhigueron.xyz",
    name: "Visitante",
    email: "visitante@example.com",
    phone: null,
    arrivalDate: "2026-12-01",
    departureDate: "2026-12-03",
    people: 2,
    nights: 2,
    tents: 1,
    entryPricePerPersonNight: 19500,
    tentPricePerNight: null,
    notes: null,
    totals,
  })

  assert.equal(totals.total, 78000)
  assert.equal(totals.tentPriceKnown, false)
  assert.match(emails.admin.html, /19\.500/)
  assert.match(emails.customer!.html, /19\.500/)
  assert.match(emails.customer!.html, /Por confirmar/)
  assert.doesNotMatch(emails.customer!.html, /16\.000/)
})

test("combos add quantity × nights × their price, and the emails list them", () => {
  const combos = [{
    comboId: "c1", name: "Combo descanso", quantity: 2, pricePerNight: 49000, listPricePerNight: 52000,
    tentsPerUnit: 1,
    parts: [{ category: "carpa", name: "Simond MT500", quantity: 1 }, { category: "otros", name: "Colchón inflable", quantity: 1 }],
  }]
  const totals = calcReservationTotals({
    people: 4, nights: 2, tents: 0, entryPricePerPersonNight: 16000, tentPricePerNight: null, combos,
  })
  assert.equal(totals.comboTotal, 196000)
  assert.equal(totals.total, 128000 + 196000)
  assert.equal(totals.tentPriceKnown, true)

  const html = buildReservationEmails({
    locale: "es", siteUrl: "https://elhigueron.xyz", name: "Ana", email: "ana@example.com", phone: null,
    arrivalDate: "2026-12-10", departureDate: "2026-12-12", people: 4, nights: 2, tents: 0,
    entryPricePerPersonNight: 16000, tentPricePerNight: null, combos, notes: null, totals,
  }).customer!.html
  assert.match(html, /Combo descanso/)
  assert.match(html, /Colchón inflable/)
  assert.doesNotMatch(html, /Otros Colchón/)
  assert.match(html, /196\.000/)
})

test("every night is counted, including leap day but excluding departure", () => {
  assert.deepEqual(listCampingNights("2028-02-28", 3), [
    "2028-02-28", "2028-02-29", "2028-03-01",
  ])
  assert.deepEqual(listCampingNights("2027-02-29", 2), [])
  assert.deepEqual(listCampingNights("2028-02-28", 31), [])
})

test("pre-reservation email explains the forest rules and links to policies", () => {
  const totals = calcReservationTotals({
    people: 3, nights: 2, tents: 0, entryPricePerPersonNight: 16000, tentPricePerNight: null,
  })
  const data = {
    siteUrl: "https://elhigueron.xyz", name: "Test", email: "test@example.com", phone: null,
    people: 3, nights: 2, tents: 0, arrivalDate: "2028-05-04", departureDate: "2028-05-06",
    entryPricePerPersonNight: 16000, tentPricePerNight: null, notes: null, totals,
  }
  for (const locale of ["es", "en"] as const) {
    const email = buildReservationEmails({ ...data, locale }).customer?.html ?? ""
    assert.match(email, /terminos-y-condiciones/)
    assert.match(email, /politica-de-reembolsos/)
    assert.match(email, locale === "es" ? /fogatas/ : /campfires/i)
    assert.match(email, locale === "es" ? /confirmación/ : /confirm/i)
  }
})
