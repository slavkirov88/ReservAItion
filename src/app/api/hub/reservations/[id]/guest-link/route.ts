import { NextResponse } from 'next/server'
import { requireTenant } from '@/lib/hub/db'
import { isUuid } from '@/lib/hub/ids'
import { newGuestToken } from '@/lib/hub/guest-token'

/** Връща (и при нужда създава) личния линк за госта на активна резервация. */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  if (!isUuid(id)) return NextResponse.json({ error: 'Невалиден идентификатор' }, { status: 400 })

  const { data: cur, error } = await ctx.db.from('reservations').select('id, status, guest_token').eq('id', id).maybeSingle()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!cur) return NextResponse.json({ error: 'Резервацията не е намерена' }, { status: 404 })
  if (cur.status !== 'hold' && cur.status !== 'confirmed') {
    return NextResponse.json({ error: 'Линк се прави само за задържана или потвърдена резервация' }, { status: 409 })
  }
  if (cur.guest_token) return NextResponse.json({ token: cur.guest_token })

  for (let attempt = 0; attempt < 3; attempt++) {
    const token = newGuestToken()
    const { data: upd, error: uErr } = await ctx.db.from('reservations').update({ guest_token: token }).eq('id', id).is('guest_token', null).select('id')
    if (uErr && uErr.code !== '23505') return NextResponse.json({ error: uErr.message }, { status: 500 })
    if (!uErr && upd?.length) return NextResponse.json({ token })
    if (!uErr) {
      // Някой го е създал междувременно
      const { data: again } = await ctx.db.from('reservations').select('guest_token').eq('id', id).maybeSingle()
      if (again?.guest_token) return NextResponse.json({ token: again.guest_token })
    }
  }
  return NextResponse.json({ error: 'Не успях да създам линк' }, { status: 500 })
}
