import { NextResponse } from 'next/server'
import { requireTenant } from '@/lib/hub/db'
import { addDays, fromMs, toMs, todayInSofia } from '@/lib/hub/dates'
import { loadOccupancy } from '@/lib/hub/occupancy-store'

export async function GET(request: Request) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const url = new URL(request.url)
  const from = url.searchParams.get('from') || todayInSofia()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || fromMs(toMs(from)) !== from) {
    return NextResponse.json({ error: 'Невалидна дата "from" (YYYY-MM-DD)' }, { status: 400 })
  }
  const rawDays = Number(url.searchParams.get('days') || 42)
  const days = Math.min(Math.max(Number.isFinite(rawDays) ? Math.floor(rawDays) : 42, 1), 120)

  const { data: properties, error } = await ctx.db.from('properties').select('id, name, group_label, city, building').eq('active', true).order('name')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  const end = addDays(from, days)
  const items: Record<string, unknown> = {}
  try {
    for (const p of properties ?? []) items[p.id] = (await loadOccupancy(ctx.db, p.id, from)).filter(i => i.start < end)
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Грешка при зареждане' }, { status: 500 })
  }
  return NextResponse.json({ from, days, properties, items })
}
