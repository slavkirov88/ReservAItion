import { randomUUID } from 'node:crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import { contentFromDb } from './guest-page-content'
import { MEDIA_BUCKET, mediaPath } from './guest-media'
import { MAX_APPLIANCES } from './appliances'
import { MAX_PLACES } from './places'
import { SHARED_MEDIA_SECTIONS, mergeGuestContent } from './copy-content'

export interface Ctx { db: SupabaseClient; service: SupabaseClient; tenantId: string }
type OwnerType = 'property' | 'appliance' | 'place'

const norm = (s: unknown) => String(s ?? '').trim().toLocaleLowerCase('bg')

/** Копира файловете на един собственик (имот, уред или място) към друг. Връща колко са копирани и колко не. */
async function copyMediaRows(c: Ctx, ownerType: OwnerType, fromId: string, toId: string, section: string | null): Promise<{ copied: number; failed: number }> {
  let q = c.db.from('guest_media').select('kind, storage_path, size_bytes, caption, caption_en, position').eq('owner_type', ownerType).eq('owner_id', fromId).order('position')
  q = section ? q.eq('section', section) : q
  const { data: rows } = await q
  let copied = 0
  let failed = 0
  for (const m of rows ?? []) {
    const ext = String(m.storage_path).split('.').pop() ?? 'jpg'
    const path = mediaPath(c.tenantId, randomUUID(), ext)
    const { error: cp } = await c.service.storage.from(MEDIA_BUCKET).copy(String(m.storage_path), path)
    if (cp) { failed++; continue }
    const { error: ins } = await c.db.from('guest_media').insert({
      tenant_id: c.tenantId, owner_type: ownerType, owner_id: toId, section, kind: m.kind, storage_path: path,
      size_bytes: m.size_bytes, caption: m.caption, caption_en: m.caption_en, position: m.position,
    })
    if (ins) { failed++; await c.service.storage.from(MEDIA_BUCKET).remove([path]) } else copied++
  }
  return { copied, failed }
}

/** Адрес, паркинг, правила, въпроси и превод. Входът и Wi-Fi на целевия апартамент не се пипат. */
export async function copyTexts(c: Ctx, from: string, to: string): Promise<string> {
  const { data: src } = await c.db.from('property_guest_pages').select('content, content_en').eq('property_id', from).eq('tenant_id', c.tenantId).maybeSingle()
  if (!src) return 'Източникът няма текстове'
  const { data: tgt } = await c.db.from('property_guest_pages').select('content, content_en').eq('property_id', to).eq('tenant_id', c.tenantId).maybeSingle()
  const { error } = await c.db.from('property_guest_pages').upsert({
    tenant_id: c.tenantId, property_id: to, updated_at: new Date().toISOString(),
    content: mergeGuestContent(contentFromDb(src.content), contentFromDb(tgt?.content)),
    content_en: mergeGuestContent(contentFromDb(src.content_en), contentFromDb(tgt?.content_en)),
  }, { onConflict: 'property_id' })
  return error ? error.message : ''
}

/** Снимки и клипове за пристигане и паркинг. Заменя тези на целевия апартамент в същите раздели. */
export async function copySharedMedia(c: Ctx, from: string, to: string): Promise<string> {
  let failed = 0
  for (const section of SHARED_MEDIA_SECTIONS) {
    const { data: old } = await c.db.from('guest_media').select('id, storage_path').eq('owner_type', 'property').eq('owner_id', to).eq('section', section)
    if (old?.length) {
      await c.db.from('guest_media').delete().in('id', old.map(o => o.id))
      await c.service.storage.from(MEDIA_BUCKET).remove(old.map(o => String(o.storage_path)))
    }
    failed += (await copyMediaRows(c, 'property', from, to, section)).failed
  }
  return failed ? `${failed} файла не се копираха` : ''
}

