import type { CacheStore } from "../store"

/**
 * Texts that are the same for everybody (the explanation of a day, the night guide…): written
 * once per forecast, and only if somebody opens them. Later visits read the saved copy.
 */
export async function sharedText<T>(
  store: CacheStore,
  input: {
    key: string
    /** Version of what the text is made from; another version means writing it again. */
    version: string
    hours: number
    /** The saved copy is not used ("another version"). */
    renew?: boolean
    isValid: (data: unknown) => data is T
  },
  write: () => Promise<T>,
): Promise<{ data: T; reused: boolean }> {
  const key = `ai:${input.key}`
  if (!input.renew) {
    const saved = await store.read(key)
    const alive = saved?.expiresAt && saved.expiresAt.getTime() > Date.now()
    if (alive && saved.version === input.version && input.isValid(saved.data)) return { data: saved.data, reused: true }
  }
  const data = await write()
  await store.save(key, {
    data,
    version: input.version,
    lastModified: null,
    expiresAt: new Date(Date.now() + input.hours * 3_600_000),
  })
  return { data, reused: false }
}
