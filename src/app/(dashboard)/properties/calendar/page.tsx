'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { toast } from 'sonner'
import { PropertiesNav } from '@/components/properties/PropertiesNav'
import { CalendarGrid, CalendarLegend } from '@/components/properties/CalendarGrid'
import { CalendarSheet, type CalendarSelection } from '@/components/properties/CalendarSheet'
import { MonthCalendar } from '@/components/properties/MonthCalendar'
import { PageHeader } from '@/components/properties/ui/PageHeader'
import { EmptyState } from '@/components/properties/ui/EmptyState'
import { errorOf, type ActionContext, type HubProperty } from '@/components/properties/reservations/shared'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { MONTH_NAMES_BG, addMonths, monthRange } from '@/lib/hub/date-range'
import { todayInSofia } from '@/lib/hub/dates'
import type { PricingSeason } from '@/lib/hub/pricing'
import type { OccupancyItem } from '@/lib/hub/types'
import { cn } from '@/lib/utils'

type Data = { from: string; days: number; properties: { id: string; name: string }[]; items: Record<string, OccupancyItem[]> }

export default function CalendarPage() {
  const router = useRouter()
  const [data, setData] = useState<Data | null>(null)
  const [sel, setSel] = useState<CalendarSelection | null>(null)
  const [loadError, setLoadError] = useState('')
  const [version, setVersion] = useState(0)
  const today = todayInSofia()
  const [ym, setYm] = useState({ year: Number(today.slice(0, 4)), month: Number(today.slice(5, 7)) })
  const [view, setView] = useState<'all' | 'one'>('all')
  const [oneId, setOneId] = useState('')
  const [properties, setProperties] = useState<HubProperty[]>([])
  const [seasons, setSeasons] = useState<PricingSeason[]>([])
  const [cleaningProp, setCleaningProp] = useState('')
  const [cleaningBusy, setCleaningBusy] = useState(false)
  const seq = useRef(0)

  useEffect(() => {
    fetch('/api/hub/properties').then(r => (r.ok ? r.json() : null)).then(d => setProperties((d?.properties ?? []) as HubProperty[])).catch(() => {})
    fetch('/api/hub/seasons').then(r => (r.ok ? r.json() : null)).then(d => {
      setSeasons(((d?.seasons ?? []) as { id: string; name: string; startDate: string; endDate: string }[]).map(s => ({ id: s.id, name: s.name, start: s.startDate, end: s.endDate })))
    }).catch(() => {})
  }, [])
  const ctx: ActionContext = useMemo(() => ({ properties, seasons, today }), [properties, seasons, today])

  useEffect(() => {
    const my = ++seq.current
    const { from, days } = monthRange(ym.year, ym.month)
    fetch(`/api/hub/calendar?from=${from}&days=${days}`)
      .then(async r => {
        if (my !== seq.current) return
        if (r.ok) { const d = await r.json(); if (my === seq.current) { setData(d); setLoadError('') } } else setLoadError(await errorOf(r))
      })
      .catch(() => { if (my === seq.current) setLoadError('Неуспешно зареждане на календара') })
  }, [version, ym])

  async function addCleaning(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (cleaningBusy) return
    const form = e.currentTarget
    const f = new FormData(form)
    setCleaningBusy(true)
    try {
      const r = await fetch('/api/hub/cleaning-tasks', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ propertyId: cleaningProp, date: f.get('date'), time: f.get('time') || null, note: String(f.get('note') || '') }),
      })
      if (r.ok) { toast.success('Почистването е добавено'); form.reset(); setVersion(v => v + 1) } else toast.error(await errorOf(r))
    } catch { toast.error('Грешка при връзката') } finally { setCleaningBusy(false) }
  }

  const title = `${MONTH_NAMES_BG[ym.month - 1]} ${ym.year}`
  const header = (
    <PageHeader
      title="Календар на имотите"
      actions={
        <>
          <div className="flex items-center gap-1">
            <Button type="button" variant="outline" size="icon" aria-label="Предишен месец" onClick={() => setYm(v => addMonths(v.year, v.month, -1))}><ChevronLeft /></Button>
            <span className="min-w-36 text-center text-sm font-semibold capitalize">{title}</span>
            <Button type="button" variant="outline" size="icon" aria-label="Следващ месец" onClick={() => setYm(v => addMonths(v.year, v.month, 1))}><ChevronRight /></Button>
            <Button type="button" variant="outline" onClick={() => setYm({ year: Number(today.slice(0, 4)), month: Number(today.slice(5, 7)) })}>Днес</Button>
          </div>
          <div role="group" aria-label="Изглед" className="flex overflow-hidden rounded-lg border text-sm">
            {([['all', 'Всички имоти'], ['one', 'Един имот']] as const).map(([v, l]) => (
              <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}
                className={cn('px-3 py-1', view === v ? 'bg-primary text-primary-foreground' : 'hover:bg-muted')}>{l}</button>
            ))}
          </div>
        </>
      }
    />
  )

  if (!data) {
    return (
      <div className="space-y-4">
        <PropertiesNav />
        {header}
        {loadError ? <p role="alert" className="text-sm text-red-400">{loadError}</p> : <Skeleton className="h-48 w-full" />}
      </div>
    )
  }
  const selectedOne = data.properties.some(p => p.id === oneId) ? oneId : (data.properties[0]?.id ?? '')
  const oneItems = data.properties.map(p => ({ value: p.id, label: p.name }))
  const cleaningValue = data.properties.some(p => p.id === cleaningProp) ? cleaningProp : (data.properties[0]?.id ?? '')
  const select = (p: { id: string; name: string }, item: OccupancyItem) => setSel({ propertyId: p.id, propertyName: p.name, item })

  return (
    <div className="space-y-6">
      <PropertiesNav />
      {header}
      {data.properties.length === 0 && <EmptyState title="Още няма имоти" hint="Добави ги в „Имоти и линкове“." action={{ label: 'Към имотите', href: '/properties/setup' }} />}
      {loadError && <p role="alert" className="text-sm text-red-400">{loadError}</p>}
      <CalendarLegend />
      {view === 'all' ? (
        <CalendarGrid
          from={data.from} days={data.days} properties={data.properties} items={data.items} today={today}
          onFree={(pid, day) => router.push(`/properties/new?property=${pid}&date=${day}`)}
          onItem={(propertyId, item) => select(data.properties.find(p => p.id === propertyId) ?? { id: propertyId, name: 'Имот' }, item)}
        />
      ) : (
        <div className="space-y-3">
          <Select value={selectedOne || null} onValueChange={v => setOneId(v ?? '')} items={oneItems}>
            <SelectTrigger aria-label="Имот" className="w-full sm:w-64"><SelectValue placeholder="Избери имот" /></SelectTrigger>
            <SelectContent>{oneItems.map(p => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}</SelectContent>
          </Select>
          {selectedOne && (
            <MonthCalendar
              year={ym.year} month={ym.month} items={data.items[selectedOne] ?? []} today={today}
              onFree={day => router.push(`/properties/new?property=${selectedOne}&date=${day}`)}
              onItem={item => select(data.properties.find(p => p.id === selectedOne) ?? { id: selectedOne, name: 'Имот' }, item)}
            />
          )}
        </div>
      )}

      <CalendarSheet sel={sel} ctx={ctx} onClose={() => setSel(null)} onChanged={() => setVersion(v => v + 1)} />

      {data.properties.length > 0 && (
        <Card className="max-w-xl">
          <CardHeader><CardTitle>Добави допълнително почистване</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={addCleaning} className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="cl-prop">Имот</Label>
                <Select value={cleaningValue || null} onValueChange={v => setCleaningProp(v ?? '')} items={oneItems}>
                  <SelectTrigger id="cl-prop" className="w-full"><SelectValue placeholder="Избери имот" /></SelectTrigger>
                  <SelectContent>{oneItems.map(p => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5"><Label htmlFor="cl-date">Дата</Label><Input id="cl-date" name="date" type="date" required /></div>
              <div className="space-y-1.5"><Label htmlFor="cl-time">Час (по желание)</Label><Input id="cl-time" name="time" type="time" /></div>
              <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="cl-note">Бележка</Label><Input id="cl-note" name="note" maxLength={500} placeholder="по желание на госта" /></div>
              <Button type="submit" disabled={cleaningBusy} className="sm:col-span-2">{cleaningBusy ? 'Добавям...' : 'Добави'}</Button>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
