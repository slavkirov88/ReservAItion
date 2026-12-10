import { randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'
import { requireTenant, serviceDb } from '@/lib/hub/db'
import { MAX_MEDIA_PER_OWNER, MEDIA_BUCKET, mediaPath, parseUploadRequest } from '@/lib/hub/guest-media'
import { ownerBelongs } from '@/lib/hub/guest-media-store'

/** Подписан линк, с който браузърът качва файла направо в хранилището (без лимита на Vercel). */
export async function POST(req: Request) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  let body: unknown
  try { body = await req.json() } catch { return NextResponse.json({ error: 'Невалидно тяло на заявката' }, { status: 400 }) }
  const p = parseUploadRequest(body)
  if (!p.ok) return NextResponse.json({ error: p.error }, { status: 400 })
  if (!(await ownerBelongs(ctx, p.value.ownerType, p.value.ownerId))) return NextResponse.json({ error: 'Не е намерено' }, { status: 404 })
  const { count } = await ctx.db.from('guest_media').select('id', { count: 'exact', head: true })
    .eq('owner_type', p.value.ownerType).eq('owner_id', p.value.ownerId)
  if ((count ?? 0) >= MAX_MEDIA_PER_OWNER) return NextResponse.json({ error: `Най-много ${MAX_MEDIA_PER_OWNER} файла` }, { status: 409 })

  const path = mediaPath(ctx.tenantId, randomUUID(), p.value.ext)
  const { data, error } = await serviceDb().storage.from(MEDIA_BUCKET).createSignedUploadUrl(path)
  if (error || !data) return NextResponse.json({ error: error?.message ?? 'Не успях да подготвя качването' }, { status: 500 })
  return NextResponse.json({ path, token: data.token, kind: p.value.kind })
}
