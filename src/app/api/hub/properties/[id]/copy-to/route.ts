import { NextResponse } from 'next/server'
import { requireTenant, serviceDb } from '@/lib/hub/db'
import { isUuid } from '@/lib/hub/ids'
import { parseCopyBody } from '@/lib/hub/copy-content'
import { copyAppliances, copyPlaces, copyPrices, copySharedMedia, copyTexts } from '@/lib/hub/copy-content-store'

export const maxDuration = 60

/**
 * Копира от този имот към други (например всички в една група): текстове, уреди, снимки за пристигане и паркинг,
 * „Наоколо“ за имота и цени. Входът и Wi-Fi никога не се копират. Тяло: { targetIds, parts }.
 * Отговор: по един ред за всеки целеви имот с грешките, ако има такива.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  if (!isUuid(id)) return NextResponse.json({ error: 'Невалиден идентификатор' }, { status: 400 })
  let raw: unknown
  try { raw = await request.json() } catch { return NextResponse.json({ error: 'Невалиден JSON' }, { status: 400 }) }
  const parsed = parseCopyBody(raw, id)
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })
  const { targetIds, parts } = parsed.value

  const { data: props, error } = await ctx.db.from('properties').select('id, name').in('id', [id, ...targetIds]).eq('tenant_id', ctx.tenantId)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if ((props ?? []).length !== targetIds.length + 1) return NextResponse.json({ error: 'Някой от имотите не е намерен' }, { status: 404 })
  const names = new Map((props ?? []).map(p => [String(p.id), String(p.name)]))

  const c = { db: ctx.db, service: serviceDb(), tenantId: ctx.tenantId }
  const results: { id: string; name: string; errors: string[] }[] = []
  for (const to of targetIds) {
    const errors: string[] = []
    const run = async (label: string, fn: () => Promise<string>) => {
      try { const e = await fn(); if (e) errors.push(`${label}: ${e}`) } catch (e) { errors.push(`${label}: ${e instanceof Error ? e.message : 'грешка'}`) }
    }
    if (parts.texts) await run('Текстове', () => copyTexts(c, id, to))
    if (parts.media) await run('Снимки', () => copySharedMedia(c, id, to))
    if (parts.appliances) await run('Уреди', () => copyAppliances(c, id, to))
    if (parts.places) await run('Наоколо', () => copyPlaces(c, id, to))
    if (parts.prices) await run('Цени', () => copyPrices(c, id, to))
    results.push({ id: to, name: names.get(to) ?? '', errors })
  }
  return NextResponse.json({ results })
}
