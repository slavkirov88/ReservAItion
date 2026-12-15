import { NextResponse } from 'next/server'
import { requireTenant } from '@/lib/hub/db'
import { isUuid } from '@/lib/hub/ids'
import { todayInSofia } from '@/lib/hub/dates'
import { loadOwnerYearInput } from '@/lib/hub/finance-store'
import { buildYearPicture } from '@/lib/hub/owner-finance'

/** Месечна финансова картина за собственика: само за имотите, свързани с него. Само за управителя. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  if (!isUuid(id)) return NextResponse.json({ error: 'Невалиден идентификатор' }, { status: 400 })
  const y = Number(new URL(request.url).searchParams.get('year'))
  const year = Number.isInteger(y) && y >= 2020 && y <= 2100 ? y : Number(todayInSofia().slice(0, 4))

  const { data: owner, error: oe } = await ctx.db.from('owners').select('id').eq('id', id).eq('tenant_id', ctx.tenantId).maybeSingle()
  if (oe) return NextResponse.json({ error: oe.message }, { status: 500 })
  if (!owner) return NextResponse.json({ error: 'Собственикът не е намерен' }, { status: 404 })
  const { data: props, error: pe } = await ctx.db.from('properties').select('id, name').eq('tenant_id', ctx.tenantId).eq('owner_id', id).order('name')
  if (pe) return NextResponse.json({ error: pe.message }, { status: 500 })
  const list = (props ?? []) as { id: string; name: string }[]
  if (list.length === 0) return NextResponse.json({ year, empty: true })
  try {
    const input = await loadOwnerYearInput(ctx.db, ctx.tenantId, list, year)
    return NextResponse.json({ ...buildYearPicture(input, year), empty: false })
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Грешка при зареждане' }, { status: 500 })
  }
}
