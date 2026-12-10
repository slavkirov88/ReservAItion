import { NextResponse } from 'next/server'
import { requireTenant } from '@/lib/hub/db'
import { loadEstiPending } from '@/lib/hub/esti-store'

/** Неподадените в ЕСТИ гости. */
export async function GET() {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  try {
    const items = await loadEstiPending(ctx.db)
    return NextResponse.json({
      items: items.map(i => ({
        id: i.id, propertyName: i.propertyName, source: i.source, checkIn: i.checkIn, checkOut: i.checkOut,
        name: `${i.person.firstName} ${i.person.lastName}`, citizenship: i.person.citizenship,
      })),
    })
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Грешка' }, { status: 500 })
  }
}
