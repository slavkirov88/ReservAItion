import { NextResponse } from 'next/server'
import { requireTenant } from '@/lib/hub/db'
import { todayInSofia } from '@/lib/hub/dates'
import { attachGroupDeposits } from '@/lib/hub/group-deposit'
import { LIST_LIMIT, LIST_SELECT, parseListQuery, sanitizeSearch, toListRow } from '@/lib/hub/reservation-list'

/** Списък на директните резервации (имот, не от чата) със сесиен клиент: RLS пази данните на наемателя. */
export async function GET(request: Request) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const parsed = parseListQuery(new URL(request.url).searchParams)
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })
  const q = parsed.value
  const today = todayInSofia()

  let query = ctx.db.from('reservations').select(LIST_SELECT)
    .eq('tenant_id', ctx.tenantId).not('property_id', 'is', null)
  query = q.status === 'all' ? query.in('status', ['hold', 'confirmed', 'cancelled']) : query.eq('status', q.status)
  if (q.propertyId) query = query.eq('property_id', q.propertyId)
  if (q.period === 'upcoming') query = query.gte('check_out_date', today)
  else if (q.period === 'past') query = query.lt('check_out_date', today)
  const term = sanitizeSearch(q.q)
  if (term) query = query.or(`guest_name.ilike.%${term}%,guest_phone.ilike.%${term}%`)

  const { data, error } = await query.order('check_in_date', { ascending: q.order === 'asc' }).limit(LIST_LIMIT)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ today, reservations: await attachGroupDeposits(ctx.db, (data ?? []).map(r => toListRow(r as Record<string, unknown>))), limit: LIST_LIMIT })
}
