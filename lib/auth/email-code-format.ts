/** Pure: shared by the server and the forms. */
export const EMAIL_CODE_LENGTH = 6

export function isEmailCode(value: unknown): value is string {
  return typeof value === "string" && new RegExp(`^\\d{${EMAIL_CODE_LENGTH}}$`).test(value)
}
