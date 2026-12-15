import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { serviceDb } from '@/lib/hub/db'
import { addDays, mondayOf, timeInSofia, todayInSofia } from '@/lib/hub/dates'
import { CleanedButton } from '@/components/owner/CleanedButton'
import { AutoRefresh } from '@/components/owner/AutoRefresh'
import { buildCleaningSchedule } from '@/lib/hub/cleaning'
import { loadCleaningInputs, loadOccupancy } from '@/lib/hub/occupancy-store'
import { linkShowsMoney, loadOwnerStatement } from '@/lib/hub/finance-store'
import { loadSeasons, seasonPeriods } from '@/lib/hub/season-store'
import { formatEur } from '@/lib/hub/status'
import { PrintButton } from '@/components/owner/PrintButton'
import { buildStatement, fmtDay, ownerPeriods, periodText, pickPeriod, type Statement } from '@/lib/hub/owner-view'
import { groupJobsByCity, isValidToken, jobBadge, jobInstructions, ownerRows, parseWeek, prepText, turnoverState, type PropInfo } from '@/lib/hub/cleaner-view'
import type { CleaningJob } from '@/lib/hub/cleaning'

// Публична страница: токенът в адреса е единственото удостоверяване.
// Не показваме имена, телефони, имейли и етикети на резервации.
export const dynamic = 'force-dynamic'
export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params
  return {
    title: 'График',
    robots: { index: false, follow: false },
    referrer: 'no-referrer',
    manifest: isValidToken(token) ? `/api/pwa/manifest?k=v&t=${token}` : undefined,
    icons: { apple: '/icons/apple-touch-icon.png' },
    appleWebApp: { capable: true, title: 'График', statusBarStyle: 'black-translucent' },
  }
}

const BADGE_CLASS = { red: 'bg-red-600 text-white', blue: 'bg-blue-600 text-white', gray: 'bg-gray-600 text-white' } as const
const DOW = ['неделя', 'понеделник', 'вторник', 'сряда', 'четвъртък', 'петък', 'събота']

