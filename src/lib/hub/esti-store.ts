import type { SupabaseClient } from '@supabase/supabase-js'
import { personFromRow, type EstiPerson } from './esti-guest'
import type { EstiExportRow } from './esti-export'

export interface EstiPendingItem {
  id: string
  propertyId: string
  propertyName: string
  source: 'direct' | 'booking' | 'airbnb'
  checkIn: string
  checkOut: string
  person: EstiPerson
  exportRow: EstiExportRow
}

const day = (v: unknown) => String(v ?? '').slice(0, 10)

/** Гостите, които още не са подадени в ЕСТИ (по желание само избраните id). RLS важи. */
export async function loadEstiPending(db: SupabaseClient, ids?: string[]): Promise<EstiPendingItem[]> {
  let q = db.from('esti_guests')
    .select('id, property_id, position, first_name, last_name, birth_date, sex, citizenship, doc_type, doc_number, exported_at, reservations(check_in_date, check_out_date, status), external_blocks(start_date, end_date, channel, removed_at)')
    .is('exported_at', null)
  if (ids) q = q.in('id', ids)
  const { data, error } = await q
  if (error) throw new Error(error.message)
  const rows = (data ?? []) as unknown as Record<string, unknown>[]
  if (rows.length === 0) return []

  const propIds = [...new Set(rows.map(r => String(r.property_id)))]
  const { data: props } = await db.from('properties').select('id, name, esti_floor, esti_room').in('id', propIds)
  const propMap = new Map((props ?? []).map(p => [String(p.id), p]))

  const out: EstiPendingItem[] = []
  for (const r of rows) {
    const res = r.reservations as Record<string, unknown> | null
    const blk = r.external_blocks as Record<string, unknown> | null
    // Отказаните престои не се подават.
    if (res && res.status !== 'confirmed') continue
    if (blk && blk.removed_at) continue
    const checkIn = res ? day(res.check_in_date) : day(blk?.start_date)
    const checkOut = res ? day(res.check_out_date ?? res.check_in_date) : day(blk?.end_date)
    if (!checkIn) continue
    const propertyId = String(r.property_id)
    const prop = propMap.get(propertyId)
    const person = personFromRow(r)
    out.push({
      id: String(r.id), propertyId, propertyName: String(prop?.name ?? ''),
      source: res ? 'direct' : blk?.channel === 'airbnb' ? 'airbnb' : 'booking',
      checkIn, checkOut, person,
      exportRow: {
        person, checkIn, checkOut,
        floor: prop?.esti_floor == null ? null : String(prop.esti_floor), room: prop?.esti_room == null ? null : String(prop.esti_room),
      },
    })
  }
  return out.sort((a, b) => a.checkIn.localeCompare(b.checkIn) || a.propertyName.localeCompare(b.propertyName, 'bg') || a.id.localeCompare(b.id))
}
