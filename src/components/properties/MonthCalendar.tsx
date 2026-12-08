'use client'
import { monthGrid } from '@/lib/hub/date-range'
import type { OccupancyItem } from '@/lib/hub/types'
import { COLOR, isWeekendDay } from './CalendarGrid'

const WEEKDAYS = ['Пон', 'Вт', 'Сря', 'Чет', 'Пет', 'Съб', 'Нед']

export function MonthCalendar({ year, month, items, today, onFree, onItem }: {
  year: number
  month: number
  items: OccupancyItem[]
  today: string
  onFree: (day: string) => void
  onItem: (item: OccupancyItem) => void
}) {
  const { weeks } = monthGrid(year, month)
  return (
    <div className="max-w-3xl">
      <div className="grid grid-cols-7 gap-px text-center text-xs text-muted-foreground">
        {WEEKDAYS.map(w => <span key={w} className="py-1">{w}</span>)}
      </div>
      <div className="grid grid-cols-7 gap-px">
        {weeks.flat().map(({ date, inMonth }) => {
          if (!inMonth) return <div key={date} className="min-h-16 bg-muted/30" />
          const covering = items.filter(i => date >= i.start && date < i.end)
          const item = covering[0]
          const overlap = covering.length > 1
          const showLabel = !!item && (date === item.start || date.endsWith('-01') || new Date(date + 'T00:00:00Z').getUTCDay() === 1)
          return (
            <button
              key={date} type="button"
              title={item ? covering.map(i => `${i.label} (${i.start} до ${i.end})`).join(' + ') + (overlap ? ' - застъпване!' : '') : `Свободно ${date}`}
              onClick={() => item ? onItem(item) : onFree(date)}
              className={`flex min-h-16 flex-col items-start p-1 text-left text-xs ${item ? `${COLOR[item.source]} text-white` : `${isWeekendDay(date) ? 'bg-muted/60' : 'bg-muted'} hover:bg-accent`}${overlap ? ' ring-2 ring-inset ring-red-600' : ''}${date === today ? ' outline outline-2 outline-primary' : ''}`}
            >
              <span className="font-medium">{Number(date.slice(8))}</span>
              {showLabel && <span className="w-full truncate">{item.label}</span>}
            </button>
          )
        })}
      </div>
    </div>
  )
}
