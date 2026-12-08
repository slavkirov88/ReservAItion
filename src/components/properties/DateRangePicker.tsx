'use client'
import { useEffect, useRef, useState } from 'react'
import {
  MONTH_NAMES_BG, addMonths, canArrive, canStay, formatBg, monthGrid, nextPick, nightsOf,
} from '@/lib/hub/date-range'

const WEEKDAYS = ['П', 'В', 'С', 'Ч', 'П', 'С', 'Н']

export function DateRangePicker({ arrival, departure, onChange, occupied, today, loading }: {
  arrival: string
  departure: string
  onChange: (arrival: string, departure: string) => void
  occupied: Set<string>
  today: string
  loading?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [hover, setHover] = useState<string | null>(null)
  const base = arrival || today
  const [view, setView] = useState({ year: Number(base.slice(0, 4)), month: Number(base.slice(5, 7)) })
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    const onDown = (e: MouseEvent) => { if (root.current && !root.current.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onDown)
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('mousedown', onDown) }
  }, [open])

  const pick = { arrival: arrival || null, departure: departure || null }
  const choosingDeparture = !!pick.arrival && !pick.departure
  const nights = nightsOf(arrival, departure)
  const previewEnd = choosingDeparture && hover && canStay(pick.arrival!, hover, occupied) ? hover : null

  function click(day: string) {
    const next = nextPick(pick, day, occupied, today)
    if (next.arrival === pick.arrival && next.departure === pick.departure) return
    onChange(next.arrival ?? '', next.departure ?? '')
    if (next.arrival && next.departure) { setOpen(false); setHover(null) }
  }

  function enabled(day: string): boolean {
    if (choosingDeparture && day > pick.arrival! && canStay(pick.arrival!, day, occupied)) return true
    return canArrive(day, occupied, today)
  }

  function openAt(focus: 'arrival' | 'departure') {
    const d = focus === 'departure' && departure ? departure : arrival || today
    setView({ year: Number(d.slice(0, 4)), month: Number(d.slice(5, 7)) })
    setOpen(true)
  }

  function renderMonth(year: number, month: number) {
    const { weeks } = monthGrid(year, month)
    return (
      <div className="w-[15.5rem]">
        <p className="mb-1 text-center text-sm font-medium capitalize">{MONTH_NAMES_BG[month - 1]} {year}</p>
        <div className="grid grid-cols-7 text-center text-[11px] text-muted-foreground">
          {WEEKDAYS.map((w, i) => <span key={i} className="py-1">{w}</span>)}
        </div>
        <div className="grid grid-cols-7">
          {weeks.flat().map(({ date, inMonth }) => {
            if (!inMonth) return <span key={date} className="h-8" />
            const ok = enabled(date)
            const isEnd = date === arrival || date === departure
            const rangeEnd = departure || previewEnd
            const between = !!arrival && !!rangeEnd && date > arrival && date < rangeEnd
            const blocked = occupied.has(date)
            const cls = isEnd
              ? 'bg-primary text-primary-foreground font-semibold'
              : between ? 'bg-primary/20'
              : ok ? 'hover:bg-accent'
              : 'cursor-not-allowed text-muted-foreground/40'
            return (
              <button
                key={date} type="button" disabled={!ok}
                title={blocked ? `Заето ${formatBg(date)}` : formatBg(date)}
                onMouseEnter={() => setHover(date)} onMouseLeave={() => setHover(h => (h === date ? null : h))}
                onClick={() => click(date)}
                className={`relative h-8 text-sm ${cls}${blocked && !ok ? ' line-through' : ''}`}
              >
                {Number(date.slice(8))}
                {blocked && !ok && <i className="absolute bottom-0.5 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-red-500" />}
              </button>
            )
          })}
        </div>
      </div>
    )
  }

  const second = addMonths(view.year, view.month, 1)
  const field = 'w-full rounded border bg-background p-1 text-left'
  return (
    <div ref={root} className="relative col-span-2">
      <div className="grid grid-cols-2 gap-2">
        <div>
          <span className="block">Настаняване</span>
          <button type="button" className={field} onClick={() => openAt('arrival')}>{arrival ? formatBg(arrival) : <span className="text-muted-foreground">Избери дата</span>}</button>
        </div>
        <div>
          <span className="block">Напускане</span>
          <button type="button" className={field} onClick={() => openAt('departure')}>{departure ? formatBg(departure) : <span className="text-muted-foreground">Избери дата</span>}</button>
        </div>
      </div>
      {loading && <p className="mt-1 text-xs text-muted-foreground">Зареждане на заетостта...</p>}
      {nights > 0 && <p className="mt-1 text-xs text-muted-foreground">{nights} {nights === 1 ? 'нощувка' : 'нощувки'}</p>}
      {open && (
        <div className="absolute left-0 top-full z-30 mt-1 rounded border bg-background p-3 shadow-lg">
          <div className="mb-2 flex items-center justify-between">
            <button type="button" aria-label="Предишен месец" className="rounded px-2 py-1 hover:bg-accent" onClick={() => setView(v => addMonths(v.year, v.month, -1))}>‹</button>
            <span className="text-xs text-muted-foreground">{choosingDeparture ? 'Избери дата на напускане' : 'Избери дата на настаняване'}</span>
            <button type="button" aria-label="Следващ месец" className="rounded px-2 py-1 hover:bg-accent" onClick={() => setView(v => addMonths(v.year, v.month, 1))}>›</button>
          </div>
          <div className="flex gap-4">
            {renderMonth(view.year, view.month)}
            <div className="hidden md:block">{renderMonth(second.year, second.month)}</div>
          </div>
          <div className="mt-2 flex items-center justify-between text-xs">
            <span>{nights > 0 ? `${nights} ${nights === 1 ? 'нощувка' : 'нощувки'}` : ''}</span>
            <span className="flex gap-3">
              <button type="button" className="underline" onClick={() => { onChange('', ''); setHover(null) }}>Изчисти</button>
              <button type="button" className="underline" onClick={() => setOpen(false)}>Затвори</button>
            </span>
          </div>
        </div>
      )}
    </div>
  )
}
