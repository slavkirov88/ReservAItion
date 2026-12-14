import { NextResponse } from 'next/server'
import { serviceDb } from '@/lib/hub/db'
import { todayInSofia } from '@/lib/hub/dates'
import { loadGuestStay, stayTable } from '@/lib/hub/guest-stay'

// Публично: токенът е единственото удостоверяване. Гостът казва, че е излязъл от стаята.
// Работи само в деня на напускане; повторно натискане не променя часа.
export async function POST(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const db = serviceDb()
  const stay = await loadGuestStay(db, token)
  if (!stay) return NextResponse.json({ error: 'not_found' }, { status: 404 })
  if (stay.status !== 'confirmed' || todayInSofia() !== stay.checkOut) return NextResponse.json({ error: 'not_today' }, { status: 409 })
  if (stay.leftAt) return NextResponse.json({ ok: true, leftAt: stay.leftAt })
  const leftAt = new Date().toISOString()
  const { error } = await db.from(stayTable(stay.kind)).update({ left_at: leftAt }).eq('id', stay.id).eq('tenant_id', stay.tenantId)
  if (error) return NextResponse.json({ error: 'server' }, { status: 500 })
  return NextResponse.json({ ok: true, leftAt })
}
