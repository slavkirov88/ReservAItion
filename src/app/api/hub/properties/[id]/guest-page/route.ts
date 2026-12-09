import { NextResponse } from 'next/server'
import { z } from 'zod'
import { requireTenant } from '@/lib/hub/db'
import { isUuid } from '@/lib/hub/ids'
import { contentFromDb, parseGuestContent } from '@/lib/hub/guest-page-content'
import { translateContent } from '@/lib/hub/guest-translate'
import { completeWithHaiku } from '@/lib/hub/guest-translate-server'

async function ownProperty(ctx: NonNullable<Awaited<ReturnType<typeof requireTenant>>>, id: string) {
  const { data, error } = await ctx.db.from('properties').select('id').eq('id', id).eq('tenant_id', ctx.tenantId).maybeSingle()
  return { found: !!data, error }
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  if (!isUuid(id)) return NextResponse.json({ error: 'Невалиден идентификатор' }, { status: 400 })
  const own = await ownProperty(ctx, id)
  if (own.error) return NextResponse.json({ error: own.error.message }, { status: 500 })
  if (!own.found) return NextResponse.json({ error: 'Имотът не е намерен' }, { status: 404 })
  const { data, error } = await ctx.db.from('property_guest_pages').select('content, content_en').eq('property_id', id).eq('tenant_id', ctx.tenantId).maybeSingle()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ content: contentFromDb(data?.content), contentEn: contentFromDb(data?.content_en) })
}

const body = z.object({ content: z.unknown(), contentEn: z.unknown().optional() })

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  if (!isUuid(id)) return NextResponse.json({ error: 'Невалиден идентификатор' }, { status: 400 })
  const raw = await request.json().catch(() => null)
  const b = body.safeParse(raw)
  if (!b.success) return NextResponse.json({ error: 'Невалидно тяло на заявката' }, { status: 400 })
  const bg = parseGuestContent(b.data.content)
  if (!bg.ok) return NextResponse.json({ error: bg.error }, { status: 400 })
  const edited = b.data.contentEn === undefined ? null : parseGuestContent(b.data.contentEn)
  if (edited && !edited.ok) return NextResponse.json({ error: edited.error }, { status: 400 })

  const own = await ownProperty(ctx, id)
  if (own.error) return NextResponse.json({ error: own.error.message }, { status: 500 })
  if (!own.found) return NextResponse.json({ error: 'Имотът не е намерен' }, { status: 404 })

  // Ръчно поправеният превод се пази; иначе превеждаме българския. Грешка в превода не пречи на запазването.
  let en = edited?.ok ? edited.value : null
  let warning: string | null = null
  if (!en) {
    try { en = await translateContent(bg.value, completeWithHaiku) } catch (e) {
      warning = `Запазено, но преводът на английски не успя (${e instanceof Error ? e.message : 'грешка'}). Опитай пак или го попълни ръчно.`
      const { data } = await ctx.db.from('property_guest_pages').select('content_en').eq('property_id', id).eq('tenant_id', ctx.tenantId).maybeSingle()
      en = contentFromDb(data?.content_en)
    }
  }
  const { error } = await ctx.db.from('property_guest_pages').upsert(
    { tenant_id: ctx.tenantId, property_id: id, content: bg.value, content_en: en, updated_at: new Date().toISOString() },
    { onConflict: 'property_id' },
  )
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true, content: bg.value, contentEn: en, warning })
}
