import { NextResponse } from 'next/server'
import { requireTenant, serviceDb } from '@/lib/hub/db'
import { isUuid } from '@/lib/hub/ids'
import { kindFromPath, parseMediaCreate, pathBelongsTo } from '@/lib/hub/guest-media'
import { MEDIA_COLUMNS, ownerBelongs, signMedia } from '@/lib/hub/guest-media-store'
import { translateTexts } from '@/lib/hub/guest-translate'
import { completeWithHaiku } from '@/lib/hub/guest-translate-server'

/** Медията на имот или уред (?ownerType=property|appliance&ownerId=...), с подписани линкове за миниатюрите. */
export async function GET(req: Request) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const u = new URL(req.url)
  const ownerType = u.searchParams.get('ownerType')
  const ownerId = u.searchParams.get('ownerId')
  if ((ownerType !== 'property' && ownerType !== 'appliance' && ownerType !== 'place') || !isUuid(ownerId)) return NextResponse.json({ error: 'Невалидни параметри' }, { status: 400 })
  const { data, error } = await ctx.db.from('guest_media').select(MEDIA_COLUMNS).eq('owner_type', ownerType).eq('owner_id', ownerId).order('position')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  try {
    const items = await signMedia(serviceDb(), (data ?? []) as Record<string, unknown>[])
    return NextResponse.json({ items })
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Грешка' }, { status: 500 })
  }
}

/** Записва качения файл. */
export async function POST(req: Request) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  let body: unknown
  try { body = await req.json() } catch { return NextResponse.json({ error: 'Невалидно тяло на заявката' }, { status: 400 }) }
  const p = parseMediaCreate(body)
  if (!p.ok) return NextResponse.json({ error: p.error }, { status: 400 })
  const v = p.value
  const kind = kindFromPath(v.path)
  if (!kind || !pathBelongsTo(v.path, ctx.tenantId)) return NextResponse.json({ error: 'Невалиден файл' }, { status: 400 })
  if (!(await ownerBelongs(ctx, v.ownerType, v.ownerId))) return NextResponse.json({ error: 'Не е намерено' }, { status: 404 })

  // Файлът трябва наистина да е качен.
  const service = serviceDb()
  const { error: exErr } = await service.storage.from('guest-media').createSignedUrl(v.path, 60)
  if (exErr) return NextResponse.json({ error: 'Файлът не е качен' }, { status: 400 })

  const { data: last } = await ctx.db.from('guest_media').select('position').eq('owner_type', v.ownerType).eq('owner_id', v.ownerId)
    .order('position', { ascending: false }).limit(1).maybeSingle()
  let captionEn = ''
  let warning: string | null = null
  if (v.caption) {
    try { captionEn = (await translateTexts({ caption: v.caption }, completeWithHaiku)).caption } catch { warning = 'Надписът е запазен, но преводът не успя' }
  }
  const { data, error } = await ctx.db.from('guest_media').insert({
    tenant_id: ctx.tenantId, owner_type: v.ownerType, owner_id: v.ownerId, section: v.section, kind,
    storage_path: v.path, size_bytes: v.size, caption: v.caption, caption_en: captionEn, position: Number(last?.position ?? -1) + 1,
  }).select('id').single()
  if (error) {
    await service.storage.from('guest-media').remove([v.path])
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
  return NextResponse.json({ id: data.id, warning })
}
