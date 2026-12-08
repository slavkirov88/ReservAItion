import { overlaps } from './dates'
import type { OccupancyItem, Source } from './types'

export interface Conflict { a: OccupancyItem; b: OccupancyItem; key: string }

const NAME: Record<Source, string> = {
  direct: 'Директна', hold: 'Задържана', booking: 'Booking', airbnb: 'Airbnb', manual: 'Затворено',
}

export function findConflicts(items: OccupancyItem[]): Conflict[] {
  const out: Conflict[] = []
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i], b = items[j]
      if (a.source === 'manual' && b.source === 'manual') continue
      if (!overlaps(a, b)) continue
      const key = [a, b].map(x => `${x.source}:${x.refId}`).sort().join('|')
      out.push({ a, b, key })
    }
  }
  return out
}

export function conflictMessage(propertyName: string, c: Conflict): string {
  const start = c.a.start > c.b.start ? c.a.start : c.b.start
  const end = c.a.end < c.b.end ? c.a.end : c.b.end
  return `${propertyName}: ${NAME[c.a.source]} (${c.a.label}) и ${NAME[c.b.source]} (${c.b.label}) се застъпват ${start} до ${end}. Външната резервация е потвърдена с госта, реши коя да отпадне.`
}

/**
 * Първият елемент, който застъпва [start, end). Дните на напускане и пристигане могат да съвпадат (end е изключителен).
 * `selfId` изключва самата резервация (директна или задържана), когато се променят нейните дати или имот.
 */
export function findClash(items: OccupancyItem[], range: { start: string; end: string }, selfId?: string): OccupancyItem | undefined {
  return items.find(i => !(selfId && (i.source === 'direct' || i.source === 'hold') && i.refId === selfId) && overlaps(i, range))
}
