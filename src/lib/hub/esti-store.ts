import type { SupabaseClient } from '@supabase/supabase-js'
import { personFromRow, type EstiPerson } from './esti-guest'
import { estiNights, type EstiExportRow } from './esti-export'

export interface EstiPendingItem {
  id: string
  propertyId: string
  propertyName: string
  source: 'direct' | 'booking' | 'airbnb'
  checkIn: string
  checkOut: string
  person: EstiPerson
  uin: string | null // УИН на мястото за настаняване в ЕСТИ
  exportRow: EstiExportRow
}

const day = (v: unknown) => String(v ?? '').slice(0, 10)

/** Гостите, които още не са подадени в ЕСТИ (по желание само избраните id). RLS важи. */
export async function loadEstiPending(db: SupabaseClient, ids?: string[]): Promise<EstiPendingItem[]> {
  let q = db.from('esti_guests')
    .select('id, reg_no, property_id, reservation_id, external_block_id, position, first_name, last_name, birth_date, sex, citizenship, egn, doc_type, doc_number, exported_at, reservations(check_in_date, check_out_date, status, total_amount), external_blocks(start_date, end_date, channel, removed_at, total_amount)')
    .is('exported_at', null)
  if (ids) q = q.in('id', ids)
  const { data, error } = await q
  if (error) throw new Error(error.message)
  const rows = (data ?? []) as unknown as Record<string, unknown>[]
  if (rows.length === 0) return []

  const propIds = [...new Set(rows.map(r => String(r.property_id)))]
  const { data: props } = await db.from('properties').select('id, name, esti_floor, esti_room, esti_uin, nightly_rate').in('id', propIds)
  const propMap = new Map((props ?? []).map(p => [String(p.id), p]))

  // Колко гости има всеки престой: сумата се дели на тях.
  const resIds = [...new Set(rows.map(r => r.reservation_id).filter(Boolean).map(String))]
  const blkIds = [...new Set(rows.map(r => r.external_block_id).filter(Boolean).map(String))]
  const persons = new Map<string, number>()
  for (const [col, ids] of [['reservation_id', resIds], ['external_block_id', blkIds]] as const) {
    if (ids.length === 0) continue
    const { data: all, error: cErr } = await db.from('esti_guests').select(col).in(col, ids)
    if (cErr) throw new Error(cErr.message)
    for (const g of (all ?? []) as Record<string, unknown>[]) {
      const k = String(g[col])
      persons.set(k, (persons.get(k) ?? 0) + 1)
    }
  }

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
    const stayKey = String(r.reservation_id ?? r.external_block_id)
    const total = Number((res ?? blk)?.total_amount ?? 0)
    const nights = estiNights(checkIn, checkOut)
    const people = Math.max(1, persons.get(stayKey) ?? 1)
    // Средна цена на нощувка на човек: сумата на престоя / нощувки / гости. Без сума: цената за нощ на имота.
    const perNight = total > 0 ? total / nights / people : Number(prop?.nightly_rate ?? 0) / people
    out.push({
      id: String(r.id), propertyId, propertyName: String(prop?.name ?? ''),
      source: res ? 'direct' : blk?.channel === 'airbnb' ? 'airbnb' : 'booking',
      checkIn, checkOut, person,
      uin: prop?.esti_uin ? String(prop.esti_uin) : null,
      exportRow: {
        regNo: Number(r.reg_no), person, checkIn, checkOut, pricePerNight: perNight,
        floor: prop?.esti_floor == null ? null : String(prop.esti_floor), room: prop?.esti_room == null ? null : String(prop.esti_room),
      },
    })
  }
  return out.sort((a, b) => a.checkIn.localeCompare(b.checkIn) || a.propertyName.localeCompare(b.propertyName, 'bg') || a.id.localeCompare(b.id))
}
