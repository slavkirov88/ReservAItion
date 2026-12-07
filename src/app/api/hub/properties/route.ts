import { NextResponse } from 'next/server'
import { z } from 'zod'
import { requireTenant } from '@/lib/hub/db'

export async function GET() {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { data, error } = await ctx.db.from('properties')
    .select('id, name, group_label, capacity, ical_key, active, channel_links(id, channel, url, last_ok_at, fail_count, last_error)')
    .eq('active', true).order('name')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ properties: data })
}

const create = z.object({ name: z.string().min(1), groupLabel: z.string().nullable().optional(), capacity: z.number().int().min(1).nullable().optional() })

export async function POST(request: Request) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const raw = await request.json().catch(() => null)
  const parsed = create.safeParse(raw)
  if (!parsed.success) return NextResponse.json({ error: parsed.error.message }, { status: 400 })
  const { data, error } = await ctx.db.from('properties')
    .insert({ tenant_id: ctx.tenantId, name: parsed.data.name, group_label: parsed.data.groupLabel ?? null, capacity: parsed.data.capacity ?? null })
    .select('id').single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ id: data.id }, { status: 201 })
}
