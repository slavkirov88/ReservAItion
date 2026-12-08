'use client'
import { addDays, eachDay } from '@/lib/hub/dates'
import type { OccupancyItem, Source } from '@/lib/hub/types'
import { StatusBadge } from '@/components/properties/ui/StatusBadge'
import { cn } from '@/lib/utils'

export const COLOR: Record<Source, string> = {
  direct: 'bg-emerald-500', hold: 'bg-amber-400', booking: 'bg-blue-500', airbnb: 'bg-rose-500', manual: 'bg-gray-400',
}
export const LEGEND: [Source, string][] = [['direct', 'Директна'], ['hold', 'Задържана'], ['booking', 'Booking'], ['airbnb', 'Airbnb'], ['manual', 'Затворено']]

/** Петък и събота вечер: същите нощи, които цените броят за уикенд. */
export function isWeekendDay(day: string): boolean {
  const d = new Date(day + 'T00:00:00Z').getUTCDay()
  return d === 5 || d === 6
}

export function CalendarLegend() {
  return (
    <div className="flex flex-wrap items-center gap-1.5" aria-label="Легенда">
      {LEGEND.map(([s, l]) => <StatusBadge key={s} status={s} label={l} className="h-5 px-1.5 text-[11px]" />)}
    </div>
  )
}

export function CalendarGrid({ from, days, properties, items, today, onFree, onItem }: {
  from: string
  days: number
  properties: { id: string; name: string }[]
  items: Record<string, OccupancyItem[]>
  today: string
  onFree: (propertyId: string, day: string) => void
  onItem: (propertyId: string, item: OccupancyItem) => void
}) {
  const list = eachDay(from, addDays(from, days))
  return (
    <div className="overflow-x-auto">
      <table className="border-collapse text-[11px]">
        <thead>
          <tr>
            <th className="sticky left-0 z-10 bg-background p-1 text-left">Имот</th>
            {list.map(d => (
              <th key={d} className={cn('min-w-7 p-1 font-normal', isWeekendDay(d) && 'bg-muted/40', d === today && 'rounded-t bg-primary/20 font-semibold text-primary')}>
                {d.slice(8)}<br /><span className="text-muted-foreground">{d.slice(5, 7)}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {properties.map(p => (
            <tr key={p.id}>
              <td className="sticky left-0 z-10 whitespace-nowrap bg-background p-1 pr-3 font-medium">{p.name}</td>
              {list.map(d => {
                const covering = (items[p.id] ?? []).filter(i => d >= i.start && d < i.end)
                const item = covering[0]
                const overlap = covering.length > 1
                return (
                  <td key={d} className="p-0">
                    <button
                      type="button"
                      title={item ? covering.map(i => `${i.label} (${i.start} до ${i.end})`).join(' + ') + (overlap ? ' - застъпване!' : '') : `Свободно ${d}`}
                      className={cn(
                        'h-7 w-full border border-background',
                        item ? COLOR[item.source] : cn('hover:bg-accent', isWeekendDay(d) ? 'bg-muted/60' : 'bg-muted'),
                        overlap && 'ring-2 ring-inset ring-red-600',
                        d === today && 'border-x-primary/70',
                      )}
                      onClick={() => item ? onItem(p.id, item) : onFree(p.id, d)}
                    />
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
