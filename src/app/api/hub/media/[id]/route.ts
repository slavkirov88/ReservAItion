import { NextResponse } from 'next/server'
import { requireTenant, serviceDb } from '@/lib/hub/db'
import { isUuid } from '@/lib/hub/ids'
import { MEDIA_BUCKET, parseMediaPatch } from '@/lib/hub/guest-media'
import { translateTexts } from '@/lib/hub/guest-translate'
import { completeWithHaiku } from '@/lib/hub/guest-translate-server'

/** Надпис: при промяна на българския преводът се прави наново, освен ако не е подаден английски. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  if (!isUuid(id)) return NextResponse.json({ error: 'Невалиден идентификатор' }, { status: 400 })
  let body: unknown
  try { body = await req.json() } catch { return NextResponse.json({ error: 'Невалидно тяло на заявката' }, { status: 400 }) }
  const p = parseMediaPatch(body)
  if (!p.ok) return NextResponse.json({ error: p.error }, { status: 400 })
  const update: Record<string, string> = {}
  let warning: string | null = null
  if (p.value.caption !== undefined) {
    update.caption = p.value.caption
    if (p.value.captionEn === undefined) {
      if (!p.value.caption) update.caption_en = ''
      else {
        try { update.caption_en = (await translateTexts({ caption: p.value.caption }, completeWithHaiku)).caption } catch { warning = 'Надписът е запазен, но преводът не успя' }
      }
    }
  }
  if (p.value.captionEn !== undefined) update.caption_en = p.value.captionEn
  const { data, error } = await ctx.db.from('guest_media').update(update).eq('id', id).select('caption, caption_en')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!data?.length) return NextResponse.json({ error: 'Не е намерено' }, { status: 404 })
  return NextResponse.json({ caption: data[0].caption, captionEn: data[0].caption_en, warning })
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  if (!isUuid(id)) return NextResponse.json({ error: 'Невалиден идентификатор' }, { status: 400 })
  const { data, error } = await ctx.db.from('guest_media').delete().eq('id', id).select('storage_path')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!data?.length) return NextResponse.json({ error: 'Не е намерено' }, { status: 404 })
  const { error: rmErr } = await serviceDb().storage.from(MEDIA_BUCKET).remove([String(data[0].storage_path)])
  if (rmErr) console.error('[media] storage remove failed', data[0].storage_path, rmErr.message)
  return NextResponse.json({ ok: true })
}
