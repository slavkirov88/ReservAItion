import { NextResponse } from 'next/server'
import { requireTenant } from '@/lib/hub/db'
import { isUuid } from '@/lib/hub/ids'

/** Нов ред на уредите: { ids: string[] }. RLS пази от чужди редове. */
export async function PUT(req: Request) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  let ids: unknown
  try { ids = (await req.json())?.ids } catch { ids = undefined }
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > 100 || !ids.every(isUuid)) return NextResponse.json({ error: 'Невалидно тяло на заявката' }, { status: 400 })
  for (let i = 0; i < ids.length; i++) {
    const { error } = await ctx.db.from('property_appliances').update({ position: i }).eq('id', ids[i])
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  }
  return NextResponse.json({ ok: true })
}
