import { NextResponse } from 'next/server'
import { requireTenant, serviceDb } from '@/lib/hub/db'
import { isUuid } from '@/lib/hub/ids'
import { PLACE_COLUMNS, parsePlaceBody, placeFromRow } from '@/lib/hub/places'
import { MEDIA_BUCKET } from '@/lib/hub/guest-media'
import { translateTexts } from '@/lib/hub/guest-translate'
import { completeWithHaiku } from '@/lib/hub/guest-translate-server'

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  if (!isUuid(id)) return NextResponse.json({ error: 'Невалиден идентификатор' }, { status: 400 })
  let body: unknown
  try { body = await req.json() } catch { return NextResponse.json({ error: 'Невалидно тяло на заявката' }, { status: 400 }) }
  const p = parsePlaceBody(body)
  if (!p.ok) return NextResponse.json({ error: p.error }, { status: 400 })
  const v = p.value
  const update: Record<string, string> = { category: v.category, name: v.name, description: v.description, map_url: v.mapUrl }
  let warning: string | null = null
  if (v.nameEn !== undefined || v.descriptionEn !== undefined) {
    update.name_en = v.nameEn ?? ''
    update.description_en = v.descriptionEn ?? ''
  } else {
    try {
      const en = await translateTexts({ name: v.name, description: v.description }, completeWithHaiku)
      update.name_en = en.name
      update.description_en = en.description
    } catch { warning = 'Запазено, но преводът не успя' }
  }
  const { data, error } = await ctx.db.from('area_places').update(update).eq('id', id).select(PLACE_COLUMNS)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!data?.length) return NextResponse.json({ error: 'Не е намерено' }, { status: 404 })
  return NextResponse.json({ item: placeFromRow(data[0] as Record<string, unknown>), warning })
}

/** Изтрива мястото заедно със снимките му. */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  if (!isUuid(id)) return NextResponse.json({ error: 'Невалиден идентификатор' }, { status: 400 })
  const { data, error } = await ctx.db.from('area_places').delete().eq('id', id).select('id')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!data?.length) return NextResponse.json({ error: 'Не е намерено' }, { status: 404 })
  const { data: media } = await ctx.db.from('guest_media').delete().eq('owner_type', 'place').eq('owner_id', id).select('storage_path')
  const paths = (media ?? []).map(m => String(m.storage_path))
  if (paths.length) {
    const { error: rmErr } = await serviceDb().storage.from(MEDIA_BUCKET).remove(paths)
    if (rmErr) console.error('[places] storage remove failed', rmErr.message)
  }
  return NextResponse.json({ ok: true })
}
