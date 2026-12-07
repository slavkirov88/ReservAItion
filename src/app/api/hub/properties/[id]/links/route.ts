import { NextResponse } from 'next/server'
import { requireTenant } from '@/lib/hub/db'
import { isUuid } from '@/lib/hub/ids'
import { LINK_CHANNELS, parseLinksBody } from '@/lib/hub/links-body'

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  if (!isUuid(id)) return NextResponse.json({ error: 'Невалиден идентификатор' }, { status: 400 })
  const raw = await request.json().catch(() => null)
  // Всички адреси се валидират (SSRF защита) преди каквото и да е записване.
  const parsed = parseLinksBody(raw)
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })

  // Собственост през сесийния клиент (RLS): чужд или несъществуващ имот не се вижда.
  const { data: prop } = await ctx.db.from('properties').select('id').eq('id', id).single()
  if (!prop) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  for (const channel of LINK_CHANNELS) {
    const url = parsed.value[channel]
    if (url === undefined) continue
    const { data: existing, error: readError } = await ctx.db.from('channel_links').select('url').eq('property_id', id).eq('channel', channel).maybeSingle()
    if (readError) return NextResponse.json({ error: readError.message }, { status: 500 })
    // Друг адрес (или изтриване) означава друга обява: старите блокове не трябва да останат.
    const clearBlocks = async () => {
      const { error } = await ctx.db.from('external_blocks').update({ removed_at: new Date().toISOString() })
        .eq('property_id', id).eq('channel', channel).is('removed_at', null)
      return error
    }
    if (url === '') {
      const { error } = await ctx.db.from('channel_links').delete().eq('property_id', id).eq('channel', channel)
      if (error) return NextResponse.json({ error: error.message }, { status: 500 })
      const blocksError = await clearBlocks()
      if (blocksError) return NextResponse.json({ error: blocksError.message }, { status: 500 })
      continue
    }
    if (existing && existing.url !== url) {
      const blocksError = await clearBlocks()
      if (blocksError) return NextResponse.json({ error: blocksError.message }, { status: 500 })
    }
    const { error } = await ctx.db.from('channel_links').upsert(
      { tenant_id: ctx.tenantId, property_id: id, channel, url, fail_count: 0, last_error: null },
      { onConflict: 'property_id,channel' },
    )
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  }
  return NextResponse.json({ ok: true })
}
