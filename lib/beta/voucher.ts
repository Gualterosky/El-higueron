import { MAX_NIGHTS, MAX_PEOPLE } from "@/lib/reservas/pricing"
import { generateCode, normalizeCodeWith } from "./codes"
import type { SitePrices } from "@/lib/site-settings/types"

/**
 * Bono de regalo (Beta, system_architecture.md section 45). A day of climbing or some nights of
 * camping paid in advance. Pure rules: the code, the amount and who may change the status.
 */

export const VOUCHER_KINDS = ["climb_day", "camping_night"] as const
export type VoucherKind = (typeof VOUCHER_KINDS)[number]

export const VOUCHER_STATUSES = ["pending", "paid", "redeemed", "cancelled"] as const
export type VoucherStatus = (typeof VOUCHER_STATUSES)[number]

export const MAX_MESSAGE_LENGTH = 240
export const MAX_NAME_LENGTH = 60

export function generateVoucherCode(pick?: (max: number) => number): string {
  return generateCode("HIG", pick)
}

/** What a person types ("hig 4k7m 9p2x") as the stored code; null if it cannot be a voucher code. */
export function normalizeCode(input: string): string | null {
  return normalizeCodeWith("HIG", input)
}

/** Nights are only for camping; a day of climbing is always one. */
export function normalizeVoucher(input: { kind: VoucherKind; people: number; nights: number }) {
  const people = Math.min(MAX_PEOPLE, Math.max(1, Math.trunc(input.people) || 1))
  const nights = input.kind === "climb_day" ? 1 : Math.min(MAX_NIGHTS, Math.max(1, Math.trunc(input.nights) || 1))
  return { kind: input.kind, people, nights }
}

/** COP at today's prices: the day of climbing, or the camping nights (climbing included). */
export function voucherAmount(input: { kind: VoucherKind; people: number; nights: number }, prices: SitePrices): number {
  const { kind, people, nights } = normalizeVoucher(input)
  return kind === "climb_day" ? people * prices.climbing : people * nights * prices.camping
}

const NEXT: Record<VoucherStatus, readonly VoucherStatus[]> = {
  pending: ["paid", "cancelled"],
  paid: ["redeemed", "cancelled"],
  redeemed: [],
  cancelled: [],
}

/** A voucher is only used after it was paid, and a used or cancelled one does not change again. */
export function canMoveVoucher(from: VoucherStatus, to: VoucherStatus): boolean {
  return NEXT[from].includes(to)
}

export function nextVoucherStatuses(from: VoucherStatus): readonly VoucherStatus[] {
  return NEXT[from]
}

export function isVoucherKind(value: unknown): value is VoucherKind {
  return (VOUCHER_KINDS as readonly unknown[]).includes(value)
}

export function isVoucherStatus(value: unknown): value is VoucherStatus {
  return (VOUCHER_STATUSES as readonly unknown[]).includes(value)
}
