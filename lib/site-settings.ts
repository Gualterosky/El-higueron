import { eq, getTableColumns } from "drizzle-orm"
import { refresh, unstable_cache, updateTag } from "next/cache"
import { redirect } from "next/navigation"
import { db } from "@/lib/db"
import { siteSettings } from "@/lib/db/schema"
import { setCampingCapacityInDb } from "@/lib/reservas/occupancy"
import {
  DEFAULT_HIDDEN_SECTIONS,
  DEFAULT_OPENING_HOURS,
  DEFAULT_SEASON,
  isOpeningHours,
  type OpeningHours,
  DEFAULT_SITE_PRICES,
  toSeason,
  type AppSiteSettings,
  type ContentSection,
  type HiddenSections,
  type Season,
  type SitePrices,
} from "@/lib/site-settings/types"

export const SITE_SETTINGS_ID = "default"
export const SITE_SETTINGS_TAG = "site-settings"

export {
  CONTENT_SECTIONS,
  DEFAULT_HIDDEN_SECTIONS,
  isContentSection,
  type ContentSection,
  type HiddenSections,
} from "@/lib/site-settings/types"

export type { AppSiteSettings } from "@/lib/site-settings/types"

const SECTION_COLUMN = {
  elLugar: "hideElLugar",
  escalada: "hideEscalada",
  muro: "hideMuro",
  boulder: "hideBoulder",
  camping: "hideCamping",
  equipos: "hideEquipos",
  visita: "hideVisita",
  galeria: "hideGaleria",
  reservas: "hideReservas",
  tarifas: "hideTarifas",
  logo: "hideLogo",
  formulario: "hideFormulario",
  comunidad: "hideComunidad",
  historia: "hideHistoria",
  talleres: "hideTalleres",
  evento: "hideEvento",
} as const satisfies Record<ContentSection, keyof typeof siteSettings.$inferSelect>

/**
 * Columns added by migrations the database may not have yet. Each group is read apart:
 * while its migration is pending, its pages keep their default (drafts hidden, the rest visible).
 */
const OPTIONAL_SECTION_GROUPS = [
  { migration: "0033", sections: ["historia", "talleres", "evento"] },
  { migration: "0034", sections: ["elLugar", "tarifas", "logo", "formulario"] },
] as const satisfies readonly { migration: string; sections: readonly ContentSection[] }[]

type OptionalSection = (typeof OPTIONAL_SECTION_GROUPS)[number]["sections"][number]

/** Opening hours (migration 0035), read apart for the same reason. */
const HOURS_COLUMNS = ["weekdayOpen", "weekdayClose", "weekendOpen", "weekendClose"] as const

/** Parking prices (migration 0036), read apart for the same reason. */
const PARKING_COLUMNS = ["parkingCarPrice", "parkingMotorcyclePrice"] as const

type ParkingPrices = Pick<SitePrices, "parkingCar" | "parkingMotorcycle">

const DEFAULT_PARKING_PRICES: ParkingPrices = {
  parkingCar: DEFAULT_SITE_PRICES.parkingCar,
  parkingMotorcycle: DEFAULT_SITE_PRICES.parkingMotorcycle,
}

/** Booking rules (migrations 0029 and 0041): read by lib/reservas/rules.ts, never here. */
const BOOKING_RULE_COLUMNS = ["pendingReservationHours", "maxOnlineNights", "maxAdvanceDays", "groupSize", "groupPendingHours"] as const

type OptionalColumn =
  | (typeof SECTION_COLUMN)[OptionalSection]
  | (typeof HOURS_COLUMNS)[number]
  | (typeof PARKING_COLUMNS)[number]
  | (typeof BOOKING_RULE_COLUMNS)[number]
type SettingsRow = Omit<typeof siteSettings.$inferSelect, OptionalColumn>

function rowToSettings(
  row: SettingsRow | undefined,
  optional: Partial<Record<OptionalSection, boolean>> = {},
  openingHours: OpeningHours = DEFAULT_OPENING_HOURS,
  parking: ParkingPrices = DEFAULT_PARKING_PRICES,
): AppSiteSettings {
  if (!row) {
    return {
      season: DEFAULT_SEASON,
      maintenanceMode: false,
      hiddenSections: { ...DEFAULT_HIDDEN_SECTIONS },
      prices: { ...DEFAULT_SITE_PRICES },
      campingCapacityPerNight: null,
      openingHours: DEFAULT_OPENING_HOURS,
    }
  }

  return {
    openingHours,
    season: toSeason(row.season),
    maintenanceMode: Boolean(row.maintenanceMode),
    prices: { climbing: row.climbingPrice, camping: row.campingPrice, ...parking },
    campingCapacityPerNight: row.campingCapacityPerNight,
    hiddenSections: {
      // Defaults first: what a pending migration does not give keeps its default.
      ...DEFAULT_HIDDEN_SECTIONS,
      escalada: Boolean(row.hideEscalada),
      muro: Boolean(row.hideMuro),
      boulder: Boolean(row.hideBoulder),
      camping: Boolean(row.hideCamping),
      equipos: Boolean(row.hideEquipos),
      visita: Boolean(row.hideVisita),
      galeria: Boolean(row.hideGaleria),
      reservas: Boolean(row.hideReservas),
      comunidad: Boolean(row.hideComunidad),
      ...optional,
    },
  }
}

