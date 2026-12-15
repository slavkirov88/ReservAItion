import type { SupabaseClient } from '@supabase/supabase-js'
import { addDays, todayInSofia } from './dates'
import { buildOccupancy } from './occupancy'
import type { OccupancyItem } from './types'
import { prepFromInfo, UNKNOWN_PREP, type GuestPrep } from './types'
import type { ManualTaskInput, StayInput } from './cleaning'
import { parseOverrides } from './midstay'

export async function loadOccupancy(db: SupabaseClient, propertyId: string, from = addDays(todayInSofia(), -1)): Promise<OccupancyItem[]> {
  const [res, ext, man] = await Promise.all([
    db.from('reservations').select('id, guest_name, check_in_date, check_out_date, status')
      .eq('property_id', propertyId).in('status', ['confirmed', 'hold'])
      .gte('check_in_date', addDays(from, -400)),
    db.from('external_blocks').select('id, channel, start_date, end_date, removed_at')
      .eq('property_id', propertyId).is('removed_at', null).gte('end_date', from),
    db.from('blocked_dates').select('id, start_date, end_date, reason')
      .eq('property_id', propertyId).gte('end_date', from),
  ])
  for (const r of [res, ext, man]) if (r.error) throw new Error(r.error.message)
  return buildOccupancy({ reservations: res.data ?? [], external: ext.data ?? [], manual: man.data ?? [] })
    .filter(i => i.end >= from)
}

/** Заетост на много имота за период [from, to) с три заявки (без N+1). */
export async function loadOccupancyMany(db: SupabaseClient, propertyIds: string[], from: string, to: string): Promise<Record<string, OccupancyItem[]>> {
  const out: Record<string, OccupancyItem[]> = {}
  if (propertyIds.length === 0) return out
  const [res, ext, man] = await Promise.all([
    db.from('reservations').select('id, property_id, guest_name, check_in_date, check_out_date, status')
      .in('property_id', propertyIds).in('status', ['confirmed', 'hold'])
      .gte('check_in_date', addDays(from, -400)).lt('check_in_date', to),
    db.from('external_blocks').select('id, property_id, channel, start_date, end_date, removed_at')
      .in('property_id', propertyIds).is('removed_at', null).gt('end_date', from).lt('start_date', to),
    db.from('blocked_dates').select('id, property_id, start_date, end_date, reason')
      .in('property_id', propertyIds).gt('end_date', from).lt('start_date', to),
  ])
  for (const r of [res, ext, man]) if (r.error) throw new Error(r.error.message)
  for (const id of propertyIds) {
    out[id] = buildOccupancy({
      reservations: (res.data ?? []).filter(r => r.property_id === id),
      external: (ext.data ?? []).filter(e => e.property_id === id),
      manual: (man.data ?? []).filter(m => m.property_id === id),
    }).filter(i => i.end > from && i.start < to)
  }
  return out
}

function prepFromReservation(r: Record<string, unknown>): GuestPrep {
  if (typeof r.adults !== 'number') return UNKNOWN_PREP
  return {
    adults: r.adults, children: typeof r.children === 'number' ? r.children : 0,
    cot: r.cot === true, extraTowels: Number(r.extra_towels ?? 0), extraSheets: Number(r.extra_sheets ?? 0),
    note: typeof r.cleaner_note === 'string' ? r.cleaner_note : '', known: true,
  }
}

export async function loadCleaningInputs(db: SupabaseClient, propertyIds: string[], from: string, to: string) {
  // .in() с празен масив дава невалиден PostgREST филтър - няма какво да се зареди.
  if (propertyIds.length === 0) return { stays: [] as StayInput[], manual: [] as ManualTaskInput[] }
  const lookBack = addDays(from, -400)
  const [res, ext, tasks] = await Promise.all([
    db.from('reservations').select('id, property_id, guest_name, check_in_date, check_out_date, adults, children, cot, extra_towels, extra_sheets, cleaner_note, midstay_overrides, left_at, cleaned_at')
      .in('property_id', propertyIds).eq('status', 'confirmed').gte('check_in_date', lookBack),
    db.from('external_blocks').select('id, property_id, channel, start_date, end_date, guest_info, midstay_overrides, left_at, cleaned_at')
      .in('property_id', propertyIds).is('removed_at', null).gte('end_date', from),
    db.from('cleaning_tasks').select('id, property_id, task_date, task_time, note')
      .in('property_id', propertyIds).gte('task_date', from).lt('task_date', to),
  ])
  for (const r of [res, ext, tasks]) if (r.error) throw new Error(r.error.message)

  const stays: StayInput[] = [
    ...(res.data ?? []).map((r): StayInput => ({
      id: r.id, propertyId: r.property_id, start: String(r.check_in_date).slice(0, 10),
      end: r.check_out_date ? String(r.check_out_date).slice(0, 10) : addDays(String(r.check_in_date).slice(0, 10), 1),
      source: 'direct', label: r.guest_name, prep: prepFromReservation(r), midstayOverrides: parseOverrides(r.midstay_overrides),
      leftAt: r.left_at ?? null, cleanedAt: r.cleaned_at ?? null,
    })),
    ...(ext.data ?? []).map((e): StayInput => ({
      id: e.id, propertyId: e.property_id, start: e.start_date, end: e.end_date,
      source: e.channel, label: e.channel, prep: prepFromInfo(e.guest_info), midstayOverrides: parseOverrides(e.midstay_overrides),
      leftAt: e.left_at ?? null, cleanedAt: e.cleaned_at ?? null,
    })),
  ]
  const manual: ManualTaskInput[] = (tasks.data ?? []).map(t => ({
    id: t.id, propertyId: t.property_id, date: t.task_date, time: t.task_time, note: t.note,
  }))
  return { stays, manual }
}
