import { NextResponse } from 'next/server'
import { requireTenant } from '@/lib/hub/db'
import { isUuid } from '@/lib/hub/ids'

/** Отбелязва гостите като подадени в ЕСТИ. Тяло: { ids: string[] }. */
export async function POST(req: Request) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  let ids: unknown
  try { ids = (await req.json())?.ids } catch { ids = undefined }
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > 500 || !ids.every(isUuid)) {
    return NextResponse.json({ error: 'Избери поне един гост' }, { status: 400 })
  }
  const { data, error } = await ctx.db.from('esti_guests')
    .update({ exported_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .in('id', ids as string[]).is('exported_at', null).select('id')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ marked: data?.length ?? 0 })
}
