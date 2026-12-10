import { NextResponse } from 'next/server'
import { requireTenant, serviceDb } from '@/lib/hub/db'
import { isUuid } from '@/lib/hub/ids'
import { APPLIANCE_COLUMNS, applianceFromRow, parseApplianceBody } from '@/lib/hub/appliances'
import { MEDIA_BUCKET } from '@/lib/hub/guest-media'
import { translateTexts } from '@/lib/hub/guest-translate'
import { completeWithHaiku } from '@/lib/hub/guest-translate-server'

/** Промяна: ако английският не е подаден, преводът се прави наново. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  if (!isUuid(id)) return NextResponse.json({ error: 'Невалиден идентификатор' }, { status: 400 })
  let body: unknown
  try { body = await req.json() } catch { return NextResponse.json({ error: 'Невалидно тяло на заявката' }, { status: 400 }) }
  const p = parseApplianceBody(body)
  if (!p.ok) return NextResponse.json({ error: p.error }, { status: 400 })
  const update: Record<string, string> = { name: p.value.name, instructions: p.value.instructions }
  let warning: string | null = null
  if (p.value.nameEn !== undefined || p.value.instructionsEn !== undefined) {
    update.name_en = p.value.nameEn ?? ''
    update.instructions_en = p.value.instructionsEn ?? ''
  } else {
    try {
      const en = await translateTexts({ name: p.value.name, instructions: p.value.instructions }, completeWithHaiku)
      update.name_en = en.name
      update.instructions_en = en.instructions
    } catch { warning = 'Запазено, но преводът не успя' }
  }
  const { data, error } = await ctx.db.from('property_appliances').update(update).eq('id', id).select(APPLIANCE_COLUMNS)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!data?.length) return NextResponse.json({ error: 'Не е намерено' }, { status: 404 })
  return NextResponse.json({ item: applianceFromRow(data[0] as Record<string, unknown>), warning })
}

/** Изтрива уреда заедно със снимките и клиповете му. */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  if (!isUuid(id)) return NextResponse.json({ error: 'Невалиден идентификатор' }, { status: 400 })
  const { data, error } = await ctx.db.from('property_appliances').delete().eq('id', id).select('id')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!data?.length) return NextResponse.json({ error: 'Не е намерено' }, { status: 404 })
  const { data: media } = await ctx.db.from('guest_media').delete().eq('owner_type', 'appliance').eq('owner_id', id).select('storage_path')
  const paths = (media ?? []).map(m => String(m.storage_path))
  if (paths.length) {
    const { error: rmErr } = await serviceDb().storage.from(MEDIA_BUCKET).remove(paths)
    if (rmErr) console.error('[appliances] storage remove failed', rmErr.message)
  }
  return NextResponse.json({ ok: true })
}
