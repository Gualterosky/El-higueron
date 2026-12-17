/**
 * Codes the team reads aloud, types or scans (system_architecture.md, section 45): "HIG-4K7M-9P2X"
 * for a voucher, "PAS-4K7M-9P2X" for an arrival pass. Without 0/O and 1/I/L, so a code copied by
 * hand is not confused.
 */
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"

/** Random number below `max` without bias (web crypto: the same code runs on the server and in tests). */
function randomBelow(max: number): number {
  const limit = 256 - (256 % max)
  const byte = new Uint8Array(1)
  do crypto.getRandomValues(byte)
  while (byte[0] >= limit)
  return byte[0] % max
}

export function generateCode(prefix: string, pick: (max: number) => number = randomBelow): string {
  const part = () => Array.from({ length: 4 }, () => ALPHABET[pick(ALPHABET.length)]).join("")
  return `${prefix}-${part()}-${part()}`
}

/** What a person types ("hig 4k7m 9p2x") as the stored code; null if it cannot be a code of that kind. */
export function normalizeCodeWith(prefix: string, input: string): string | null {
  const clean = input.toUpperCase().replace(/[^A-Z0-9]/g, "")
  if (!clean.startsWith(prefix)) return null
  const match = /^([A-Z0-9]{4})([A-Z0-9]{4})$/.exec(clean.slice(prefix.length))
  return match ? `${prefix}-${match[1]}-${match[2]}` : null
}
