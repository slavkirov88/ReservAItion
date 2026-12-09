import { NextResponse } from 'next/server'
import { requireTenant } from '@/lib/hub/db'
import { addDays, todayInSofia } from '@/lib/hub/dates'
import { buildCleaningSchedule } from '@/lib/hub/cleaning'
import { loadCleaningInputs } from '@/lib/hub/occupancy-store'
import { alertPropertyId, buildAttention, buildTodayLists, type AlertInput, type LinkInput, type ResInput, type TodayStay } from '@/lib/hub/today'

const ALERT_DAYS = 14
const num = (v: unknown): number | null => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v))

/** Всичко за страница "Днес" с една заявка. Сесиен клиент: RLS пази данните на наемателя. */
export async function GET() {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const now = new Date()
  const today = todayInSofia(now)

  const { data: props, error: pe } = await ctx.db.from('properties').select('id, name').eq('active', true).order('name')
  if (pe) return NextResponse.json({ error: pe.message }, { status: 500 })
  const propertyNames: Record<string, string> = Object.fromEntries((props ?? []).map(p => [p.id, p.name as string]))
  const ids = Object.keys(propertyNames)

  try {
    const [res, links, alerts, inputs] = await Promise.all([
      ctx.db.from('reservations')
        .select('id, guest_name, status, check_in_date, check_out_date, total_amount, paid_amount, hold_expires_at, property_id, created_at')
        .in('status', ['confirmed', 'hold']).not('property_id', 'is', null)
        .gte('check_in_date', addDays(today, -60)),
      ctx.db.from('channel_links').select('channel, last_ok_at, fail_count, last_error, property_id'),
      ctx.db.from('hub_alerts').select('id, alert_key, created_at').like('alert_key', 'conflict:%')
        .gte('created_at', new Date(now.getTime() - ALERT_DAYS * 86_400_000).toISOString()),
      loadCleaningInputs(ctx.db, ids, today, addDays(today, 1)),
    ])
    for (const r of [res, links, alerts]) if (r.error) throw new Error(r.error.message)

    const reservations: ResInput[] = (res.data ?? [])
      .filter(r => propertyNames[r.property_id])
      .map(r => ({
        id: r.id, propertyName: propertyNames[r.property_id], guestName: r.guest_name ?? '', status: r.status,
        checkIn: String(r.check_in_date).slice(0, 10), checkOut: r.check_out_date ? String(r.check_out_date).slice(0, 10) : null,
        totalAmount: num(r.total_amount), paidAmount: num(r.paid_amount), holdExpiresAt: r.hold_expires_at ?? null, createdAt: r.created_at ?? null,
      }))
    const linkInputs: LinkInput[] = (links.data ?? [])
      .filter(l => propertyNames[l.property_id])
      .map(l => ({ propertyName: propertyNames[l.property_id], channel: l.channel, lastOkAt: l.last_ok_at ?? null, failCount: l.fail_count ?? 0, lastError: l.last_error ?? null }))
    const alertInputs: AlertInput[] = (alerts.data ?? []).map(a => {
      const pid = alertPropertyId(a.alert_key)
      return { id: a.id, propertyName: pid ? (propertyNames[pid] ?? null) : null, createdAt: a.created_at }
    })

    const stays: TodayStay[] = inputs.stays.map(s => ({ id: s.id, propertyId: s.propertyId, source: s.source, label: s.label, start: s.start, end: s.end }))
    const jobs = buildCleaningSchedule(inputs.stays, inputs.manual, today, addDays(today, 1))
    const lists = buildTodayLists({ today, stays, jobs, propertyNames })
    const attention = buildAttention({ now, today, reservations, links: linkInputs, alerts: alertInputs })
    return NextResponse.json({ today, propertyCount: ids.length, attention, ...lists })
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Грешка при зареждане' }, { status: 500 })
  }
}