/** Reads one group of optional columns; undefined if its migration is not applied yet. */
async function readOptionalGroup(
  group: (typeof OPTIONAL_SECTION_GROUPS)[number],
): Promise<Partial<Record<OptionalSection, boolean>>> {
  const columns = getTableColumns(siteSettings)
  const selection = Object.fromEntries(
    group.sections.map((section) => [section, columns[SECTION_COLUMN[section]]]),
  )
  try {
    const [row] = await db
      .select(selection)
      .from(siteSettings)
      .where(eq(siteSettings.id, SITE_SETTINGS_ID))
      .limit(1)
    if (!row) return {}
    return Object.fromEntries(group.sections.map((section) => [section, Boolean(row[section])]))
  } catch (error) {
    const reason = error instanceof Error ? (error.cause instanceof Error ? error.cause.message : error.message) : error
    console.warn(`[site-settings] columns of migration ${group.migration} missing (run pnpm db:migrate):`, reason)
    return {}
  }
}

/** Opening hours; the defaults while migration 0035 is pending or a value is not valid. */
async function readOpeningHours(): Promise<OpeningHours> {
  const columns = getTableColumns(siteSettings)
  try {
    const [row] = await db
      .select({
        weekdayOpen: columns.weekdayOpen,
        weekdayClose: columns.weekdayClose,
        weekendOpen: columns.weekendOpen,
        weekendClose: columns.weekendClose,
      })
      .from(siteSettings)
      .where(eq(siteSettings.id, SITE_SETTINGS_ID))
      .limit(1)
    if (!row) return DEFAULT_OPENING_HOURS
    const hours = {
      weekdays: { open: row.weekdayOpen, close: row.weekdayClose },
      weekends: { open: row.weekendOpen, close: row.weekendClose },
    }
    return isOpeningHours(hours) ? hours : DEFAULT_OPENING_HOURS
  } catch (error) {
    const reason = error instanceof Error ? (error.cause instanceof Error ? error.cause.message : error.message) : error
    console.warn("[site-settings] columns of migration 0035 missing (run pnpm db:migrate):", reason)
    return DEFAULT_OPENING_HOURS
  }
}

/** Parking prices; the defaults while migration 0036 is pending. */
async function readParkingPrices(): Promise<ParkingPrices> {
  const columns = getTableColumns(siteSettings)
  try {
    const [row] = await db
      .select({ parkingCar: columns.parkingCarPrice, parkingMotorcycle: columns.parkingMotorcyclePrice })
      .from(siteSettings)
      .where(eq(siteSettings.id, SITE_SETTINGS_ID))
      .limit(1)
    return row ?? DEFAULT_PARKING_PRICES
  } catch (error) {
    const reason = error instanceof Error ? (error.cause instanceof Error ? error.cause.message : error.message) : error
    console.warn("[site-settings] columns of migration 0036 missing (run pnpm db:migrate):", reason)
    return DEFAULT_PARKING_PRICES
  }
}

async function readSiteSettings(): Promise<AppSiteSettings> {
  // Only what the site shows: a column that is newer than the database must not
  // turn every setting into its default.
  const optionalColumns = new Set<string>([
    ...OPTIONAL_SECTION_GROUPS.flatMap((group) => group.sections.map((section) => SECTION_COLUMN[section])),
    ...HOURS_COLUMNS,
    ...PARKING_COLUMNS,
    ...BOOKING_RULE_COLUMNS,
  ])
  const columns = Object.fromEntries(
    Object.entries(getTableColumns(siteSettings)).filter(([key]) => !optionalColumns.has(key)),
  ) as Omit<ReturnType<typeof getTableColumns<typeof siteSettings>>, OptionalColumn>

  const [[row], openingHours, parking, ...groups] = await Promise.all([
    db.select(columns).from(siteSettings).where(eq(siteSettings.id, SITE_SETTINGS_ID)).limit(1),
    readOpeningHours(),
    readParkingPrices(),
    ...OPTIONAL_SECTION_GROUPS.map(readOptionalGroup),
  ])

  return rowToSettings(row, Object.assign({}, ...groups), openingHours, parking)
}

const cachedSiteSettings = unstable_cache(
  readSiteSettings,
  ["site-settings"],
  { tags: [SITE_SETTINGS_TAG] },
)

