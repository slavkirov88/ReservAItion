import { randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'
import { requireTenant, serviceDb } from '@/lib/hub/db'
import { isUuid } from '@/lib/hub/ids'
import { MAX_APPLIANCES } from '@/lib/hub/appliances'
import { MEDIA_BUCKET, mediaPath } from '@/lib/hub/guest-media'

/** Копира уредите (с превода, снимките и клиповете) от друг имот. Тяло: { fromPropertyId }. Добавя след съществуващите. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  let from: unknown
  try { from = (await req.json())?.fromPropertyId } catch { from = undefined }
  if (!isUuid(id) || !isUuid(from) || from === id) return NextResponse.json({ error: 'Избери друг имот' }, { status: 400 })

  const { data: props } = await ctx.db.from('properties').select('id').in('id', [id, from]).eq('tenant_id', ctx.tenantId)
  if ((props ?? []).length !== 2) return NextResponse.json({ error: 'Имотът не е намерен' }, { status: 404 })

  const [{ data: src, error: sErr }, { data: mine }] = await Promise.all([
    ctx.db.from('property_appliances').select('id, name, instructions, name_en, instructions_en').eq('property_id', from).order('position'),
    ctx.db.from('property_appliances').select('position').eq('property_id', id).order('position', { ascending: false }),
  ])
  if (sErr) return NextResponse.json({ error: sErr.message }, { status: 500 })
  if (!src?.length) return NextResponse.json({ error: 'Другият имот няма уреди' }, { status: 404 })
  if ((mine ?? []).length + src.length > MAX_APPLIANCES) return NextResponse.json({ error: `Най-много ${MAX_APPLIANCES} уреда` }, { status: 409 })

  const service = serviceDb()
  let pos = Number(mine?.[0]?.position ?? -1) + 1
  let copied = 0
  let mediaFailed = 0
  for (const a of src) {
    const { data: created, error } = await ctx.db.from('property_appliances').insert({
      tenant_id: ctx.tenantId, property_id: id, name: a.name, instructions: a.instructions,
      name_en: a.name_en, instructions_en: a.instructions_en, position: pos++,
    }).select('id').single()
    if (error || !created) return NextResponse.json({ error: error?.message ?? 'Грешка', copied }, { status: 500 })
    copied++
    const { data: media } = await ctx.db.from('guest_media').select('kind, storage_path, size_bytes, caption, caption_en, position')
      .eq('owner_type', 'appliance').eq('owner_id', a.id).order('position')
    for (const m of media ?? []) {
      const ext = String(m.storage_path).split('.').pop() ?? 'jpg'
      const path = mediaPath(ctx.tenantId, randomUUID(), ext)
      const { error: cpErr } = await service.storage.from(MEDIA_BUCKET).copy(String(m.storage_path), path)
      if (cpErr) { mediaFailed++; continue }
      const { error: insErr } = await ctx.db.from('guest_media').insert({
        tenant_id: ctx.tenantId, owner_type: 'appliance', owner_id: created.id, section: null, kind: m.kind,
        storage_path: path, size_bytes: m.size_bytes, caption: m.caption, caption_en: m.caption_en, position: m.position,
      })
      if (insErr) { mediaFailed++; await service.storage.from(MEDIA_BUCKET).remove([path]) }
    }
  }
  return NextResponse.json({ copied, mediaFailed })
}
