import { NextResponse } from 'next/server'
import { serviceDb } from '@/lib/hub/db'
import { todayInSofia } from '@/lib/hub/dates'
import { loadGuestStay, stayTable } from '@/lib/hub/guest-stay'
import { applyMidstayAction, type MidstayAction } from '@/lib/hub/midstay'

const DAY = /^\d{4}-\d{2}-\d{2}$/

function parseAction(body: unknown): MidstayAction | null {
  const b = body as { planned?: unknown; action?: unknown; to?: unknown } | null
  if (!b || typeof b.planned !== 'string' || !DAY.test(b.planned)) return null
  if (b.action === 'skip' || b.action === 'reset') return { planned: b.planned, action: b.action }
  if (b.action === 'move' && typeof b.to === 'string') return { planned: b.planned, action: 'move', to: b.to }
  return null
}

// Публично: токенът е единственото удостоверяване. Променя само междинните почиствания на този престой.
export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const db = serviceDb()
  const stay = await loadGuestStay(db, token)
  if (!stay) return NextResponse.json({ error: 'not_found' }, { status: 404 })
  const today = todayInSofia()
  if (stay.status !== 'confirmed' || today > stay.checkOut) return NextResponse.json({ error: 'inactive' }, { status: 409 })

  let body: unknown
  try { body = await req.json() } catch { return NextResponse.json({ error: 'invalid' }, { status: 400 }) }
  const action = parseAction(body)
  if (!action) return NextResponse.json({ error: 'invalid' }, { status: 400 })

  const r = applyMidstayAction(stay.checkIn, stay.checkOut, stay.midstayOverrides, action, today)
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: 409 })

  const { error } = await db.from(stayTable(stay.kind)).update({ midstay_overrides: r.overrides }).eq('id', stay.id).eq('tenant_id', stay.tenantId)
  if (error) return NextResponse.json({ error: 'server' }, { status: 500 })
  return NextResponse.json({ ok: true, overrides: r.overrides })
}
