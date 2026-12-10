import { NextResponse } from 'next/server'
import { requireTenant } from '@/lib/hub/db'
import { addDays, nightsBetween, todayInSofia } from '@/lib/hub/dates'
import { isRealDate } from '@/lib/hub/expense-body'
import { isUuid } from '@/lib/hub/ids'
import { buildCsv, summarize, type ExpenseDetailRow, type FinanceInput } from '@/lib/hub/finance'

const MAX_RANGE_DAYS = 800
/** Престоят е най-много 365 нощувки, но запазваме запас за външни блокове. */
const LOOKBACK_DAYS = 60

const numOrNull = (v: unknown): number | null => (v == null ? null : Number(v))

export async function GET(request: Request) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const url = new URL(request.url)
  const year = todayInSofia().slice(0, 4)
  const from = url.searchParams.get('from') || `${year}-01-01`
  const to = url.searchParams.get('to') || `${Number(year) + 1}-01-01`
  const format = url.searchParams.get('format') || 'json'
  if (!isRealDate(from)) return NextResponse.json({ error: 'Невалидна дата "from" (YYYY-MM-DD)' }, { status: 400 })
  if (!isRealDate(to)) return NextResponse.json({ error: 'Невалидна дата "to" (YYYY-MM-DD)' }, { status: 400 })
  if (to <= from) return NextResponse.json({ error: 'Крайната дата трябва да е след началната' }, { status: 400 })
  if (nightsBetween(from, to) > MAX_RANGE_DAYS) {
    return NextResponse.json({ error: `Периодът не може да е над ${MAX_RANGE_DAYS} дни` }, { status: 400 })
  }
  if (format !== 'json' && format !== 'csv') return NextResponse.json({ error: 'Невалиден формат (json или csv)' }, { status: 400 })

  const { data: props, error: pErr } = await ctx.db.from('properties').select('id, name, management_fee_pct, booking_commission_pct')
    .eq('tenant_id', ctx.tenantId).eq('active', true).order('name')
  if (pErr) return NextResponse.json({ error: pErr.message }, { status: 500 })
  const allProperties = (props ?? []).map(p => ({ id: String(p.id), name: String(p.name), feePct: numOrNull(p.management_fee_pct), bookingPct: numOrNull(p.booking_commission_pct) }))
  // по желание: ?properties=id1,id2 ограничава отчета до избрани имоти (само на този наемател)
  const requested = (url.searchParams.get('properties') || '').split(',').map(s => s.trim()).filter(Boolean)
  if (requested.some(id => !isUuid(id)) || requested.length > 100) {
    return NextResponse.json({ error: 'Невалиден списък с имоти' }, { status: 400 })
  }
  const properties = requested.length > 0 ? allProperties.filter(p => requested.includes(p.id)) : allProperties
  if (requested.length > 0 && properties.length === 0) {
    return NextResponse.json({ error: 'Не са намерени избраните имоти' }, { status: 404 })
  }
  const ids = properties.map(p => p.id)

  const empty = { data: [] as Record<string, unknown>[], error: null }
  // Приходът е по дата на настаняване, но нощувките се режат по периода: зареждаме всичко, което застъпва периода.
  const lookFrom = addDays(from, -LOOKBACK_DAYS)
  const [resR, blkR, expR] = ids.length === 0 ? [empty, empty, empty] : await Promise.all([
    ctx.db.from('reservations')
      .select('property_id, status, check_in_date, check_out_date, total_amount, paid_amount')
      .eq('tenant_id', ctx.tenantId).in('property_id', ids).in('status', ['confirmed', 'hold'])
      .lt('check_in_date', to).gt('check_out_date', lookFrom),
    ctx.db.from('external_blocks')
      .select('property_id, channel, start_date, end_date, total_amount, paid_amount, removed_at')
      .eq('tenant_id', ctx.tenantId).in('property_id', ids).is('removed_at', null)
      .lt('start_date', to).gt('end_date', lookFrom),
    ctx.db.from('property_expenses')
      .select('property_id, expense_date, category, amount, note')
      .eq('tenant_id', ctx.tenantId).in('property_id', ids)
      .gte('expense_date', from).lt('expense_date', to)
      .order('expense_date', { ascending: true }),
  ])
  const failed = resR.error || blkR.error || expR.error
  if (failed) return NextResponse.json({ error: failed.message }, { status: 500 })

  const input: FinanceInput = {
    from, to, properties,
    reservations: (resR.data ?? []).map(r => ({
      propertyId: String(r.property_id), status: String(r.status),
      checkIn: String(r.check_in_date), checkOut: String(r.check_out_date),
      totalAmount: numOrNull(r.total_amount), paidAmount: numOrNull(r.paid_amount),
    })),
    blocks: (blkR.data ?? []).map(b => ({
      propertyId: String(b.property_id), channel: String(b.channel),
      startDate: String(b.start_date), endDate: String(b.end_date),
      totalAmount: numOrNull(b.total_amount), paidAmount: numOrNull(b.paid_amount),
      removed: b.removed_at != null,
    })),
    expenses: (expR.data ?? []).map(e => ({
      propertyId: String(e.property_id), date: String(e.expense_date),
      category: String(e.category), amount: Number(e.amount),
    })),
  }
  const summary = summarize(input)

  if (format === 'csv') {
    const names = new Map(properties.map(p => [p.id, p.name]))
    const details: ExpenseDetailRow[] = (expR.data ?? []).map(e => ({
      propertyName: names.get(String(e.property_id)) ?? '',
      date: String(e.expense_date), category: String(e.category),
      amount: Number(e.amount), note: e.note == null ? '' : String(e.note),
    }))
    return new Response(buildCsv(summary, details), {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="report-${from}-${to}.csv"`,
        'Cache-Control': 'no-store',
      },
    })
  }
  return NextResponse.json(summary, { headers: { 'Cache-Control': 'no-store' } })
}
