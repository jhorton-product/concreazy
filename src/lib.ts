export type LorryStatus = 'on_way' | 'on_site' | 'unloading' | 'left_site'

export interface Load {
  id: string
  day: string
  ordered_at: string
  order_m3: number
  mpa: number
  truck_number: string | null
  lorry_status: LorryStatus | null
  job_m3: number | null
  float_delta: number | null
  float_confirmed_at: string | null
  completed: boolean
  completed_at: string | null
}

export const LORRY_STATUSES: { value: LorryStatus; label: string }[] = [
  { value: 'on_way', label: 'On way' },
  { value: 'on_site', label: 'On site' },
  { value: 'unloading', label: 'Unloading' },
  { value: 'left_site', label: 'Left site' },
]

export const MPA_VALUES: number[] = Array.from({ length: (120 - 40) / 5 + 1 }, (_, i) => 40 + i * 5)

export const round2 = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100

/** Parse what someone typed on a numeric keypad. Accepts a comma as the decimal mark. */
export function parseAmount(text: string): number | null {
  const t = text.trim().replace(',', '.')
  if (t === '' || !/^-?\d*\.?\d*$/.test(t)) return null
  const n = Number(t)
  return Number.isFinite(n) ? round2(n) : null
}

/** What should be left on the truck: ordered minus what the job takes. Negative means the job needs more than was ordered. */
export function expectedSpillOff(orderM3: number, jobM3: number | null): number | null {
  return jobM3 === null ? null : round2(orderM3 - jobM3)
}

/** Float right now: the day's opening float plus every amount confirmed back to float. */
export function currentFloat(opening: number, loads: Pick<Load, 'float_delta'>[]): number {
  return round2(loads.reduce((sum, l) => sum + (l.float_delta ?? 0), opening))
}

export function fmtM3(n: number): string {
  return round2(n).toFixed(2).replace(/\.?0+$/, '')
}

export function fmtSigned(n: number): string {
  return (n > 0 ? '+' : n < 0 ? '−' : '') + fmtM3(Math.abs(n))
}

// Days are plain local calendar dates (YYYY-MM-DD), taken from the phone's clock.
export function toDayKey(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export function fromDayKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function shiftDay(key: string, by: number): string {
  const d = fromDayKey(key)
  d.setDate(d.getDate() + by)
  return toDayKey(d)
}

export function fmtTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-AU', { hour: '2-digit', minute: '2-digit', hour12: false })
}
