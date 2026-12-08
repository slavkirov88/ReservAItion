import { NextResponse } from 'next/server'
import { requireTenant } from '@/lib/hub/db'
import { isUuid } from '@/lib/hub/ids'

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  if (!isUuid(id)) return NextResponse.json({ error: 'Невалиден идентификатор' }, { status: 400 })
  // Сезонните цени се трият каскадно (FK ON DELETE CASCADE).
  const { data, error } = await ctx.db.from('price_seasons').delete()
    .eq('id', id).eq('tenant_id', ctx.tenantId).select('id')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!data || data.length === 0) return NextResponse.json({ error: 'Сезонът не е намерен' }, { status: 404 })
  return NextResponse.json({ ok: true })
}
