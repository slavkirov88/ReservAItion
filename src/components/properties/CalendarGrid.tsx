'use client'
import { addDays, eachDay } from '@/lib/hub/dates'
import type { OccupancyItem, Source } from '@/lib/hub/types'

export const COLOR: Record<Source, string> = {
  direct: 'bg-emerald-500', hold: 'bg-amber-400', booking: 'bg-blue-500', airbnb: 'bg-rose-500', manual: 'bg-gray-400',
}
export const LEGEND: [Source, string][] = [['direct', 'Директна'], ['hold', 'Задържана'], ['booking', 'Booking'], ['airbnb', 'Airbnb'], ['manual', 'Затворено']]

export function CalendarGrid({ from, days, properties, items, onFree, onItem }: {
  from: string
  days: number
  properties: { id: string; name: string }[]
  items: Record<string, OccupancyItem[]>
  onFree: (propertyId: string, day: string) => void
  onItem: (propertyId: string, item: OccupancyItem) => void
}) {
  const list = eachDay(from, addDays(from, days))
  return (
    <div>
      <div className="mb-2 flex flex-wrap gap-3 text-xs">
        {LEGEND.map(([s, l]) => <span key={s} className="flex items-center gap-1"><i className={`inline-block h-3 w-3 rounded ${COLOR[s]}`} />{l}</span>)}
      </div>
      <div className="overflow-x-auto">
        <table className="border-collapse text-[11px]">
          <thead>
            <tr>
              <th className="sticky left-0 z-10 bg-background p-1 text-left">Имот</th>
              {list.map(d => <th key={d} className="min-w-7 p-1 font-normal">{d.slice(8)}<br /><span className="text-muted-foreground">{d.slice(5, 7)}</span></th>)}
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
                        className={`h-7 w-full border border-background ${item ? COLOR[item.source] : 'bg-muted hover:bg-accent'}${overlap ? ' ring-2 ring-inset ring-red-600' : ''}`}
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
    </div>
  )
}
