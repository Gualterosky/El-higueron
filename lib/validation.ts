import { z, type ZodTypeAny } from "zod"

/**
 * List with a maximum length that is checked BEFORE its items. With a plain
 * `z.array(...).max(n)`, zod reviews every item first and keeps one error for each,
 * so a huge list sent by an attacker could use up the server's memory.
 * Use it for every list received from the browser.
 */
export function boundedArray<T extends ZodTypeAny>(item: T, max: number, min = 0) {
  return z
    .custom<z.input<T>[]>((value) => Array.isArray(value) && value.length <= max, "invalid_list")
    .pipe(z.array(item).min(min).max(max))
}
