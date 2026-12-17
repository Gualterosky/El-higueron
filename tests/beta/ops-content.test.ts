import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { AGE_KEYS, calcGroupQuote, familyBringList, passportLevel, passportStamps } from "@/lib/beta/content"
import { addDaysIso, dateRange, movementsOn, nightLevel, nightsBetween, parkingFree } from "@/lib/beta/logistics"
import { hoursBoard, isClockTime, spotsLeft } from "@/lib/beta/minga"
import { estimateMinutes, parseGpx, profilePoints, routePath, simplify, trackStats, validPoints, type TrackPoint } from "@/lib/beta/trail"

/** Second round of Beta ideas (system_architecture.md, section 45.10): the pure rules. */

describe("cupos de carro y calendario", () => {
  it("counts only cars against the places of the parking lot", () => {
    const vehicles = [{ kind: "car" }, { kind: "car" }, { kind: "motorcycle" }]
    assert.equal(parkingFree(5, vehicles), 3)
    assert.equal(parkingFree(1, vehicles), -1)
    assert.equal(parkingFree(null, vehicles), null)
  })

  it("walks dates without time zones", () => {
    assert.equal(addDaysIso("2026-12-30", 3), "2027-01-02")
    assert.deepEqual(dateRange("2026-02-27", 3), ["2026-02-27", "2026-02-28", "2026-03-01"])
    assert.equal(nightsBetween("2026-12-17", "2026-12-20"), 3)
    assert.equal(nightsBetween("2026-12-20", "2026-12-17"), 0)
  })

  it("tells how full a night is", () => {
    assert.equal(nightLevel(null, 20), "unknown")
    assert.equal(nightLevel(5, null), "unknown")
    assert.equal(nightLevel(10, 20), "free")
    assert.equal(nightLevel(4, 20), "few")
    assert.equal(nightLevel(3, 20), "almost")
    assert.equal(nightLevel(0, 20), "full")
    assert.equal(nightLevel(-2, 20), "full")
  })

  it("does not count the departure day as a night", () => {
    const row = (id: string, arrivalDate: string, departureDate: string) => ({ id, name: id, contact: "", people: 2, tents: 1, status: "confirmed", arrivalDate, departureDate })
    const rows = [row("a", "2026-12-18", "2026-12-20"), row("b", "2026-12-20", "2026-12-21")]
    const day = movementsOn(rows, "2026-12-20")
    assert.deepEqual(day.arriving.map((r) => r.id), ["b"])
    assert.deepEqual(day.leaving.map((r) => r.id), ["a"])
    assert.deepEqual(day.sleeping.map((r) => r.id), ["b"])
  })
})

describe("mingas", () => {
  it("validates the clock time and never reports negative places", () => {
    assert.ok(isClockTime("08:30") && isClockTime("23:59"))
    assert.ok(!isClockTime("24:00") && !isClockTime("8:30") && !isClockTime("08:60"))
    assert.equal(spotsLeft(5, 7), 0)
    assert.equal(spotsLeft(5, 2), 3)
  })

  it("adds up only the hours of who really came", () => {
    const board = hoursBoard([
      { userId: "u1", name: "Ana", hours: 3, attended: true },
      { userId: "u1", name: "Ana", hours: 2, attended: true },
      { userId: "u2", name: "Beto", hours: 8, attended: false },
      { userId: "u3", name: "Caro", hours: 5, attended: true },
    ])
    assert.deepEqual(board, [
      { userId: "u1", name: "Ana", hours: 5, mingas: 2 },
      { userId: "u3", name: "Caro", hours: 5, mingas: 1 },
    ])
  })
})

