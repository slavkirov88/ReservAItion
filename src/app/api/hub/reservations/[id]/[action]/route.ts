import { NextResponse } from 'next/server'
import { requireTenant } from '@/lib/hub/db'
import { isUuid } from '@/lib/hub/ids'

export async function POST(_req: Request, { params }: { params: Promise<{ id: string; action: string }> }) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id, action } = await params
  if (action !== 'paid' && action !== 'release') return NextResponse.json({ error: 'Unknown action' }, { status: 404 })
  if (!isUuid(id)) return NextResponse.json({ error: 'Невалиден идентификатор' }, { status: 400 })

  let patch: Record<string, unknown>
  if (action === 'paid') {
    patch = { status: 'confirmed', hold_expires_at: null }
  } else {
    // запазваме съществуващите бележки: добавяме, не презаписваме
    const { data: existing } = await ctx.db.from('reservations').select('notes').eq('id', id).eq('status', 'hold').maybeSingle()
    const prev = typeof existing?.notes === 'string' ? existing.notes.trim() : ''
    patch = { status: 'cancelled', hold_expires_at: null, notes: prev ? `${prev}\nОсвободена ръчно` : 'Освободена ръчно' }
  }
  // само задържани; RLS пази от чужди резервации
  const { data, error } = await ctx.db.from('reservations').update(patch).eq('id', id).eq('status', 'hold').select('id')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!data?.length) return NextResponse.json({ error: 'Няма такава задържана резервация (може вече да е изтекла)' }, { status: 409 })
  return NextResponse.json({ ok: true })
}
