import { NextResponse } from 'next/server'
import { cronAuthorized } from '@/lib/hub/cron-auth'
import { serviceDb } from '@/lib/hub/db'
import { isExpired, reminderToSend } from '@/lib/hub/holds'
import { propertyName } from '@/lib/hub/sync-runner'
import { reservationUrl } from '@/lib/app-url'
import { sendTelegram } from '@/lib/lead-notify'

export const maxDuration = 60

const fmtExpiry = new Intl.DateTimeFormat('bg-BG', {
  timeZone: 'Europe/Sofia', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
})

export async function GET(request: Request) {
  if (!cronAuthorized(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const db = serviceDb()
  const now = new Date()

  const { data: holds, error } = await db.from('reservations')
    .select('id, property_id, guest_name, guest_phone, check_in_date, check_out_date, hold_expires_at, hold_reminder_stage, notes, properties(name)')
    .eq('status', 'hold')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  let expired = 0, reminded = 0
  for (const h of holds ?? []) {
    const name = propertyName(h.properties)
    const guest = h.guest_name || '-'
    const phone = h.guest_phone || '-'
    const dates = `${String(h.check_in_date ?? '').slice(0, 10)} до ${String(h.check_out_date ?? '').slice(0, 10)}`

    if (!h.hold_expires_at) {
      // аномалия: задържане без срок не се освобождава тихо
      const sent = await sendTelegram('Задържане без срок', {
        Имот: name, Гост: guest, Телефон: phone, Дати: dates,
        Забележка: 'Задържането няма час на изтичане и не е пипнато. Провери го на ръка.',
      }, { url: reservationUrl(h.id), label: 'Отвори резервацията' })
      if (!sent) console.error('[Cron] hub-holds: no-expiry alert not delivered', h.id)
      continue
    }

    try {
      if (isExpired(h.hold_expires_at, now)) {
        // .eq('status','hold') пази от състезание с „Платено" в същия момент
        const { data: upd } = await db.from('reservations')
          .update({ status: 'cancelled', notes: [h.notes, 'Задържането изтече без капаро'].filter(Boolean).join('\n') })
          .eq('id', h.id).eq('status', 'hold').select('id')
        if (upd && upd.length) {
          expired++
          const sent = await sendTelegram('Датите са освободени', {
            Имот: name, Гост: guest, Дати: dates, Телефон: phone,
            Забележка: 'Капарото не е получено в срок. В Booking и Airbnb ще се върнат свободни след следващото им теглене (2-3 ч).',
          }, { url: reservationUrl(h.id), label: 'Отвори резервацията' })
          if (!sent) console.error('[Cron] hub-holds: expiry notice not delivered', h.id)
        }
        continue
      }

      const stage = reminderToSend(h.hold_expires_at, now, h.hold_reminder_stage ?? 0)
      if (stage) {
        const { data: upd } = await db.from('reservations')
          .update({ hold_reminder_stage: stage }).eq('id', h.id).eq('status', 'hold').select('id')
        if (upd && upd.length) {
          const sent = await sendTelegram(stage === 2 ? 'СКОРО ИЗТИЧА: още няма капаро' : 'Напомняне: чакаме капаро', {
            Имот: name, Гост: guest, Телефон: phone, Дати: dates,
            Изтича: fmtExpiry.format(new Date(h.hold_expires_at)),
          }, { url: reservationUrl(h.id), label: 'Отвори резервацията' })
          if (sent) {
            reminded++
          } else {
            // не е доставено: връщаме етапа, за да се опита пак
            await db.from('reservations')
              .update({ hold_reminder_stage: h.hold_reminder_stage ?? 0 }).eq('id', h.id).eq('status', 'hold')
          }
        }
      }
    } catch (e) {
      console.error('[Cron] hub-holds', h.id, e)
    }
  }
  return NextResponse.json({ checked: holds?.length ?? 0, expired, reminded })
}
