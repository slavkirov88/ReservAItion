import { NextResponse } from 'next/server'
import { cronAuthorized } from '@/lib/hub/cron-auth'
import { serviceDb } from '@/lib/hub/db'
import { addDays, todayInSofia } from '@/lib/hub/dates'
import { sendTelegram } from '@/lib/lead-notify'

export const maxDuration = 30

/** Колко дни след напускане пазим личните данни на гостите. */
const ESTI_KEEP_DAYS = 30

/**
 * Веднъж дневно: трие личните данни на гостите 30 дни след напускане
 * и напомня кои гости пристигат утре в имот с ЕСТИ без попълнена регистрация.
 */
export async function GET(request: Request) {
  if (!cronAuthorized(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const db = serviceDb()
  const today = todayInSofia()
  const tomorrow = addDays(today, 1)

  const { data: purged, error: purgeErr } = await db.rpc('purge_esti_guests', { p_cutoff: addDays(today, -ESTI_KEEP_DAYS) })
  if (purgeErr) console.error('[Cron] hub-esti: purge failed', purgeErr.message)

  const { data: props, error: pErr } = await db.from('properties').select('id, name').eq('esti_enabled', true)
  if (pErr) return NextResponse.json({ error: pErr.message }, { status: 500 })
  if (!props?.length) return NextResponse.json({ missing: 0, purged })
  const names = new Map(props.map(p => [String(p.id), String(p.name)]))
  const ids = [...names.keys()]

  const [{ data: res, error: rErr }, { data: blocks, error: bErr }] = await Promise.all([
    db.from('reservations').select('property_id, guest_name')
      .eq('status', 'confirmed').in('property_id', ids)
      .gte('check_in_date', tomorrow).lt('check_in_date', addDays(tomorrow, 1))
      .is('esti_submitted_at', null).is('esti_unlocked_at', null),
    db.from('external_blocks').select('property_id, channel')
      .is('removed_at', null).in('property_id', ids).eq('start_date', tomorrow)
      .is('esti_submitted_at', null).is('esti_unlocked_at', null),
  ])
  if (rErr || bErr) return NextResponse.json({ error: (rErr ?? bErr)?.message }, { status: 500 })

  const lines = [
    ...(res ?? []).map(r => `${names.get(String(r.property_id)) ?? 'имот'}: ${r.guest_name || 'гост'}`),
    ...(blocks ?? []).map(b => `${names.get(String(b.property_id)) ?? 'имот'}: ${b.channel === 'airbnb' ? 'Airbnb' : 'Booking'}`),
  ].sort((a, b) => a.localeCompare(b, 'bg'))
  if (lines.length === 0) return NextResponse.json({ missing: 0, purged })

  const sent = await sendTelegram('Утре пристигат без ЕСТИ регистрация', {
    Гости: lines.join('\n'),
    Какво: 'Прати им линка за госта. Кодът за вратата се показва след регистрацията.',
  })
  if (!sent) console.error('[Cron] hub-esti: reminder not delivered')
  return NextResponse.json({ missing: lines.length, sent, purged })
}
