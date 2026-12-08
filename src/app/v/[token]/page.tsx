import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { serviceDb } from '@/lib/hub/db'
import { addDays, mondayOf, todayInSofia } from '@/lib/hub/dates'
import { buildCleaningSchedule } from '@/lib/hub/cleaning'
import { loadCleaningInputs, loadOccupancy } from '@/lib/hub/occupancy-store'
import { EXPENSE_CATEGORIES, EXPENSE_LABELS, type FinanceSummary, type FinanceTotals } from '@/lib/hub/finance'
import { linkShowsMoney, loadOwnerFinance } from '@/lib/hub/finance-store'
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
  // Пари: само за линк на собственик, само за имотите на линка и неговия наемател.
  const finance = linkShowsMoney(link.kind)
    ? await loadOwnerFinance(db, link.tenant_id as string, ids.map(id => ({ id, name: names.get(id) ?? '' })), from)
    : null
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
      {finance && (
        <section className="space-y-4">
          <h2 className="text-lg font-bold">Приходи и разходи</h2>
          <FinanceBlock title={`Година ${finance.year.from.slice(0, 4)}`} s={finance.year} />
          <FinanceBlock title={`Месец ${finance.month.from.slice(0, 7)}`} s={finance.month} />
        </section>
      )}
    </main>
  )
}

const eur = (n: number) => `${n.toFixed(2)} €`

function FinanceBlock({ title, s }: { title: string; s: FinanceSummary }) {
  const rows: { key: string; name: string; f: FinanceTotals; bold?: boolean }[] = [
    ...s.properties.map(p => ({ key: p.propertyId, name: p.name, f: p as FinanceTotals })),
    { key: 'total', name: 'Общо', f: s.totals, bold: true },
  ]
  const cats = EXPENSE_CATEGORIES.filter(c => s.totals.expensesByCategory[c] > 0)
  return (
    <div className="rounded-lg border p-3">
      <h3 className="font-semibold">{title}</h3>
      <div className="overflow-x-auto">
        <table className="mt-2 w-full text-left text-sm">
          <thead><tr className="border-b"><th className="p-1">Имот</th><th className="p-1 text-right">Нощувки</th><th className="p-1 text-right">Приход</th><th className="p-1 text-right">Разходи</th><th className="p-1 text-right">Печалба</th><th className="p-1 text-right">Чист приход</th><th className="p-1 text-right">Дял на управителя</th><th className="p-1 text-right">На собственика</th></tr></thead>
          <tbody>
            {rows.map(r => (
              <tr key={r.key} className={`border-b ${r.bold ? 'font-semibold' : ''}`}>
                <td className="p-1">{r.name}</td><td className="p-1 text-right">{r.f.nights}</td>
                <td className="p-1 text-right">{eur(r.f.revenue)}</td><td className="p-1 text-right">{eur(r.f.expensesTotal)}</td>
                <td className="p-1 text-right">{eur(r.f.profit)}</td>
                <td className="p-1 text-right">{eur(r.f.netRevenue)}</td><td className="p-1 text-right">{eur(r.f.managementFee)}</td>
                <td className="p-1 text-right">{eur(r.f.ownerPayout)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {cats.length > 0 && (
        <div className="mt-2 text-sm">
          <p className="font-medium">Разходи по категория</p>
          <ul>{cats.map(c => <li key={c}>{EXPENSE_LABELS[c]}: {eur(s.totals.expensesByCategory[c])}</li>)}</ul>
        </div>
      )}
    </div>
  )
}