export async function getSiteSettings(): Promise<AppSiteSettings> {
  try {
    const settings = await cachedSiteSettings()
    // Entries cached before these fields existed do not have them.
    return {
      ...settings,
      season: toSeason(settings.season),
      prices: { ...DEFAULT_SITE_PRICES, ...settings.prices },
      hiddenSections: { ...DEFAULT_HIDDEN_SECTIONS, ...settings.hiddenSections },
      openingHours: isOpeningHours(settings.openingHours) ? settings.openingHours : DEFAULT_OPENING_HOURS,
    }
  } catch (error) {
    console.error("[site-settings] getSiteSettings failed:", error)
    // Do not cache fallback values: a temporary DB error or pending migration
    // must not hide the real settings indefinitely once the DB is available.
    return rowToSettings(undefined)
  }
}

export async function getMaintenanceMode(): Promise<boolean> {
  const settings = await getSiteSettings()
  return settings.maintenanceMode
}

export async function getHiddenSections(): Promise<HiddenSections> {
  const settings = await getSiteSettings()
  return settings.hiddenSections
}

/**
 * Saves the prices without changing visibility or maintenance settings. Needs migration 0036
 * (parking columns): before it, saving fails and the panel says so.
 */
export async function setSitePrices(prices: SitePrices): Promise<void> {
  const values = {
    climbingPrice: prices.climbing,
    campingPrice: prices.camping,
    parkingCarPrice: prices.parkingCar,
    parkingMotorcyclePrice: prices.parkingMotorcycle,
  }
  await db
    .insert(siteSettings)
    .values({ id: SITE_SETTINGS_ID, ...values })
    .onConflictDoUpdate({ target: siteSettings.id, set: { ...values, updatedAt: new Date() } })
  invalidateSiteSettingsCache()
}

export async function setCampingCapacity(capacity: number | null): Promise<void> {
  await setCampingCapacityInDb(capacity)
  invalidateSiteSettingsCache()
}

function invalidateSiteSettingsCache() {
  // Also expires every prerendered page that read the settings.
  updateTag(SITE_SETTINGS_TAG)
}

export async function setMaintenanceMode(enabled: boolean): Promise<void> {
  await db
    .insert(siteSettings)
    .values({ id: SITE_SETTINGS_ID, maintenanceMode: enabled })
    .onConflictDoUpdate({
      target: siteSettings.id,
      set: { maintenanceMode: enabled, updatedAt: new Date() },
    })
  invalidateSiteSettingsCache()
}

/** Hours before a pending camping request is released. null = never. */
export async function setPendingReservationHours(hours: number | null): Promise<void> {
  await db
    .insert(siteSettings)
    .values({ id: SITE_SETTINGS_ID, pendingReservationHours: hours })
    .onConflictDoUpdate({
      target: siteSettings.id,
      set: { pendingReservationHours: hours, updatedAt: new Date() },
    })
}

/** Most nights and days ahead on the web, and the group rule. Validated by the action. */
export async function setGroupBookingRules(rules: {
  maxOnlineNights: number
  maxAdvanceDays: number
  groupSize: number | null
  groupPendingHours: number | null
}): Promise<void> {
  await db
    .insert(siteSettings)
    .values({ id: SITE_SETTINGS_ID, ...rules })
    .onConflictDoUpdate({ target: siteSettings.id, set: { ...rules, updatedAt: new Date() } })
  // Nothing caches these rules: only the panel on screen has to be drawn again.
  refresh()
}

/** Saves the park opening hours without touching other settings. */
export async function setOpeningHours(hours: OpeningHours): Promise<void> {
  const values = {
    weekdayOpen: hours.weekdays.open,
    weekdayClose: hours.weekdays.close,
    weekendOpen: hours.weekends.open,
    weekendClose: hours.weekends.close,
  }
  await db
    .insert(siteSettings)
    .values({ id: SITE_SETTINGS_ID, ...values })
    .onConflictDoUpdate({ target: siteSettings.id, set: { ...values, updatedAt: new Date() } })
  invalidateSiteSettingsCache()
}

/** Changes the season (and so the logo) without touching other settings. */
export async function setSeason(season: Season): Promise<void> {
  await db
    .insert(siteSettings)
    .values({ id: SITE_SETTINGS_ID, season })
    .onConflictDoUpdate({
      target: siteSettings.id,
      set: { season, updatedAt: new Date() },
    })
  invalidateSiteSettingsCache()
}

export async function setHiddenSection(
  section: ContentSection,
  hidden: boolean,
): Promise<void> {
  const column = SECTION_COLUMN[section]
  await db
    .insert(siteSettings)
    .values({ id: SITE_SETTINGS_ID, [column]: hidden })
    .onConflictDoUpdate({
      target: siteSettings.id,
      set: { [column]: hidden, updatedAt: new Date() },
    })
  invalidateSiteSettingsCache()
}

export async function assertSectionVisible(
  section: ContentSection,
  locale: string,
): Promise<void> {
  const hidden = await getHiddenSections()
  if (hidden[section]) {
    redirect(`/${locale}`)
  }
}
