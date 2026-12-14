import { NextResponse } from 'next/server'
import { requireTenant } from '@/lib/hub/db'
import { isUuid } from '@/lib/hub/ids'
import { todayInSofia, addDays } from '@/lib/hub/dates'
import { applyMidstayAction, midstayItems, parseOverrides, type MidstayAction } from '@/lib/hub/midstay'

const DAY = /^\d{4}-\d{2}-\d{2}$/

async function load(id: string) {
  const ctx = await requireTenant()
  if (!ctx) return { err: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) } as const
  if (!isUuid(id)) return { err: NextResponse.json({ error: 'Невалиден идентификатор' }, { status: 400 }) } as const
  const { data: r, error } = await ctx.db.from('reservations').select('id, status, check_in_date, check_out_date, midstay_overrides').eq('id', id).maybeSingle()
  if (error) return { err: NextResponse.json({ error: error.message }, { status: 500 }) } as const
  if (!r) return { err: NextResponse.json({ error: 'Резервацията не е намерена' }, { status: 404 }) } as const
  return { ctx, r } as const
}

const bounds = (checkIn: string, today: string) => ({ minDate: [addDays(today, 1), addDays(checkIn, 1)].sort().pop() as string })

/** Междинните почиствания на резервацията: кога са и кои са променени. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const l = await load(id)
  if ('err' in l) return l.err
  const start = String(l.r.check_in_date).slice(0, 10)
  const end = l.r.check_out_date ? String(l.r.check_out_date).slice(0, 10) : start
  const today = todayInSofia()
  const active = l.r.status === 'confirmed' && today <= end
  const items = active ? midstayItems(start, end, parseOverrides(l.r.midstay_overrides)).filter(i => (i.date ?? i.planned) > today) : []
  return NextResponse.json({ items, ...bounds(start, today), maxDate: addDays(end, -1) })
}

/** Откажи, премести или върни междинно почистване. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const l = await load(id)
  if ('err' in l) return l.err
  const start = String(l.r.check_in_date).slice(0, 10)
  const end = l.r.check_out_date ? String(l.r.check_out_date).slice(0, 10) : start
  const today = todayInSofia()
  if (l.r.status !== 'confirmed' || today > end) return NextResponse.json({ error: 'inactive' }, { status: 409 })

  const b = await req.json().catch(() => null) as { planned?: unknown; action?: unknown; to?: unknown } | null
  let action: MidstayAction | null = null
  if (b && typeof b.planned === 'string' && DAY.test(b.planned)) {
    if (b.action === 'skip' || b.action === 'reset') action = { planned: b.planned, action: b.action }
    else if (b.action === 'move' && typeof b.to === 'string') action = { planned: b.planned, action: 'move', to: b.to }
  }
  if (!action) return NextResponse.json({ error: 'invalid' }, { status: 400 })

  const r = applyMidstayAction(start, end, parseOverrides(l.r.midstay_overrides), action, today)
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: 409 })
  const { error } = await l.ctx.db.from('reservations').update({ midstay_overrides: r.overrides }).eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true, overrides: r.overrides })
}