describe("caminatas cortas", () => {
  const gpx = `<?xml version="1.0"?><gpx><trk><trkseg>
    <trkpt lat="4.5000" lon="-73.9000"><ele>2000</ele></trkpt>
    <trkpt lon="-73.8990" lat="4.5000"><ele>2010</ele></trkpt>
    <trkpt lat="4.5000" lon="-73.8980"><ele>2030</ele></trkpt>
    <trkpt lat="bad" lon="-73.8970"><ele>2030</ele></trkpt>
  </trkseg></trk></gpx>`

  it("reads points in any attribute order and skips broken ones", () => {
    const { points, hasElevation } = parseGpx(gpx)
    assert.equal(points.length, 3)
    assert.equal(hasElevation, true)
    assert.deepEqual(points[1], [4.5, -73.899, 2010])
  })

  it("says when the file has no elevation", () => {
    const { points, hasElevation } = parseGpx(`<gpx><rte><rtept lat="4.5" lon="-73.9"/><rtept lat="4.5" lon="-73.89"><ele>10</ele></rtept></rte></gpx>`)
    assert.equal(points.length, 2)
    assert.equal(hasElevation, false)
  })

  it("measures length and climbing, ignoring GPS noise", () => {
    const flat: TrackPoint[] = [[4.5, -73.9, 2000], [4.5, -73.899, 2002], [4.5, -73.898, 1999]]
    assert.equal(trackStats(flat).gainM, 0)
    const { points } = parseGpx(gpx)
    const stats = trackStats(points)
    assert.equal(stats.gainM, 30)
    assert.ok(stats.distanceM > 190 && stats.distanceM < 230, String(stats.distanceM))
  })

  it("estimates the time at 4 km/h plus 10 minutes per 100 m of climbing", () => {
    assert.equal(estimateMinutes(4000, 0), 60)
    assert.equal(estimateMinutes(2000, 100), 40)
    assert.equal(estimateMinutes(10, 0), 5)
  })

  it("keeps the ends when it simplifies and rejects what the server must not trust", () => {
    const long: TrackPoint[] = Array.from({ length: 1000 }, (_, i) => [4.5 + i * 1e-5, -73.9, 2000 + i])
    const short = simplify(long, 150)
    assert.equal(short.length, 150)
    assert.deepEqual(short[0], long[0])
    assert.deepEqual(short[149], long[999])
    assert.ok(validPoints(short))
    assert.ok(!validPoints(long), "more than 200 points")
    assert.ok(!validPoints([[4.5, -73.9, 2000]]), "only one point")
    assert.ok(!validPoints([[4.5, -73.9, 2000], [95, 0, 0]]), "latitude out of range")
    assert.ok(!validPoints([[4.5, -73.9, 2000], [4.5, -73.9, Number.NaN]]))
    assert.ok(!validPoints("nope"))
  })

  it("draws inside its box and leaves a flat track without profile", () => {
    const { points } = parseGpx(gpx)
    const route = routePath(points, 600, 340)
    for (const [x, y] of [route.start, route.end]) assert.ok(x >= 0 && x <= 600 && y >= 0 && y <= 340)
    assert.match(route.d, /^M[\d. -]+L/)
    assert.notEqual(profilePoints(points, 520, 80), "")
    assert.equal(profilePoints([[4.5, -73.9, 2000], [4.5, -73.89, 2000]], 520, 80), "")
  })
})

describe("plan familiar, grupos y pasaporte", () => {
  it("builds the list of what to bring without repeats", () => {
    assert.deepEqual(familyBringList([]), ["water"])
    const all = familyBringList([...AGE_KEYS])
    assert.equal(new Set(all).size, all.length)
    assert.ok(all.includes("diapers") && all.includes("warm"))
    assert.deepEqual(familyBringList(["teens", "baby"]), familyBringList(["baby", "teens"]))
  })

  const prices = { climbing: 8000, camping: 16000 }

  it("quotes the entry, the extras and the discount", () => {
    const day = calcGroupQuote({ people: 10, nights: 0, extras: [], discountPercent: 0 }, prices)
    assert.equal(day.total, 80000)
    const camp = calcGroupQuote(
      { people: 10, nights: 2, discountPercent: 10, extras: [{ name: "Fogata", price: 60000, perPerson: false }, { name: "Taller", price: 20000, perPerson: true }, { name: "  ", price: 999, perPerson: false }] },
      prices,
    )
    assert.equal(camp.entry, 320000)
    assert.deepEqual(camp.extras, [{ name: "Fogata", amount: 60000 }, { name: "Taller", amount: 200000 }])
    assert.equal(camp.subtotal, 580000)
    assert.equal(camp.discount, 58000)
    assert.equal(camp.total, 522000)
    assert.equal(camp.perPerson, 52200)
  })

  it("keeps the numbers inside what is accepted", () => {
    const quote = calcGroupQuote({ people: -5, nights: 999, extras: [], discountPercent: 90 }, prices)
    assert.ok(quote.total > 0 && quote.perPerson > 0)
    assert.equal(quote.discount, Math.round(quote.subtotal * 0.5))
  })

  it("moves up the levels of the passport", () => {
    assert.deepEqual(passportLevel(0), { current: null, next: { key: "first", missing: 1 } })
    assert.deepEqual(passportLevel(4), { current: "repeat", next: { key: "resident", missing: 2 } })
    assert.deepEqual(passportLevel(12), { current: "neighbor", next: null })
    assert.equal(passportStamps(2), 8)
    assert.equal(passportStamps(8), 12)
  })
})
