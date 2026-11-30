import { createClient } from '@supabase/supabase-js'
import type { Load } from './lib.ts'

// The publishable key is meant to ship in the browser. Set VITE_SUPABASE_URL and
// VITE_SUPABASE_KEY in Vercel to point the app at a different project.
const url = import.meta.env.VITE_SUPABASE_URL ?? 'https://wsahtimstjtllscmxeyk.supabase.co'
const key = import.meta.env.VITE_SUPABASE_KEY ?? 'sb_publishable_I3dagwPLT8dhbimGqGUxLA_x4MOfVAT'

export const supabase = createClient(url, key, { auth: { persistSession: false } })

const LOADS = 'concreazy_loads'
const DAYS = 'concreazy_days'

const num = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v))

function toLoad(row: Record<string, unknown>): Load {
  return {
    ...(row as unknown as Load),
    order_m3: Number(row.order_m3),
    mpa: Number(row.mpa),
    job_m3: num(row.job_m3),
    float_delta: num(row.float_delta),
  }
}

export interface DayData {
  loads: Load[]
  openingFloat: number
  /** Set when someone has typed in the opening float for this day by hand. */
  override: number | null
}

export async function fetchDay(day: string): Promise<DayData> {
  const [loads, opening, dayRow] = await Promise.all([
    supabase.from(LOADS).select('*').eq('day', day).order('ordered_at', { ascending: true }),
    supabase.rpc('concreazy_opening_float', { p_day: day }),
    supabase.from(DAYS).select('float_override').eq('day', day).maybeSingle(),
  ])
  const error = loads.error ?? opening.error ?? dayRow.error
  if (error) throw error
  return {
    loads: (loads.data ?? []).map(toLoad),
    openingFloat: Number(opening.data ?? 0),
    override: num(dayRow.data?.float_override),
  }
}

export async function addLoad(input: {
  day: string
  order_m3: number
  mpa: number
  truck_number: string | null
}): Promise<Load> {
  const { data, error } = await supabase
    .from(LOADS)
    .insert({ ...input, ordered_at: new Date().toISOString(), lorry_status: 'on_way' })
    .select()
    .single()
  if (error) throw error
  return toLoad(data)
}

export async function updateLoad(id: string, patch: Partial<Omit<Load, 'id' | 'day'>>): Promise<void> {
  const { error } = await supabase.from(LOADS).update(patch).eq('id', id)
  if (error) throw error
}

export async function deleteLoad(id: string): Promise<void> {
  const { error } = await supabase.from(LOADS).delete().eq('id', id)
  if (error) throw error
}

export async function setFloatOverride(day: string, value: number | null): Promise<void> {
  const { error } = await supabase
    .from(DAYS)
    .upsert({ day, float_override: value, updated_at: new Date().toISOString() })
  if (error) throw error
}

/** Calls back whenever anyone changes a load or a day, so two phones stay in step. */
export function onRemoteChange(callback: () => void): () => void {
  const channel = supabase
    .channel('concreazy')
    .on('postgres_changes', { event: '*', schema: 'public', table: LOADS }, callback)
    .on('postgres_changes', { event: '*', schema: 'public', table: DAYS }, callback)
    .subscribe()
  return () => {
    void supabase.removeChannel(channel)
  }
}
