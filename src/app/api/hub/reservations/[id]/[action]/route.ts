import { NextResponse } from 'next/server'
import { requireTenant } from '@/lib/hub/db'
import { isUuid } from '@/lib/hub/ids'

export async function POST(_req: Request, { params }: { params: Promise<{ id: string; action: string }> }) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id, action } = await params
  if (action !== 'paid' && action !== 'release' && action !== 'cancel') return NextResponse.json({ error: 'Unknown action' }, { status: 404 })
  if (!isUuid(id)) return NextResponse.json({ error: 'Невалиден идентификатор' }, { status: 400 })

  let patch: Record<string, unknown>
  if (action === 'paid') {
    patch = { status: 'confirmed', hold_expires_at: null }
  } else {
    // release = само задържани; cancel = задържани или потвърдени (платени, но гостът не идва)
    const allowed = action === 'cancel' ? ['hold', 'confirmed'] : ['hold']
    const { data: existing } = await ctx.db.from('reservations').select('notes').eq('id', id).in('status', allowed).maybeSingle()
    const prev = typeof existing?.notes === 'string' ? existing.notes.trim() : ''
    const mark = action === 'cancel' ? 'Отказана ръчно' : 'Освободена ръчно'
    patch = { status: 'cancelled', hold_expires_at: null, notes: prev ? `${prev}\n${mark}` : mark }
  }
  const allowedStatuses = action === 'cancel' ? ['hold', 'confirmed'] : ['hold']
  // RLS пази от чужди резервации
  const { data, error } = await ctx.db.from('reservations').update(patch).eq('id', id).in('status', allowedStatuses).select('id')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!data?.length) return NextResponse.json({ error: 'Няма такава активна резервация (може вече да е отказана или изтекла)' }, { status: 409 })
  return NextResponse.json({ ok: true })
}
