/**
 * Shared application types. Money is always an integer count of the
 * smallest currency unit (spec 5.5) — never a float.
 */
export type MoneyCents = number

export interface KeyValueRecord {
  id?: number
  key: string
  value: string
  /** Unix epoch milliseconds. */
  updatedAt: number
}
