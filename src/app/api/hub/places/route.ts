import { NextResponse } from 'next/server'
import { requireTenant } from '@/lib/hub/db'
import { isUuid } from '@/lib/hub/ids'
import { MAX_PLACES, PLACE_COLUMNS, normCity, parsePlaceCreate, placeFromRow } from '@/lib/hub/places'
import { translateTexts } from '@/lib/hub/guest-translate'
import { completeWithHaiku } from '@/lib/hub/guest-translate-server'

/** Местата за град (?city=) или само за имот (?propertyId=). Без параметри: списък с градовете от имотите. */
export async function GET(req: Request) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const u = new URL(req.url)
  const city = normCity(u.searchParams.get('city'))
  const propertyId = u.searchParams.get('propertyId')
  if (!city && !propertyId) {
    const { data, error } = await ctx.db.from('properties').select('city')
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    const names = new Map<string, string>()
    for (const r of data ?? []) {
      const raw = String(r.city ?? '').trim()
      if (raw && !names.has(normCity(raw))) names.set(normCity(raw), raw)
    }
    return NextResponse.json({ cities: [...names.entries()].map(([key, label]) => ({ key, label })).sort((a, b) => a.label.localeCompare(b.label, 'bg')) })
  }
  let q = ctx.db.from('area_places').select(PLACE_COLUMNS).order('position')
  if (propertyId) {
    if (!isUuid(propertyId)) return NextResponse.json({ error: 'Невалиден идентификатор' }, { status: 400 })
    q = q.eq('property_id', propertyId)
  } else q = q.eq('city', city)
  const { data, error } = await q
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ items: (data ?? []).map(r => placeFromRow(r as Record<string, unknown>)) })
}

/** Ново място; името и описанието се превеждат. */
export async function POST(req: Request) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  let body: unknown
  try { body = await req.json() } catch { return NextResponse.json({ error: 'Невалидно тяло на заявката' }, { status: 400 }) }
  const p = parsePlaceCreate(body)
  if (!p.ok) return NextResponse.json({ error: p.error }, { status: 400 })
  const v = p.value
  if (v.propertyId) {
    const { data: prop } = await ctx.db.from('properties').select('id').eq('id', v.propertyId).eq('tenant_id', ctx.tenantId).maybeSingle()
    if (!prop) return NextResponse.json({ error: 'Имотът не е намерен' }, { status: 404 })
  }
  let q = ctx.db.from('area_places').select('position').order('position', { ascending: false })
  q = v.propertyId ? q.eq('property_id', v.propertyId) : q.eq('city', v.city as string)
  const { data: existing } = await q
  if ((existing ?? []).length >= MAX_PLACES) return NextResponse.json({ error: `Най-много ${MAX_PLACES} места` }, { status: 409 })

  let en = { name: '', description: '' }
  let warning: string | null = null
  try { en = await translateTexts({ name: v.name, description: v.description }, completeWithHaiku) } catch { warning = 'Мястото е запазено, но преводът не успя' }
  const { data, error } = await ctx.db.from('area_places').insert({
    tenant_id: ctx.tenantId, city: v.city, property_id: v.propertyId, category: v.category, name: v.name, description: v.description,
    name_en: en.name, description_en: en.description, map_url: v.mapUrl, position: Number(existing?.[0]?.position ?? -1) + 1,
  }).select(PLACE_COLUMNS).single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ item: placeFromRow(data as Record<string, unknown>), warning })
}
