import { generateICalFeed } from '@/lib/ical'
import { serviceDb } from '@/lib/hub/db'
import { feedEvents } from '@/lib/hub/occupancy'
import { loadOccupancy } from '@/lib/hub/occupancy-store'

export async function GET(_req: Request, { params }: { params: Promise<{ key: string; channel: string }> }) {
  const { key, channel } = await params
  if (channel !== 'booking' && channel !== 'airbnb') return new Response('Not found', { status: 404 })

  const db = serviceDb()
  // .single() returns an error (and null data) when no row matches; treated as 404.
  const { data: property } = await db.from('properties').select('id, name, active').eq('ical_key', key).single()
  if (!property || !property.active) return new Response('Not found', { status: 404 })

  const items = await loadOccupancy(db, property.id)
  const ics = generateICalFeed(feedEvents(channel, items), property.name, '-//ReservAItion//Property Hub//BG')
  return new Response(ics, {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'attachment; filename="calendar.ics"',
      'Cache-Control': 'no-store',
    },
  })
}
