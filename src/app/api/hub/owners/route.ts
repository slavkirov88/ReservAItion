import { NextResponse } from 'next/server'
import { requireTenant } from '@/lib/hub/db'
import { sanitizeSearch } from '@/lib/hub/reservation-list'
import { OWNER_STAGES, ownerColumns, parseOwnerCreate } from '@/lib/crm/owner-body'

const COLS = 'id, name, phone, email, company, stage, source, property_type, location, properties_count, stage_changed_at, created_at'

/** Списък на собствениците с броячи по етап. Сесиен клиент: RLS пази данните на наемателя. */
export async function GET(request: Request) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const sp = new URL(request.url).searchParams
  const term = sanitizeSearch(sp.get('q') ?? '')
  const stage = sp.get('stage') ?? ''

  const { data: all, error: e1 } = await ctx.db.from('owners').select('stage').eq('tenant_id', ctx.tenantId).limit(5000)
  if (e1) return NextResponse.json({ error: e1.message }, { status: 500 })
  const counts: Record<string, number> = Object.fromEntries(OWNER_STAGES.map(s => [s, 0]))
  for (const r of all ?? []) counts[String(r.stage)] = (counts[String(r.stage)] ?? 0) + 1

  let q = ctx.db.from('owners').select(COLS).eq('tenant_id', ctx.tenantId)
  if ((OWNER_STAGES as readonly string[]).includes(stage)) q = q.eq('stage', stage)
  if (term) {
    const digits = term.replace(/\D/g, '')
    q = q.or([`name.ilike.%${term}%`, `email.ilike.%${term}%`, `company.ilike.%${term}%`, `location.ilike.%${term}%`, `phone.ilike.%${term}%`, digits.length >= 4 ? `phone_norm.ilike.%${digits}%` : null].filter(Boolean).join(','))
  }
  const { data, error } = await q.order('stage_changed_at', { ascending: false }).limit(500)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ owners: data ?? [], counts })
}

/** Нов собственик на ръка. Дублиран телефон връща 409 с id на съществуващия. */
export async function POST(request: Request) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  let raw: unknown
  try { raw = await request.json() } catch { return NextResponse.json({ error: 'Невалиден JSON' }, { status: 400 }) }
  const parsed = parseOwnerCreate(raw)
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })
  const now = new Date().toISOString()
  const cols = ownerColumns(parsed.value, now)
  const { data, error } = await ctx.db.from('owners').insert({
    ...cols, tenant_id: ctx.tenantId, source: 'manual',
    notes: parsed.value.note ? [{ at: now.slice(0, 10), text: parsed.value.note }] : [],
  }).select('id').single()
  if (error?.code === '23505') {
    const { data: dup } = await ctx.db.from('owners').select('id').eq('tenant_id', ctx.tenantId).eq('phone_norm', cols.phone_norm as string).maybeSingle()
    return NextResponse.json({ error: 'Собственик с този телефон вече има', id: (dup as { id: string } | null)?.id ?? null }, { status: 409 })
  }
  if (error || !data) return NextResponse.json({ error: error?.message ?? 'Неуспешен запис' }, { status: 500 })
  return NextResponse.json({ id: (data as { id: string }).id }, { status: 201 })
}
