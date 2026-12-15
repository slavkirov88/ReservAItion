import { NextResponse } from 'next/server'
import { requireTenant } from '@/lib/hub/db'
import { isUuid } from '@/lib/hub/ids'

/** Маха допълнителен период. Първият период се маха с изтриване на целия сезон. */
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string; pid: string }> }) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id, pid } = await params
  if (!isUuid(id) || !isUuid(pid)) return NextResponse.json({ error: 'Невалиден идентификатор' }, { status: 400 })
  const { data, error } = await ctx.db.from('price_season_periods').delete()
    .eq('id', pid).eq('season_id', id).eq('tenant_id', ctx.tenantId).select('id')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!data || data.length === 0) return NextResponse.json({ error: 'Периодът не е намерен' }, { status: 404 })
  return NextResponse.json({ ok: true })
}
