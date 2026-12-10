import type { SupabaseClient } from '@supabase/supabase-js'
import { MEDIA_BUCKET, SIGNED_URL_SECONDS, type MediaItem, type MediaSection, type OwnerType } from './guest-media'
import type { TenantContext } from './db'

export const MEDIA_COLUMNS = 'id, owner_type, owner_id, section, kind, storage_path, caption, caption_en, position'

/** Собственост: имотът (по-късно уредът или мястото) е на този наемател. RLS важи. */
export async function ownerBelongs(ctx: TenantContext, ownerType: OwnerType, ownerId: string): Promise<boolean> {
  const table = ownerType === 'property' ? 'properties' : ownerType === 'appliance' ? 'property_appliances' : 'area_places'
  const { data } = await ctx.db.from(table).select('id').eq('id', ownerId).eq('tenant_id', ctx.tenantId).maybeSingle()
  return !!data
}

/** Редове -> елементи с подписани линкове (service role, само за сървъра). Липсващите файлове се пропускат. */
export async function signMedia(service: SupabaseClient, rows: Record<string, unknown>[]): Promise<(MediaItem & { ownerId: string; position: number })[]> {
  if (rows.length === 0) return []
  const paths = rows.map(r => String(r.storage_path))
  const { data, error } = await service.storage.from(MEDIA_BUCKET).createSignedUrls(paths, SIGNED_URL_SECONDS)
  if (error) throw new Error(error.message)
  const urls = new Map((data ?? []).filter(d => d.signedUrl && !d.error).map(d => [d.path, d.signedUrl]))
  const out: (MediaItem & { ownerId: string; position: number })[] = []
  for (const r of rows) {
    const url = urls.get(String(r.storage_path))
    if (!url) continue
    out.push({
      id: String(r.id), ownerId: String(r.owner_id), position: Number(r.position ?? 0),
      section: (r.section ?? null) as MediaSection | null, kind: r.kind === 'video' ? 'video' : 'image',
      caption: String(r.caption ?? ''), captionEn: String(r.caption_en ?? ''), url,
    })
  }
  return out.sort((a, b) => a.position - b.position)
}
