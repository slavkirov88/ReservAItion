import { NextResponse } from 'next/server'
import { requireTenant } from '@/lib/hub/db'
import { sanitizeSearch } from '@/lib/hub/reservation-list'
import { summarizeStays, type StayRow } from '@/lib/crm/guest-stats'

const MAX_LIMIT = 500

/** Списък на гостите с търсене по име, телефон или имейл. Сесиен клиент: RLS пази данните на наемателя. */
export async function GET(request: Request) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const sp = new URL(request.url).searchParams
  const term = sanitizeSearch(sp.get('q') ?? '')
  const asked = Number(sp.get('limit'))
  const LIMIT = Number.isInteger(asked) && asked >= 1 && asked <= MAX_LIMIT ? asked : MAX_LIMIT

  let q = ctx.db.from('guests').select('id, name, phone, email, stage, source, created_at').eq('tenant_id', ctx.tenantId)
  if (term) {
    const digits = term.replace(/\D/g, '')
    q = q.or([`name.ilike.%${term}%`, `email.ilike.%${term}%`, `phone.ilike.%${term}%`, digits.length >= 4 ? `phone_norm.ilike.%${digits}%` : null].filter(Boolean).join(','))
  }
  const { data: guests, error } = await q.order('created_at', { ascending: false }).limit(LIMIT)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  const ids = (guests ?? []).map(g => g.id as string)

  const byGuest = new Map<string, StayRow[]>()
  if (ids.length) {
    const { data: rs, error: e2 } = await ctx.db.from('reservations')
      .select('guest_id, status, check_in_date, check_out_date, paid_amount')
      .eq('tenant_id', ctx.tenantId).in('guest_id', ids).limit(5000)
    if (e2) return NextResponse.json({ error: e2.message }, { status: 500 })
    for (const r of rs ?? []) {
      const k = r.guest_id as string
      byGuest.set(k, [...(byGuest.get(k) ?? []), r as unknown as StayRow])
    }
  }

  const rows = (guests ?? []).map(g => ({ ...g, ...summarizeStays(byGuest.get(g.id as string) ?? []) }))
  rows.sort((a, b) => (b.last ?? '').localeCompare(a.last ?? '') || String(b.created_at).localeCompare(String(a.created_at)))
  return NextResponse.json({ guests: rows, limit: LIMIT })
}