export default async function SharedPage({ params, searchParams }: {
  params: Promise<{ token: string }>
  searchParams: Promise<{ week?: string; period?: string }>
}) {
  const { token } = await params
  if (!isValidToken(token)) notFound()
  const { week, period } = await searchParams
  const db = serviceDb()
  const { data: link } = await db.from('hub_links').select('tenant_id, kind, label, property_ids, group_label').eq('token', token).single()
  if (!link) notFound()

  // Винаги ограничено до tenant_id на линка, дори property_ids да съдържат чужд id.
  let q = db.from('properties').select('id, name, group_label, city').eq('tenant_id', link.tenant_id).eq('active', true).order('name')
  if (link.property_ids?.length) q = q.in('id', link.property_ids)
  else if (link.group_label) q = q.eq('group_label', link.group_label)
  const { data: props } = await q
  const names = new Map((props ?? []).map(p => [p.id as string, p.name as string]))
  const ids = [...names.keys()]
  const info = new Map<string, PropInfo>((props ?? []).map(p => [p.id as string, { name: String(p.name ?? ''), city: String(p.city ?? '') }]))

  if (link.kind === 'cleaner') {
    const today = todayInSofia()
    // Горе: днес и утре. Цялата седмица е отдолу, свита.
    const from = mondayOf(parseWeek(week) ?? today)
    const to = addDays(from, 7)
    const lo = from < today ? from : today
    const hi = addDays(to, 0) > addDays(today, 2) ? to : addDays(today, 2)
    const { stays, manual } = ids.length ? await loadCleaningInputs(db, ids, lo, hi) : { stays: [], manual: [] }
    const jobs = buildCleaningSchedule(stays, manual, lo, hi)
    const days = Array.from({ length: 7 }, (_, i) => addDays(from, i))
    const focus = [{ d: today, title: 'Днес' }, { d: addDays(today, 1), title: 'Утре' }]
    return (
      <main className="mx-auto max-w-xl space-y-5 p-4">
        <h1 className="text-xl font-bold">{link.label || 'График за почистване'}</h1>
        <AutoRefresh minutes={10} />
        {focus.map(({ d, title }) => {
          const list = jobs.filter(j => j.date === d)
          return (
            <section key={d} className="space-y-3">
              <h2 className="text-lg font-bold">{title} <span className="text-sm font-normal text-gray-500">{fmtDay(d)}</span></h2>
              {list.length === 0 && <p className="rounded-xl border p-4 text-gray-500">Няма почистване.</p>}
              <JobGroups jobs={list} info={info} today={today} token={token} big />
            </section>
          )
        })}
        <details className="rounded-xl border p-3" open={!!week}>
          <summary className="cursor-pointer font-semibold">Цялата седмица</summary>
          <p className="mt-2 text-sm text-gray-500">Седмица от {from} до {addDays(to, -1)}</p>
          <nav className="mt-1 flex gap-3 text-sm">
            <a className="underline" href={`?week=${addDays(from, -7)}`}>← предишна</a>
            <a className="underline" href={`?week=${addDays(from, 7)}`}>следваща →</a>
          </nav>
          {days.map(d => {
            const list = jobs.filter(j => j.date === d)
            const dow = DOW[new Date(`${d}T00:00:00Z`).getUTCDay()]
            return (
              <section key={d} className="mt-3 rounded-lg border p-3">
                <h3 className="font-semibold capitalize">{dow} <span className="font-normal text-gray-500">{d}</span></h3>
                {list.length === 0 && <p className="text-sm text-gray-400">Няма почистване</p>}
                <JobGroups jobs={list} info={info} today={today} token={token} />
              </section>
            )
          })}
        </details>
        <p className="text-center text-xs text-gray-500 print:hidden">Съвет: в менюто на браузъра избери „Добави към началния екран“ и ще отваряш графика с една иконка.</p>
      </main>
    )
  }

  // собственик: отчет за избрания период + заетост за следващите 90 дни (само дати)
  const today = todayInSofia()
  const perProp = await Promise.all(ids.map(async id => ({
    id,
    rows: ownerRows((await loadOccupancy(db, id, today)).filter(i => i.start < addDays(today, 90))),
  })))
  // Пари: само за линк на собственик, само за имотите на линка и неговия наемател.
  const showMoney = linkShowsMoney(link.kind)
  const periods = showMoney ? ownerPeriods(today, (await loadSeasons(db, link.tenant_id as string)).flatMap(seasonPeriods)) : []
  const chosen = showMoney ? pickPeriod(periods, period) : null
  const summary = chosen
    ? await loadOwnerStatement(db, link.tenant_id as string, ids.map(id => ({ id, name: names.get(id) ?? '' })), chosen.from, chosen.to)
    : null

  return (
    <main className="owner-report mx-auto max-w-xl space-y-5 px-4 py-8 print:max-w-none print:p-0">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold">{link.label || 'Отчет за собственика'}</h1>
          {chosen && <p className="text-sm text-muted-foreground">{chosen.label}: {periodText(chosen)}</p>}
          <p className="hidden text-xs print:block">Изготвен на {fmtDay(today)}</p>
        </div>
        {summary && <PrintButton />}
      </header>

      {chosen && (
        <nav className="flex flex-wrap gap-2 print:hidden" aria-label="Период">
          {periods.map(p => (
            <a key={p.key} href={`?period=${p.key}`} aria-current={p.key === chosen.key ? 'page' : undefined}
              className={`rounded-full border px-3 py-1 text-sm ${p.key === chosen.key ? 'border-amber-200 bg-amber-200 font-medium text-zinc-900' : 'border-white/15 text-zinc-300 hover:bg-white/5'}`}>
              {p.label}
            </a>
          ))}
        </nav>
      )}

      {summary && (() => {
        const many = summary.properties.length > 1
        const only = summary.properties[0]
        const st = many ? buildStatement(summary.totals, null) : only ? buildStatement(only, only.feePct, only.bookingPct) : null
        if (!st) return null
        const unset = !many && st.ownerPct == null
        return (
          <section className="rounded-3xl border border-amber-200/30 bg-amber-200/[0.06] p-6 text-center">
            <p className="text-sm text-zinc-400">Вашата част{chosen ? ` за ${chosen.label.toLowerCase()}` : ''}</p>
            {unset
              ? <p className="mt-2 text-zinc-300">Процентът за управление още не е зададен.</p>
              : <p className="mt-1 font-mono text-4xl font-semibold tabular-nums text-amber-200">{formatEur(st.owner)}</p>}
            <p className="mt-2 text-sm text-zinc-400">{st.nights} {st.nights === 1 ? 'нощувка' : 'нощувки'} · приходи {formatEur(st.revenue)} · разходи {formatEur(st.expensesTotal)}</p>
          </section>
        )
      })()}

      {summary && (
        <>
          <input id="more-detail" type="checkbox" className="peer sr-only" />
          <label htmlFor="more-detail" className="block cursor-pointer rounded-2xl border border-white/15 p-4 text-center font-medium text-zinc-200 peer-focus-visible:ring-2 peer-focus-visible:ring-amber-200 peer-checked:bg-white/5 print:hidden">Покажи подробно: приходи и разходи по имоти</label>
          {/* При печат подробностите се показват винаги. */}
          <div className="hidden space-y-5 peer-checked:block print:block">
            {summary.properties.map(p => (
              <StatementCard key={p.propertyId} title={p.name} st={buildStatement(p, p.feePct, p.bookingPct)} />
            ))}
            {summary.properties.length > 1 && (
              <StatementCard title="Общо за всички имоти" st={buildStatement(summary.totals, null)} total />
            )}
            <p className="text-xs text-muted-foreground print:hidden">Данните са към момента на отваряне. Презаредете страницата за най-новото. Booking комисионната се смята от сумата на резервациите от Booking.</p>
          </div>
        </>
      )}

      <input id="occ-detail" type="checkbox" className="peer sr-only" />
      <label htmlFor="occ-detail" className="block cursor-pointer rounded-2xl border border-white/15 p-4 text-center font-medium text-zinc-200 peer-focus-visible:ring-2 peer-focus-visible:ring-amber-200 peer-checked:bg-white/5 print:hidden">Покажи заетостта през следващите 90 дни</label>
      <section className="hidden space-y-3 peer-checked:block print:hidden">
        {perProp.map(p => (
          <div key={p.id} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
            <h3 className="font-medium">{names.get(p.id)}</h3>
            {p.rows.length === 0
              ? <p className="text-sm text-muted-foreground">Свободен</p>
              : <ul className="mt-1 text-sm text-zinc-300">{p.rows.map((r, index) => <li key={`${index}_${r.start}_${r.end}`}>{fmtDay(r.start)} до {fmtDay(r.end)}: заето</li>)}</ul>}
          </div>
        ))}
      </section>
      <p className="text-center text-xs text-gray-500 print:hidden">Съвет: в менюто на браузъра избери „Добави към началния екран“ и ще отваряш отчета с една иконка.</p>
    </main>
  )
}