/** Уредите, чието име още го няма при целевия апартамент (с превода, снимките и клиповете). */
export async function copyAppliances(c: Ctx, from: string, to: string): Promise<string> {
  const [{ data: src }, { data: mine }] = await Promise.all([
    c.db.from('property_appliances').select('id, name, instructions, name_en, instructions_en').eq('property_id', from).eq('tenant_id', c.tenantId).order('position'),
    c.db.from('property_appliances').select('name, position').eq('property_id', to).eq('tenant_id', c.tenantId).order('position', { ascending: false }),
  ])
  if (!src?.length) return 'Източникът няма уреди'
  const have = new Set((mine ?? []).map(m => norm(m.name)))
  const fresh = src.filter(a => !have.has(norm(a.name)))
  if ((mine ?? []).length + fresh.length > MAX_APPLIANCES) return `Най-много ${MAX_APPLIANCES} уреда`
  let pos = Number(mine?.[0]?.position ?? -1) + 1
  let failed = 0
  for (const a of fresh) {
    const { data: created, error } = await c.db.from('property_appliances').insert({
      tenant_id: c.tenantId, property_id: to, name: a.name, instructions: a.instructions, name_en: a.name_en, instructions_en: a.instructions_en, position: pos++,
    }).select('id').single()
    if (error || !created) return error?.message ?? 'Грешка при уред'
    failed += (await copyMediaRows(c, 'appliance', a.id, created.id, null)).failed
  }
  return failed ? `${failed} файла на уреди не се копираха` : ''
}

/** „Наоколо“ само за този имот: местата, чието име още го няма при целевия. Местата за целия град не се пипат. */
export async function copyPlaces(c: Ctx, from: string, to: string): Promise<string> {
  const [{ data: src }, { data: mine }] = await Promise.all([
    c.db.from('area_places').select('id, category, name, description, name_en, description_en, map_url, position').eq('property_id', from).eq('tenant_id', c.tenantId).order('position'),
    c.db.from('area_places').select('name, position').eq('property_id', to).eq('tenant_id', c.tenantId).order('position', { ascending: false }),
  ])
  if (!src?.length) return ''
  const have = new Set((mine ?? []).map(m => norm(m.name)))
  const fresh = src.filter(p => !have.has(norm(p.name)))
  if ((mine ?? []).length + fresh.length > MAX_PLACES) return `Най-много ${MAX_PLACES} места`
  let pos = Number(mine?.[0]?.position ?? -1) + 1
  let failed = 0
  for (const p of fresh) {
    const { data: created, error } = await c.db.from('area_places').insert({
      tenant_id: c.tenantId, property_id: to, city: null, category: p.category, name: p.name, description: p.description,
      name_en: p.name_en, description_en: p.description_en, map_url: p.map_url, position: pos++,
    }).select('id').single()
    if (error || !created) return error?.message ?? 'Грешка при място'
    failed += (await copyMediaRows(c, 'place', p.id, created.id, null)).failed
  }
  return failed ? `${failed} файла на места не се копираха` : ''
}

/** Основни цени, цена за уикенд, почистване, такса за куче и цените по сезони. Заменя тези на целевия апартамент. */
export async function copyPrices(c: Ctx, from: string, to: string): Promise<string> {
  const { data: src, error } = await c.db.from('properties').select('nightly_rate, weekend_rate, cleaning_fee, pet_fee, pet_fee_mode').eq('id', from).eq('tenant_id', c.tenantId).maybeSingle()
  if (error || !src) return error?.message ?? 'Източникът не е намерен'
  const { data: rates, error: rErr } = await c.db.from('property_season_rates').select('season_id, nightly_rate, weekend_rate').eq('property_id', from).eq('tenant_id', c.tenantId)
  if (rErr) return rErr.message
  const { error: uErr } = await c.db.from('properties').update({
    nightly_rate: src.nightly_rate, weekend_rate: src.weekend_rate, cleaning_fee: src.cleaning_fee, pet_fee: src.pet_fee, pet_fee_mode: src.pet_fee_mode,
  }).eq('id', to).eq('tenant_id', c.tenantId)
  if (uErr) return uErr.message
  const { error: dErr } = await c.db.from('property_season_rates').delete().eq('property_id', to).eq('tenant_id', c.tenantId)
  if (dErr) return dErr.message
  if (rates?.length) {
    const { error: iErr } = await c.db.from('property_season_rates').insert(rates.map(r => ({
      tenant_id: c.tenantId, property_id: to, season_id: r.season_id, nightly_rate: r.nightly_rate, weekend_rate: r.weekend_rate,
    })))
    if (iErr) return iErr.message
  }
  return ''
}
