import { NextResponse } from 'next/server'
import { requireTenant } from '@/lib/hub/db'
import { isUuid } from '@/lib/hub/ids'
import { buildEstiFile } from '@/lib/hub/esti-export'
import { loadEstiPending } from '@/lib/hub/esti-store'
import { todayInSofia } from '@/lib/hub/dates'

/** Файл за качване в ЕСТИ с избраните неподадени гости. Тяло: { ids: string[] }. Не ги маркира. */
export async function POST(req: Request) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  let ids: unknown
  try { ids = (await req.json())?.ids } catch { ids = undefined }
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > 500 || !ids.every(isUuid)) {
    return NextResponse.json({ error: 'Избери поне един гост' }, { status: 400 })
  }
  try {
    const items = await loadEstiPending(ctx.db, ids as string[])
    if (items.length === 0) return NextResponse.json({ error: 'Няма неподадени гости' }, { status: 404 })
    const bytes = buildEstiFile(items.map(i => i.exportRow))
    return new NextResponse(Buffer.from(bytes), {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="esti-${todayInSofia()}.xlsx"`,
        'Cache-Control': 'no-store',
      },
    })
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Грешка' }, { status: 500 })
  }
}
