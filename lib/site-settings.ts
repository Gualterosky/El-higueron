import { eq } from "drizzle-orm"
import { unstable_cache, revalidatePath, updateTag } from "next/cache"
import { redirect } from "next/navigation"
import { db } from "@/lib/db"
import { siteSettings } from "@/lib/db/schema"
import { setCampingCapacityInDb } from "@/lib/reservas/occupancy"
import {
  DEFAULT_HIDDEN_SECTIONS,
  DEFAULT_SITE_PRICES,
  type AppSiteSettings,
  type ContentSection,
  type HiddenSections,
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

const SECTION_COLUMN: Record<
  ContentSection,
  | "hideEscalada"
  | "hideMuro"
  | "hideBoulder"
  | "hideCamping"
  | "hideEquipos"
  | "hideVisita"
  | "hideGaleria"
  | "hideReservas"
  | "hideComunidad"
> = {
  escalada: "hideEscalada",
  muro: "hideMuro",
  boulder: "hideBoulder",
  camping: "hideCamping",
  equipos: "hideEquipos",
  visita: "hideVisita",
  galeria: "hideGaleria",
  reservas: "hideReservas",
  comunidad: "hideComunidad",
}

function rowToSettings(
  row: typeof siteSettings.$inferSelect | undefined,
): AppSiteSettings {
  if (!row) {
    return {
      maintenanceMode: false,
      hiddenSections: { ...DEFAULT_HIDDEN_SECTIONS },
      prices: { ...DEFAULT_SITE_PRICES },
      campingCapacityPerNight: null,
    }
  }

  return {
    maintenanceMode: Boolean(row.maintenanceMode),
    prices: { climbing: row.climbingPrice, camping: row.campingPrice },
    campingCapacityPerNight: row.campingCapacityPerNight,
    hiddenSections: {
      escalada: Boolean(row.hideEscalada),
      muro: Boolean(row.hideMuro),
      boulder: Boolean(row.hideBoulder),
      camping: Boolean(row.hideCamping),
      equipos: Boolean(row.hideEquipos),
      visita: Boolean(row.hideVisita),
      galeria: Boolean(row.hideGaleria),
      reservas: Boolean(row.hideReservas),
      comunidad: Boolean(row.hideComunidad),
    },
  }
}

async function readSiteSettings(): Promise<AppSiteSettings> {
  const [row] = await db
    .select()
    .from(siteSettings)
    .where(eq(siteSettings.id, SITE_SETTINGS_ID))
    .limit(1)

  return rowToSettings(row)
}

const cachedSiteSettings = unstable_cache(
  readSiteSettings,
  ["site-settings"],
  { tags: [SITE_SETTINGS_TAG] },
)

export async function getSiteSettings(): Promise<AppSiteSettings> {
  try {
    return await cachedSiteSettings()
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

/** Saves entry fees without changing visibility or maintenance settings. */
export async function setSitePrices(prices: SitePrices): Promise<void> {
  await db
    .insert(siteSettings)
    .values({
      id: SITE_SETTINGS_ID,
      climbingPrice: prices.climbing,
      campingPrice: prices.camping,
    })
    .onConflictDoUpdate({
      target: siteSettings.id,
      set: {
        climbingPrice: prices.climbing,
        campingPrice: prices.camping,
        updatedAt: new Date(),
      },
    })
  invalidateSiteSettingsCache()
}

export async function setCampingCapacity(capacity: number | null): Promise<void> {
  await setCampingCapacityInDb(capacity)
  invalidateSiteSettingsCache()
}

function invalidateSiteSettingsCache() {
  updateTag(SITE_SETTINGS_TAG)
  revalidatePath("/", "layout")
}

export async function setMaintenanceMode(enabled: boolean): Promise<void> {
  const [existing] = await db
    .select()
    .from(siteSettings)
    .where(eq(siteSettings.id, SITE_SETTINGS_ID))
    .limit(1)

  if (existing) {
    await db
      .update(siteSettings)
      .set({
        maintenanceMode: enabled,
        updatedAt: new Date(),
      })
      .where(eq(siteSettings.id, SITE_SETTINGS_ID))
  } else {
    await db.insert(siteSettings).values({
      id: SITE_SETTINGS_ID,
      maintenanceMode: enabled,
      updatedAt: new Date(),
    })
  }

  invalidateSiteSettingsCache()
}

export async function setHiddenSection(
  section: ContentSection,
  hidden: boolean,
): Promise<void> {
  const column = SECTION_COLUMN[section]
  const [existing] = await db
    .select()
    .from(siteSettings)
    .where(eq(siteSettings.id, SITE_SETTINGS_ID))
    .limit(1)

  if (existing) {
    await db
      .update(siteSettings)
      .set({
        [column]: hidden,
        updatedAt: new Date(),
      })
      .where(eq(siteSettings.id, SITE_SETTINGS_ID))
  } else {
    await db.insert(siteSettings).values({
      id: SITE_SETTINGS_ID,
      maintenanceMode: false,
      [column]: hidden,
      updatedAt: new Date(),
    })
  }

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
