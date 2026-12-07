/**
 * Page-by-page lists for the panel (section 32.8 of system_architecture.md).
 * The page number comes from the address (`?page=2`), so every page has its own link.
 */

export const PANEL_PAGE_SIZE = 50

export type PageInfo = {
  total: number
  page: number
  pageSize: number
}

export type Page<Row> = PageInfo & { rows: Row[] }

/** `?page=` as typed in the address: anything that is not a whole number from 1 is page 1. */
export function parsePage(value: unknown): number {
  const raw = Array.isArray(value) ? value[0] : value
  const page = typeof raw === "string" && /^\d{1,6}$/.test(raw) ? Number(raw) : 1
  return Math.max(1, page)
}

export function pageCount(total: number, pageSize: number): number {
  return Math.max(1, Math.ceil(total / pageSize))
}

/** Page buttons to show: the first, the last and two around the current one; "gap" between. */
export function pageItems(current: number, last: number): (number | "gap")[] {
  const pages = new Set([1, last, current - 2, current - 1, current, current + 1, current + 2])
  const sorted = [...pages].filter((p) => p >= 1 && p <= last).sort((a, b) => a - b)
  const items: (number | "gap")[] = []
  for (const page of sorted) {
    const previous = items.at(-1)
    if (typeof previous === "number" && page - previous > 1) items.push("gap")
    items.push(page)
  }
  return items
}

/**
 * Counts first, then loads only the rows of the page. A page past the end (for
 * example after deleting the last row of the last page) shows the last page instead.
 */
export async function loadPage<Row>(
  requestedPage: number,
  countRows: () => Promise<number>,
  loadRows: (limit: number, offset: number) => Promise<Row[]>,
  pageSize = PANEL_PAGE_SIZE,
): Promise<Page<Row>> {
  const total = await countRows()
  const page = Math.min(Math.max(1, requestedPage), pageCount(total, pageSize))
  const rows = total === 0 ? [] : await loadRows(pageSize, (page - 1) * pageSize)
  return { rows, total, page, pageSize }
}