function JobGroups({ jobs, info, today, token, big }: { jobs: CleaningJob[]; info: Map<string, PropInfo>; today: string; token: string; big?: boolean }) {
  const groups = groupJobsByCity(jobs, info)
  // Градът е заглавие само когато има какво да се разграничава.
  const showCity = groups.length > 1 || (groups[0]?.city ?? '') !== ''
  return (
    <>
      {groups.map(g => (
        <div key={g.city || '-'} className={big ? 'space-y-3' : ''}>
          {showCity && <h3 className={big ? 'text-sm font-bold uppercase tracking-wide text-gray-500' : 'mt-2 text-xs font-bold uppercase tracking-wide text-gray-500'}>{g.city || 'Без град'}</h3>}
          {g.jobs.map((j, i) => <JobCard key={i} job={j} name={info.get(j.propertyId)?.name ?? ''} today={today} token={token} big={big} />)}
        </div>
      ))}
    </>
  )
}

function JobCard({ job: j, name, today, token, big }: { job: CleaningJob; name: string; today: string; token: string; big?: boolean }) {
  const state = turnoverState(j, today)
  const box = state === 'free' ? 'border-green-600 bg-green-50 text-gray-900' : state === 'waiting' ? 'border-amber-400 bg-amber-50 text-gray-900' : 'border-gray-200'
  return (
    <div className={big ? `space-y-2 rounded-2xl border-2 p-4 ${box}` : 'mt-2 space-y-1 border-t pt-2 text-sm'}>
      {state === 'free' && <div className="rounded-xl bg-green-600 px-3 py-3 text-center text-lg font-bold text-white">СВОБОДНО · можеш да влизаш</div>}
      {state === 'waiting' && <div className="rounded-xl bg-amber-400 px-3 py-2 text-center font-bold text-black">Гостите още не са излезли</div>}
      <div className="flex flex-wrap items-center gap-2">
        <span className={`rounded-md px-2.5 py-1 text-sm font-bold tracking-wide ${BADGE_CLASS[jobBadge(j.kind).tone]}`}>{jobBadge(j.kind).label}</span>
        <span className={big ? 'text-lg font-semibold' : 'font-medium'}>{name}{j.time ? ` · ${j.time}` : ''}</span>
      </div>
      {j.sameDayArrival && <div className="font-semibold text-red-600">Пристигат СЪЩИЯ ДЕН</div>}
      {j.note && j.kind !== 'midstay' && <div>{j.note}</div>}
      {jobInstructions(j.kind).length > 0 && (
        <ul className="space-y-0.5 text-gray-700">
          {jobInstructions(j.kind).map((line, k) => <li key={k}>{line}</li>)}
        </ul>
      )}
      {j.kind === 'turnover' && j.stayId && j.date <= today && (
        j.cleanedAt
          ? <div className="rounded-xl bg-green-600 px-3 py-3 text-center text-lg font-bold text-white">✓ Изчистено в {timeInSofia(j.cleanedAt)} · готов за настаняване</div>
          : big ? <CleanedButton token={token} stayId={j.stayId} /> : null
      )}
      {j.prep && (
        <div>{j.prepFor === 'arrival' ? `Следващи гости${j.prepDate && !j.sameDayArrival ? ` (${j.prepDate})` : ''}: ` : 'Гости в имота: '}{prepText(j.prep)}</div>
      )}
    </div>
  )
}

