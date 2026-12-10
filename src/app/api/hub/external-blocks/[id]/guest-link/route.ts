import { NextResponse } from 'next/server'
import { requireTenant } from '@/lib/hub/db'
import { isUuid } from '@/lib/hub/ids'
import { newGuestToken } from '@/lib/hub/guest-token'

/** Връща (и при нужда създава) личния линк за госта на резервация от Booking или Airbnb. */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  if (!isUuid(id)) return NextResponse.json({ error: 'Невалиден идентификатор' }, { status: 400 })

  const { data: cur, error } = await ctx.db.from('external_blocks').select('id, removed_at, guest_token').eq('id', id).maybeSingle()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!cur) return NextResponse.json({ error: 'Резервацията не е намерена' }, { status: 404 })
  if (cur.removed_at) return NextResponse.json({ error: 'Резервацията е отказана' }, { status: 409 })
  if (cur.guest_token) return NextResponse.json({ token: cur.guest_token })

  for (let attempt = 0; attempt < 3; attempt++) {
    const token = newGuestToken()
    const { data: upd, error: uErr } = await ctx.db.from('external_blocks').update({ guest_token: token }).eq('id', id).is('guest_token', null).select('id')
    if (uErr && uErr.code !== '23505') return NextResponse.json({ error: uErr.message }, { status: 500 })
    if (!uErr && upd?.length) return NextResponse.json({ token })
    if (!uErr) {
      const { data: again } = await ctx.db.from('external_blocks').select('guest_token').eq('id', id).maybeSingle()
      if (again?.guest_token) return NextResponse.json({ token: again.guest_token })
    }
  }
  return NextResponse.json({ error: 'Не успях да създам линк' }, { status: 500 })
}
