import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { serviceDb } from '@/lib/hub/db'
import { addDays, mondayOf, todayInSofia } from '@/lib/hub/dates'
import { buildCleaningSchedule } from '@/lib/hub/cleaning'
import { loadCleaningInputs, loadOccupancy } from '@/lib/hub/occupancy-store'
import { isValidToken, jobTitle, ownerRows, parseWeek, prepText } from '@/lib/hub/cleaner-view'

// Публична страница: токенът в адреса е единственото удостоверяване.
// Не показваме имена, телефони, имейли и етикети на резервации.
export const dynamic = 'force-dynamic'
export const metadata: Metadata = {
  title: 'График',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
}

const DOW = ['неделя', 'понеделник', 'вторник', 'сряда', 'четвъртък', 'петък', 'събота']

export default async function SharedPage({ params, searchParams }: {
  params: Promise<{ token: string }>
  searchParams: Promise<{ week?: string }>
}) {
  const { token } = await params
  if (!isValidToken(token)) notFound()
  const { week } = await searchParams
  const db = serviceDb()
  const { data: link } = await db.from('hub_links').select('tenant_id, kind, label, property_ids, group_label').eq('token', token).single()
  if (!link) notFound()

  // Винаги ограничено до tenant_id на линка, дори property_ids да съдържат чужд id.
  let q = db.from('properties').select('id, name, group_label').eq('tenant_id', link.tenant_id).eq('active', true).order('name')
  if (link.property_ids?.length) q = q.in('id', link.property_ids)
  else if (link.group_label) q = q.eq('group_label', link.group_label)
  const { data: props } = await q
  const names = new Map((props ?? []).map(p => [p.id as string, p.name as string]))
  const ids = [...names.keys()]

  if (link.kind === 'cleaner') {
    const from = mondayOf(parseWeek(week) ?? todayInSofia())
    const to = addDays(from, 7)
    const { stays, manual } = ids.length ? await loadCleaningInputs(db, ids, from, to) : { stays: [], manual: [] }
    const jobs = buildCleaningSchedule(stays, manual, from, to)
    const days = Array.from({ length: 7 }, (_, i) => addDays(from, i))
    return (
      <main className="mx-auto max-w-xl p-4 space-y-4">
        <h1 className="text-xl font-bold">{link.label || 'График за почистване'}</h1>
        <p className="text-sm text-gray-500">Седмица от {from} до {addDays(to, -1)}</p>
        <nav className="flex gap-3 text-sm">
          <a className="underline" href={`?week=${addDays(from, -7)}`}>← предишна</a>
          <a className="underline" href={`?week=${addDays(from, 7)}`}>следваща →</a>
        </nav>
        {days.map(d => {
          const list = jobs.filter(j => j.date === d)
          const dow = DOW[new Date(`${d}T00:00:00Z`).getUTCDay()]
          return (
            <section key={d} className="rounded-lg border p-3">
              <h2 className="font-semibold capitalize">{dow} <span className="font-normal text-gray-500">{d}</span></h2>
              {list.length === 0 && <p className="text-sm text-gray-400">Няма почистване</p>}
              {list.map((j, i) => (
                <div key={i} className="mt-2 border-t pt-2 text-sm">
                  <div className="font-medium">{names.get(j.propertyId)} · {jobTitle(j.kind)}{j.time ? ` · ${j.time}` : ''}</div>
                  {j.sameDayArrival && <div className="font-semibold text-red-600">Пристигат СЪЩИЯ ДЕН</div>}
                  {j.note && j.kind !== 'midstay' && <div>{j.note}</div>}
                  {j.prep && (
                    <div>{j.prepFor === 'arrival' ? `Следващи гости${j.prepDate && !j.sameDayArrival ? ` (${j.prepDate})` : ''}: ` : 'Гости в имота: '}{prepText(j.prep)}</div>
                  )}
                </div>
              ))}
            </section>
          )
        })}
      </main>
    )
  }

  // собственик: заетост за следващите 90 дни, само дати
  const from = todayInSofia()
  const perProp = await Promise.all(ids.map(async id => ({
    id,
    rows: ownerRows((await loadOccupancy(db, id, from)).filter(i => i.start < addDays(from, 90))),
  })))
  return (
    <main className="mx-auto max-w-xl p-4 space-y-4">
      <h1 className="text-xl font-bold">{link.label || 'Заетост'}</h1>
      {perProp.map(p => (
        <section key={p.id} className="rounded-lg border p-3">
          <h2 className="font-semibold">{names.get(p.id)}</h2>
          {p.rows.length === 0 && <p className="text-sm text-gray-400">Свободен през следващите 90 дни</p>}
          <ul className="text-sm">{p.rows.map((r, index) => <li key={`${index}_${r.start}_${r.end}`}>{r.start} до {r.end}: заето</li>)}</ul>
        </section>
      ))}
    </main>
  )
}