function Line({ label, value, strong, big }: { label: string; value: string; strong?: boolean; big?: boolean }) {
  return (
    <div className={`flex items-baseline justify-between gap-4 py-1.5 ${strong ? 'font-semibold text-zinc-100' : 'text-zinc-300'}`}>
      <span>{label}</span>
      <span className={`text-right font-mono tabular-nums ${big ? 'text-xl text-amber-200' : ''}`}>{value}</span>
    </div>
  )
}

function StatementCard({ title, st, total }: { title: string; st: Statement; total?: boolean }) {
  return (
    <section className={`rounded-2xl border p-5 ${total ? 'border-amber-200/40 bg-amber-200/[0.04]' : 'border-white/10 bg-white/[0.03]'}`}>
      <h2 className="mb-2 text-lg font-semibold">{title}</h2>
      {!total && (
        <div className="divide-y divide-white/5 text-sm">
          {st.expenses.map(e => <Line key={e.label} label={e.label} value={formatEur(e.amount)} />)}
        </div>
      )}
      <div className="mt-2 border-t border-white/15 pt-2 text-sm">
        <Line label="Общи разходи" value={formatEur(st.expensesTotal)} strong />
        <Line label={`Приходи (при ${st.nights} ${st.nights === 1 ? 'нощувка' : 'нощувки'})`} value={formatEur(st.revenue)} strong />
        <Line label="Чисто (Приходи - Разходи)" value={formatEur(st.net)} strong />
      </div>
      <div className="mt-3 rounded-xl bg-black/20 p-3 text-sm">
        {total || st.ownerPct != null ? (
          <>
            <Line label={total ? 'За собственик' : `За собственик (${st.ownerPct} % от печалбата)`} value={formatEur(st.owner)} strong big />
            <Line label={total ? 'Фирма управител' : `Фирма управител (${st.managerPct} % от печалбата)`} value={formatEur(st.manager)} />
          </>
        ) : (
          <p className="text-zinc-400">Процентът за управление още не е зададен.</p>
        )}
      </div>
    </section>
  )
}
