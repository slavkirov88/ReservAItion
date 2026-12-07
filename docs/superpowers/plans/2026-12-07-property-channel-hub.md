# Календарен хъб за имоти (Channel Hub) - план за изпълнение

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Един главен календар за имоти на Slav: директни резервации със задържане 24 ч, автоматично блокиране в Booking и Airbnb през iCal, и линкове само за четене за собственици и чистачки.

**Architecture:** Нов модул `src/lib/hub/` с чиста логика (дати, заетост, конфликти, задържания, график за чистачка, синхронизация), покрита с Jest тестове; тънки Next.js маршрути и два cron маршрута около нея; нови таблици в Supabase; нов раздел „Имоти" в таблото. Старият tenant-level iCal износ (`/api/ical/[apiKey]`) и живите клиенти не се пипат.

**Tech Stack:** Next.js 16 (App Router), TypeScript, Supabase (`@supabase/supabase-js`, `@supabase/ssr`), Jest (`next/jest`), zod 4, Vercel cron, Telegram (`sendTelegram` от `src/lib/lead-notify.ts`).

**Спецификация:** `docs/superpowers/specs/2026-12-07-property-channel-hub-design.md`

**Конвенции за целия план**
- Работната папка е `C:\Users\mariy\Documents\Projects\ReservAItion`. Тестове: `npx jest <път>`.
- В `src/lib/hub/*` само **относителни импорти** (`./dates`), както в съществуващите тестове.
- Всеки commit завършва с реда `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- Всички дати са низове `YYYY-MM-DD`; край (`end`) е **изключителен** (денят на напускане), както в `generateICalFeed`.
- Новите таблици не са в `Database` типа, затова хъб кодът ползва **нетипизиран** клиент (`serviceDb()` / `requireTenant().db`).
- ⚠️ `serviceDb()` заобикаля RLS. В маршрути за влязъл потребител ползвай `requireTenant().db` (сесиен клиент, RLS важи), не `serviceDb()`.

**Отклонения от спецификацията (одобрени чрез този план, обновяват се в Task 1):**
1. Вместо `owner_view_token` / `cleaner_token` в `properties` има таблица `hub_links` (токен + филтър по имоти или група), защото чистачката получава линк за **група** имоти.
2. Допълнителна таблица `hub_alerts` за да не се повтаря една и съща Telegram аларма на всеки 10 минути.
3. Отворен въпрос „Vercel план" е решен: `vercel.json` вече има cron `*/15 * * * *` (`clock-availability`), което Hobby не позволява, значи планът е Pro. Потвърди при първия деплой.

---

## Файлова карта

**Създавам:**
| Файл | Отговорност |
|---|---|
| `supabase/migrations/013_property_hub.sql` | Таблици, колони, RLS, grants |
| `src/lib/hub/types.ts` | Общи типове (`Channel`, `Source`, `OccupancyItem`, `GuestPrep`) |
| `src/lib/hub/dates.ts` | Дати като низове: add, nights, overlaps, monday, Sofia днес |
| `src/lib/hub/ical-import.ts` | Безопасен парсер на външен `.ics` |
| `src/lib/hub/occupancy.ts` | Заетост на имот + събития за износен линк |
| `src/lib/hub/conflicts.ts` | Застъпвания и текст на алармата |
| `src/lib/hub/holds.ts` | Срок на задържане, напомняния, текст за капаро |
| `src/lib/hub/cleaning.ts` | График за чистачка |
| `src/lib/hub/sync.ts` | Ядро на синхронизацията с предпазители (инжектирани зависимости) |
| `src/lib/hub/cron-auth.ts` | Проверка на `CRON_SECRET` |
| `src/lib/hub/db.ts` | `serviceDb()`, `requireTenant()` |
| `src/lib/hub/occupancy-store.ts` | Зареждане на заетост и входове за график от базата |
| `src/lib/hub/sync-runner.ts` | Връзва `syncLink` към Supabase, fetch, Telegram, аларми |
| `src/app/api/cron/hub-sync/route.ts` | Cron на 10 мин |
| `src/app/api/cron/hub-holds/route.ts` | Cron на 5 мин |
| `src/app/api/hub-ical/[key]/[channel]/route.ts` | Износен линк на имот и канал |
| `src/app/api/hub/**` | API за таблото (имоти, календар, резервации, задържани, външни блокове, почиствания, линкове) |
| `src/app/v/[token]/page.tsx` | Публична страница за чистачка и собственик |
| `src/app/(dashboard)/properties/**` и `src/components/properties/**` | Таблото „Имоти" |

**Променям:** `src/types/database.ts` (статус `hold` и нови полета), `src/lib/supabase/middleware.ts` (публични пътища), `src/components/layout/AppSidebar.tsx` (навигация), `vercel.json` (cron-ове), екраните с етикети на статуси.

---

## Фаза 0: Подготовка

### Task 0: Клон и преглед на основата

**Files:** няма код.

- [ ] **Step 1: Клон**

```bash
git status --short
git checkout -b feat/property-hub
```
Очаквано: чист клон (спецификацията `docs/superpowers/specs/2026-12-07-property-channel-hub-design.md` може да е неследена).

- [ ] **Step 2: Базови тестове минават**

Run: `npx jest src/lib/lead-payload.test.ts`
Expected: PASS (потвърждава, че Jest работи).

- [ ] **Step 3: Къде са етикетите на статусите**

Run: `grep -rn "pending_payment" src --include=*.tsx --include=*.ts -l`
Запиши файловете. Новият статус `hold` трябва да се добави там в Task 17 Step 5 (етикет и цвят), иначе се показва празно.

- [ ] **Step 4: Commit спецификацията**

```bash
git add docs/superpowers/specs/2026-12-07-property-channel-hub-design.md docs/superpowers/plans/2026-12-07-property-channel-hub.md
git commit -m "docs: property channel hub spec and plan" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

## Фаза 1: Чиста логика (TDD)

### Task 1: Типове и дати

**Files:**
- Create: `src/lib/hub/types.ts`, `src/lib/hub/dates.ts`
- Test: `src/lib/hub/dates.test.ts`
- Modify: `docs/superpowers/specs/2026-12-07-property-channel-hub-design.md` (отклоненията от горе)

- [ ] **Step 1: Типове**

`src/lib/hub/types.ts`:
```ts
export type Channel = 'booking' | 'airbnb'
export type Source = 'direct' | 'hold' | 'booking' | 'airbnb' | 'manual'

/** end е изключителен (денят на напускане) */
export interface Interval { start: string; end: string }

export interface OccupancyItem extends Interval {
  source: Source
  refId: string
  label: string
}

export interface GuestPrep {
  adults: number | null
  children: number | null
  cot: boolean
  extraTowels: number
  extraSheets: number
  note: string
  /** false = брой гости непознат (външна резервация без добавени данни) */
  known: boolean
}

export const UNKNOWN_PREP: GuestPrep = {
  adults: null, children: null, cot: false, extraTowels: 0, extraSheets: 0, note: '', known: false,
}

export function prepFromInfo(info: Record<string, unknown> | null | undefined): GuestPrep {
  if (!info || typeof info.adults !== 'number') return { ...UNKNOWN_PREP, note: typeof info?.note === 'string' ? info.note : '' }
  return {
    adults: info.adults,
    children: typeof info.children === 'number' ? info.children : 0,
    cot: info.cot === true,
    extraTowels: typeof info.extraTowels === 'number' ? info.extraTowels : 0,
    extraSheets: typeof info.extraSheets === 'number' ? info.extraSheets : 0,
    note: typeof info.note === 'string' ? info.note : '',
    known: true,
  }
}
```

- [ ] **Step 2: Failing тест за дати**

`src/lib/hub/dates.test.ts`:
```ts
import { addDays, nightsBetween, overlaps, eachDay, mondayOf, todayInSofia } from './dates'

describe('dates', () => {
  it('addDays crosses month and year', () => {
    expect(addDays('2026-07-30', 3)).toBe('2026-08-02')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
  })
  it('nightsBetween', () => {
    expect(nightsBetween('2026-07-10', '2026-07-15')).toBe(5)
  })
  it('overlaps: checkout day is free for the next check-in', () => {
    expect(overlaps({ start: '2026-07-10', end: '2026-07-15' }, { start: '2026-07-15', end: '2026-07-18' })).toBe(false)
    expect(overlaps({ start: '2026-07-10', end: '2026-07-15' }, { start: '2026-07-14', end: '2026-07-18' })).toBe(true)
  })
  it('eachDay is end-exclusive', () => {
    expect(eachDay('2026-07-10', '2026-07-13')).toEqual(['2026-07-10', '2026-07-11', '2026-07-12'])
  })
  it('mondayOf returns the Monday of that week', () => {
    expect(mondayOf('2026-12-09')).toBe('2026-12-07') // сряда
    expect(mondayOf('2026-12-07')).toBe('2026-12-07')
    expect(mondayOf('2026-12-13')).toBe('2026-12-07') // неделя
  })
  it('todayInSofia returns YYYY-MM-DD', () => {
    expect(todayInSofia(new Date('2026-07-01T22:30:00Z'))).toBe('2026-07-02') // 01:30 в София
  })
})
```

- [ ] **Step 3: Run - трябва да падне**

Run: `npx jest src/lib/hub/dates.test.ts`
Expected: FAIL (`Cannot find module './dates'`).

- [ ] **Step 4: Имплементация**

`src/lib/hub/dates.ts`:
```ts
import type { Interval } from './types'

const DAY = 86_400_000

export function toMs(day: string): number {
  const [y, m, d] = day.split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}
export function fromMs(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10)
}
export function addDays(day: string, n: number): string {
  return fromMs(toMs(day) + n * DAY)
}
export function nightsBetween(start: string, end: string): number {
  return Math.round((toMs(end) - toMs(start)) / DAY)
}
export function overlaps(a: Interval, b: Interval): boolean {
  return a.start < b.end && b.start < a.end
}
export function eachDay(start: string, end: string): string[] {
  const out: string[] = []
  for (let d = start; d < end; d = addDays(d, 1)) out.push(d)
  return out
}
export function mondayOf(day: string): string {
  const dow = new Date(toMs(day)).getUTCDay() // 0 = неделя
  return addDays(day, -((dow + 6) % 7))
}
export function todayInSofia(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Sofia' }).format(now)
}
```

- [ ] **Step 5: Run - трябва да мине**

Run: `npx jest src/lib/hub/dates.test.ts`
Expected: PASS (6 теста).

- [ ] **Step 6: Обнови спецификацията** (отклоненията 1-3 от горе: `hub_links` вместо токени в `properties`, `hub_alerts`, Vercel планът е Pro). Редактирай раздели 4 и 14.

- [ ] **Step 7: Commit**

```bash
git add src/lib/hub docs/superpowers/specs
git commit -m "feat(hub): types and date helpers" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Безопасен парсер на външен календар

**Files:**
- Create: `src/lib/hub/ical-import.ts`, `src/lib/hub/__fixtures__/airbnb.ics`, `src/lib/hub/__fixtures__/booking.ics`
- Test: `src/lib/hub/ical-import.test.ts`

Файловете в `__fixtures__` са **представителни** (по документирания формат). В Етап 1 (Task 19) се заменят с реални износи от твоите екстранети.

- [ ] **Step 1: Фикстури**

`src/lib/hub/__fixtures__/airbnb.ics` (редовете завършват с CRLF; обикновен LF също минава през парсера):
```
BEGIN:VCALENDAR
PRODID:-//Airbnb Inc//Hosting Calendar 1.0//EN
CALSCALE:GREGORIAN
VERSION:2.0
BEGIN:VEVENT
DTEND;VALUE=DATE:20260715
DTSTART;VALUE=DATE:20260710
UID:1418fb94e984-8e1c5a7c0c5c@airbnb.com
DESCRIPTION:Reservation URL: https://www.airbnb.com/hosting/reservations/details/HMABCDEF\nPhone Number (Last 4 Digits): 1234
SUMMARY:Reserved
END:VEVENT
BEGIN:VEVENT
DTEND;VALUE=DATE:20260720
DTSTART;VALUE=DATE:20260718
UID:6fd2b1a8c9e0-77aa@airbnb.com
SUMMARY:Airbnb (Not available)
END:VEVENT
END:VCALENDAR
```

`src/lib/hub/__fixtures__/booking.ics`:
```
BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//Booking.com//Calendar//EN
BEGIN:VEVENT
UID:bk-20260801-1@booking.com
DTSTART;VALUE=DATE:20260801
DTEND;VALUE=DATE:20260805
SUMMARY:CLOSED - Not available
END:VEVENT
BEGIN:VEVENT
UID:bk-20260810-2@booking.com
DTSTART:20260810T000000Z
DTEND:20260812T000000Z
STATUS:CANCELLED
SUMMARY:CLOSED - Not available
END:VEVENT
END:VCALENDAR
```

- [ ] **Step 2: Failing тест**

`src/lib/hub/ical-import.test.ts`:
```ts
import { readFileSync } from 'fs'
import { join } from 'path'
import { parseExternalFeed } from './ical-import'

const fx = (n: string) => readFileSync(join(__dirname, '__fixtures__', n), 'utf8')

describe('parseExternalFeed', () => {
  it('parses an Airbnb feed (Reserved + Not available)', () => {
    const ev = parseExternalFeed(fx('airbnb.ics'))
    expect(ev).toEqual([
      { uid: '1418fb94e984-8e1c5a7c0c5c@airbnb.com', start: '2026-07-10', end: '2026-07-15' },
      { uid: '6fd2b1a8c9e0-77aa@airbnb.com', start: '2026-07-18', end: '2026-07-20' },
    ])
  })
  it('skips CANCELLED events (Booking)', () => {
    const ev = parseExternalFeed(fx('booking.ics'))
    expect(ev.map(e => e.uid)).toEqual(['bk-20260801-1@booking.com'])
  })
  it('turns a zero-length event into one night', () => {
    const ics = 'BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:x\nDTSTART;VALUE=DATE:20260901\nDTEND;VALUE=DATE:20260901\nEND:VEVENT\nEND:VCALENDAR'
    expect(parseExternalFeed(ics)[0]).toMatchObject({ start: '2026-09-01', end: '2026-09-02' })
  })
  it('throws on a non-calendar body (e.g. an HTML login page)', () => {
    expect(() => parseExternalFeed('<html><body>Login</body></html>')).toThrow(/iCalendar/)
  })
  it('returns [] for a valid calendar with no events', () => {
    expect(parseExternalFeed('BEGIN:VCALENDAR\nVERSION:2.0\nEND:VCALENDAR')).toEqual([])
  })
})
```

- [ ] **Step 3: Run - FAIL** (`npx jest src/lib/hub/ical-import.test.ts`).

- [ ] **Step 4: Имплементация**

`src/lib/hub/ical-import.ts`:
```ts
import { parseICalFeed } from '../ical'
import { addDays } from './dates'

export interface ExternalEvent { uid: string; start: string; end: string }

/**
 * Парсва външен календар. Хвърля, ако отговорът не е iCalendar документ
 * (напр. HTML страница за вход), за да не се приеме като „празен календар".
 */
export function parseExternalFeed(ics: string): ExternalEvent[] {
  if (!ics.includes('BEGIN:VCALENDAR')) throw new Error('Отговорът не е iCalendar документ')
  return parseICalFeed(ics)
    .filter(e => e.status.toUpperCase() !== 'CANCELLED')
    .map(e => ({
      uid: e.uid,
      start: e.dtstart,
      end: e.dtend > e.dtstart ? e.dtend : addDays(e.dtstart, 1),
    }))
}
```

- [ ] **Step 5: Run - PASS** (5 теста).

- [ ] **Step 6: Commit** `feat(hub): safe external ical parser`

---

### Task 3: Заетост и износни събития

**Files:**
- Create: `src/lib/hub/occupancy.ts`
- Test: `src/lib/hub/occupancy.test.ts`

- [ ] **Step 1: Failing тест**

```ts
import { buildOccupancy, feedEvents } from './occupancy'

const base = {
  reservations: [
    { id: 'r1', guest_name: 'Иван', check_in_date: '2026-07-10T00:00:00+00:00', check_out_date: '2026-07-14T00:00:00+00:00', status: 'confirmed' },
    { id: 'r2', guest_name: 'Мария', check_in_date: '2026-07-20', check_out_date: null, status: 'hold' },
    { id: 'r3', guest_name: 'Стоян', check_in_date: '2026-07-25', check_out_date: '2026-07-27', status: 'cancelled' },
    { id: 'r4', guest_name: 'Петър', check_in_date: '2026-07-28', check_out_date: '2026-07-30', status: 'inquiry' },
  ],
  external: [
    { id: 'e1', channel: 'airbnb' as const, start_date: '2026-08-01', end_date: '2026-08-04', removed_at: null },
    { id: 'e2', channel: 'booking' as const, start_date: '2026-08-10', end_date: '2026-08-12', removed_at: null },
    { id: 'e3', channel: 'booking' as const, start_date: '2026-08-15', end_date: '2026-08-17', removed_at: '2026-07-01T00:00:00Z' },
  ],
  manual: [{ id: 'm1', start_date: '2026-09-01', end_date: '2026-09-03', reason: 'Ремонт' }],
}

describe('buildOccupancy', () => {
  const items = buildOccupancy(base)
  it('counts only confirmed and hold reservations', () => {
    expect(items.filter(i => i.source === 'direct' || i.source === 'hold').map(i => i.refId)).toEqual(['r1', 'r2'])
  })
  it('slices timestamps to days and gives a null checkout one night', () => {
    expect(items.find(i => i.refId === 'r1')).toMatchObject({ start: '2026-07-10', end: '2026-07-14', source: 'direct' })
    expect(items.find(i => i.refId === 'r2')).toMatchObject({ start: '2026-07-20', end: '2026-07-21', source: 'hold' })
  })
  it('ignores removed external blocks', () => {
    expect(items.some(i => i.refId === 'e3')).toBe(false)
  })
  it('includes manual blocks and sorts by start', () => {
    expect(items.some(i => i.source === 'manual')).toBe(true)
    const starts = items.map(i => i.start)
    expect([...starts].sort()).toEqual(starts)
  })
})

describe('feedEvents', () => {
  const items = buildOccupancy(base)
  it('Booking feed omits Booking-origin items (no echo loop) but has Airbnb ones', () => {
    const ev = feedEvents('booking', items)
    expect(ev.some(e => e.uid.includes('booking-e2'))).toBe(false)
    expect(ev.some(e => e.uid.includes('airbnb-e1'))).toBe(true)
    expect(ev.some(e => e.uid.includes('direct-r1'))).toBe(true)
  })
  it('Airbnb feed is the mirror image', () => {
    const ev = feedEvents('airbnb', items)
    expect(ev.some(e => e.uid.includes('airbnb-e1'))).toBe(false)
    expect(ev.some(e => e.uid.includes('booking-e2'))).toBe(true)
  })
  it('exposes no guest data: summary is always "Заето"', () => {
    for (const e of feedEvents('booking', items)) {
      expect(e.summary).toBe('Заето')
      expect(e.description ?? '').toBe('')
    }
  })
})
```

- [ ] **Step 2: Run - FAIL.**

- [ ] **Step 3: Имплементация**

`src/lib/hub/occupancy.ts`:
```ts
import type { ICalEvent } from '../ical'
import { addDays } from './dates'
import type { Channel, OccupancyItem } from './types'

export interface ReservationInput {
  id: string
  guest_name: string
  check_in_date: string
  check_out_date: string | null
  status: string
}
export interface ExternalBlockInput {
  id: string
  channel: Channel
  start_date: string
  end_date: string
  removed_at: string | null
}
export interface ManualBlockInput {
  id: string
  start_date: string
  end_date: string
  reason: string | null
}

export function buildOccupancy(input: {
  reservations: ReservationInput[]
  external: ExternalBlockInput[]
  manual: ManualBlockInput[]
}): OccupancyItem[] {
  const out: OccupancyItem[] = []

  for (const r of input.reservations) {
    if (r.status !== 'confirmed' && r.status !== 'hold') continue
    const start = r.check_in_date.slice(0, 10)
    let end = r.check_out_date ? r.check_out_date.slice(0, 10) : addDays(start, 1)
    if (end <= start) end = addDays(start, 1)
    out.push({ start, end, source: r.status === 'hold' ? 'hold' : 'direct', refId: r.id, label: r.guest_name })
  }
  for (const e of input.external) {
    if (e.removed_at) continue
    out.push({ start: e.start_date.slice(0, 10), end: e.end_date.slice(0, 10), source: e.channel, refId: e.id, label: e.channel === 'airbnb' ? 'Airbnb' : 'Booking' })
  }
  for (const m of input.manual) {
    out.push({ start: m.start_date.slice(0, 10), end: m.end_date.slice(0, 10), source: 'manual', refId: m.id, label: m.reason || 'Затворено' })
  }
  return out.sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end))
}

/** Събития за износния линк на канала: всичко, освен собствените му елементи. */
export function feedEvents(channel: Channel, items: OccupancyItem[]): ICalEvent[] {
  return items
    .filter(i => i.source !== channel)
    .map(i => ({
      uid: `hub-${i.source}-${i.refId}@reservaition`,
      summary: 'Заето',
      dtstart: i.start,
      dtend: i.end,
      description: '',
      status: 'CONFIRMED',
    }))
}
```

- [ ] **Step 4: Run - PASS.** **Step 5: Commit** `feat(hub): occupancy and per-channel feed events`

---

### Task 4: Конфликти

**Files:** Create `src/lib/hub/conflicts.ts`; Test `src/lib/hub/conflicts.test.ts`

- [ ] **Step 1: Failing тест**

```ts
import { findConflicts, conflictMessage } from './conflicts'
import type { OccupancyItem } from './types'

const mk = (source: OccupancyItem['source'], refId: string, start: string, end: string, label = 'x'): OccupancyItem =>
  ({ source, refId, start, end, label })

describe('findConflicts', () => {
  it('finds a Booking block overlapping a direct reservation', () => {
    const c = findConflicts([mk('direct', 'r1', '2026-07-10', '2026-07-14', 'Иван'), mk('booking', 'e1', '2026-07-12', '2026-07-15')])
    expect(c).toHaveLength(1)
    expect(c[0].key).toBe('booking:e1|direct:r1')
  })
  it('back-to-back stays are not conflicts', () => {
    expect(findConflicts([mk('direct', 'r1', '2026-07-10', '2026-07-14'), mk('airbnb', 'e1', '2026-07-14', '2026-07-16')])).toEqual([])
  })
  it('Booking vs Airbnb overlap is a conflict', () => {
    expect(findConflicts([mk('booking', 'a', '2026-08-01', '2026-08-05'), mk('airbnb', 'b', '2026-08-03', '2026-08-06')])).toHaveLength(1)
  })
  it('two manual blocks overlapping are fine', () => {
    expect(findConflicts([mk('manual', 'a', '2026-08-01', '2026-08-05'), mk('manual', 'b', '2026-08-03', '2026-08-06')])).toEqual([])
  })
  it('a manual block over a reservation is a conflict', () => {
    expect(findConflicts([mk('manual', 'a', '2026-08-01', '2026-08-05'), mk('direct', 'b', '2026-08-03', '2026-08-06')])).toHaveLength(1)
  })
})

describe('conflictMessage', () => {
  it('names the property, dates and both sources', () => {
    const [c] = findConflicts([mk('direct', 'r1', '2026-07-10', '2026-07-14', 'Иван'), mk('booking', 'e1', '2026-07-12', '2026-07-15')])
    const m = conflictMessage('Студио 1', c)
    expect(m).toContain('Студио 1')
    expect(m).toContain('Booking')
    expect(m).toContain('Иван')
    expect(m).toContain('2026-07-12')
  })
})
```

- [ ] **Step 2: Run - FAIL.**

- [ ] **Step 3: Имплементация**

```ts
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
```

- [ ] **Step 4: Run - PASS.** **Step 5: Commit** `feat(hub): conflict detection`

---

### Task 5: Задържане, напомняния, текст за капаро

**Files:** Create `src/lib/hub/holds.ts`; Test `src/lib/hub/holds.test.ts`

- [ ] **Step 1: Failing тест**

```ts
import { holdExpiresAt, isExpired, reminderToSend, depositMessage, HOLD_HOURS } from './holds'

const H = 3_600_000
const t0 = new Date('2026-07-01T10:00:00Z')

describe('holds', () => {
  it('expires 24 hours after creation', () => {
    expect(HOLD_HOURS).toBe(24)
    expect(holdExpiresAt(t0)).toBe('2026-07-02T10:00:00.000Z')
  })
  it('isExpired', () => {
    expect(isExpired('2026-07-02T10:00:00.000Z', new Date(t0.getTime() + 24 * H))).toBe(true)
    expect(isExpired('2026-07-02T10:00:00.000Z', new Date(t0.getTime() + 23 * H))).toBe(false)
  })
  it('sends the 12h reminder once, then the 22h reminder once', () => {
    const exp = holdExpiresAt(t0)
    const at = (h: number) => new Date(t0.getTime() + h * H)
    expect(reminderToSend(exp, at(5), 0)).toBeNull()
    expect(reminderToSend(exp, at(12), 0)).toBe(1)
    expect(reminderToSend(exp, at(13), 1)).toBeNull()
    expect(reminderToSend(exp, at(22), 1)).toBe(2)
    expect(reminderToSend(exp, at(23), 2)).toBeNull()
  })
  it('skips straight to the 22h reminder if the 12h one was missed', () => {
    const exp = holdExpiresAt(t0)
    expect(reminderToSend(exp, new Date(t0.getTime() + 22.5 * H), 0)).toBe(2)
  })
  it('no reminder once expired', () => {
    expect(reminderToSend(holdExpiresAt(t0), new Date(t0.getTime() + 25 * H), 0)).toBeNull()
  })
  it('depositMessage contains guest, amount, iban and the property', () => {
    const m = depositMessage({
      guestName: 'Иван', property: 'Студио 1', checkIn: '2026-07-10', checkOut: '2026-07-14',
      amount: 150, iban: 'BG00TEST00000000000000', bankName: 'Банка', company: 'СЛАМАР ЕООД',
      expiresAt: holdExpiresAt(t0),
    })
    for (const s of ['Иван', 'Студио 1', '150', 'BG00TEST00000000000000', '4 нощувки']) expect(m).toContain(s)
  })
})
```

- [ ] **Step 2: Run - FAIL.**

- [ ] **Step 3: Имплементация**

```ts
import { nightsBetween } from './dates'

export const HOLD_HOURS = 24
const H = 3_600_000

export function holdExpiresAt(now: Date): string {
  return new Date(now.getTime() + HOLD_HOURS * H).toISOString()
}
export function isExpired(expiresAt: string, now: Date): boolean {
  return Date.parse(expiresAt) <= now.getTime()
}
/** Връща кой етап да се изпрати (1 = на 12-ия час, 2 = на 22-рия) или null. */
export function reminderToSend(expiresAt: string, now: Date, stage: number): 1 | 2 | null {
  const left = Date.parse(expiresAt) - now.getTime()
  if (left <= 0) return null
  if (left <= 2 * H && stage < 2) return 2
  if (left <= 12 * H && stage < 1) return 1
  return null
}

function sofia(iso: string): string {
  return new Intl.DateTimeFormat('bg-BG', {
    timeZone: 'Europe/Sofia', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
  }).format(new Date(iso))
}

export function depositMessage(p: {
  guestName: string; property: string; checkIn: string; checkOut: string
  amount: number | null; iban: string; bankName: string; company: string; expiresAt: string
}): string {
  const nights = nightsBetween(p.checkIn, p.checkOut)
  const nightsText = nights === 1 ? '1 нощувка' : `${nights} нощувки`
  const amount = p.amount != null ? `${p.amount} €` : 'уговореното капаро'
  return [
    `Здравейте, ${p.guestName}!`,
    `Запазих ${p.property} за ${p.checkIn} до ${p.checkOut} (${nightsText}).`,
    `За потвърждение е нужно капаро ${amount} до ${sofia(p.expiresAt)} часа.`,
    `Банкова сметка: ${p.iban}${p.bankName ? ` (${p.bankName})` : ''}, получател ${p.company}. Основание: ${p.checkIn}.`,
    `След този срок датите се освобождават.`,
  ].join('\n')
}
```

- [ ] **Step 4: Run - PASS.** **Step 5: Commit** `feat(hub): hold expiry, reminders and deposit message`

---

### Task 6: График за чистачка

**Files:** Create `src/lib/hub/cleaning.ts`; Test `src/lib/hub/cleaning.test.ts`

Правило за междинно почистване (от спецификацията): денят на пристигане е ден 1, първото е на ден 4 (`start + 3`), повтаря се през 4 дни, и само докато денят е най-късно `end - 2` (т.е. престой над 4 нощи).

- [ ] **Step 1: Failing тест**

```ts
import { buildCleaningSchedule } from './cleaning'
import { UNKNOWN_PREP, type GuestPrep } from './types'

const prep = (adults: number, extra: Partial<GuestPrep> = {}): GuestPrep =>
  ({ adults, children: 0, cot: false, extraTowels: 0, extraSheets: 0, note: '', known: true, ...extra })
const stay = (id: string, propertyId: string, start: string, end: string, p = UNKNOWN_PREP) =>
  ({ id, propertyId, start, end, source: 'direct' as const, label: id, prep: p })

const W = { from: '2026-07-06', to: '2026-07-13' }

describe('buildCleaningSchedule', () => {
  it('creates a turnover on checkout day and flags a same-day arrival', () => {
    const jobs = buildCleaningSchedule(
      [stay('a', 'p1', '2026-07-01', '2026-07-08'), stay('b', 'p1', '2026-07-08', '2026-07-10', prep(2, { children: 1, cot: true }))],
      [], W.from, W.to,
    )
    const t = jobs.find(j => j.kind === 'turnover' && j.date === '2026-07-08')!
    expect(t.sameDayArrival).toBe(true)
    expect(t.prep).toMatchObject({ adults: 2, children: 1, cot: true })
    expect(t.prepFor).toBe('arrival')
  })
  it('turnover without same-day arrival still shows the next arrival', () => {
    const jobs = buildCleaningSchedule(
      [stay('a', 'p1', '2026-07-01', '2026-07-08'), stay('b', 'p1', '2026-07-11', '2026-07-12', prep(3))],
      [], W.from, W.to,
    )
    const t = jobs.find(j => j.date === '2026-07-08')!
    expect(t.sameDayArrival).toBe(false)
    expect(t.prepDate).toBe('2026-07-11')
  })
  it('mid-stay cleaning on day 4 for a 5-night stay (arrival day = day 1)', () => {
    const jobs = buildCleaningSchedule([stay('a', 'p1', '2026-07-06', '2026-07-11', prep(2))], [], W.from, W.to)
    expect(jobs.filter(j => j.kind === 'midstay').map(j => j.date)).toEqual(['2026-07-09'])
  })
  it('no mid-stay for a 4-night stay', () => {
    const jobs = buildCleaningSchedule([stay('a', 'p1', '2026-07-06', '2026-07-10')], [], W.from, W.to)
    expect(jobs.some(j => j.kind === 'midstay')).toBe(false)
  })
  it('repeats mid-stay every 4 days on a 9-night stay', () => {
    const jobs = buildCleaningSchedule([stay('a', 'p1', '2026-07-01', '2026-07-10')], [], '2026-07-01', '2026-07-31')
    expect(jobs.filter(j => j.kind === 'midstay').map(j => j.date)).toEqual(['2026-07-04', '2026-07-08'])
  })
  it('includes manual extra cleanings with their note and time', () => {
    const jobs = buildCleaningSchedule([], [{ id: 't1', propertyId: 'p1', date: '2026-07-09', time: '12:00', note: 'по желание на госта' }], W.from, W.to)
    expect(jobs).toHaveLength(1)
    expect(jobs[0]).toMatchObject({ kind: 'extra', time: '12:00', note: 'по желание на госта' })
  })
  it('excludes jobs outside the range', () => {
    expect(buildCleaningSchedule([stay('a', 'p1', '2026-06-01', '2026-06-05')], [], W.from, W.to)).toEqual([])
  })
  it('unknown guests pass through as known=false', () => {
    const [t] = buildCleaningSchedule([stay('a', 'p1', '2026-07-01', '2026-07-08'), stay('b', 'p1', '2026-07-08', '2026-07-09')], [], W.from, W.to)
    expect(t.prep?.known).toBe(false)
  })
  it('sorts by date, then time, then property', () => {
    const jobs = buildCleaningSchedule(
      [stay('a', 'p2', '2026-07-01', '2026-07-08'), stay('b', 'p1', '2026-07-02', '2026-07-08')],
      [{ id: 't', propertyId: 'p1', date: '2026-07-08', time: '09:00', note: '' }], W.from, W.to,
    )
    expect(jobs.map(j => `${j.date}|${j.propertyId}|${j.kind}`)).toEqual([
      '2026-07-08|p1|extra', '2026-07-08|p1|turnover', '2026-07-08|p2|turnover',
    ])
  })
})
```

- [ ] **Step 2: Run - FAIL.**

- [ ] **Step 3: Имплементация**

```ts
import { addDays } from './dates'
import type { GuestPrep } from './types'

export interface StayInput {
  id: string
  propertyId: string
  start: string
  end: string
  source: 'direct' | 'booking' | 'airbnb'
  label: string
  prep: GuestPrep
}
export interface ManualTaskInput {
  id: string
  propertyId: string
  date: string
  time: string | null
  note: string
}
export type JobKind = 'turnover' | 'midstay' | 'extra'
export interface CleaningJob {
  date: string
  propertyId: string
  kind: JobKind
  time: string | null
  note: string
  sameDayArrival: boolean
  /** за кого се чисти: гостите на следващото пристигане (turnover) или тези в имота (midstay) */
  prep: GuestPrep | null
  prepFor: 'arrival' | 'inhouse' | null
  prepDate: string | null
  stayId: string | null
}

export function buildCleaningSchedule(
  stays: StayInput[], manual: ManualTaskInput[], from: string, to: string,
): CleaningJob[] {
  const inRange = (d: string) => d >= from && d < to
  const jobs: CleaningJob[] = []
  const byProp = new Map<string, StayInput[]>()
  for (const s of [...stays].sort((a, b) => a.start.localeCompare(b.start))) {
    byProp.set(s.propertyId, [...(byProp.get(s.propertyId) ?? []), s])
  }

  for (const s of stays) {
    if (inRange(s.end)) {
      const next = (byProp.get(s.propertyId) ?? []).find(x => x.id !== s.id && x.start >= s.end)
      jobs.push({
        date: s.end, propertyId: s.propertyId, kind: 'turnover', time: null, note: '',
        sameDayArrival: next?.start === s.end,
        prep: next?.prep ?? null, prepFor: next ? 'arrival' : null, prepDate: next?.start ?? null, stayId: s.id,
      })
    }
    // Междинно: ден 1 = пристигане, първо на ден 4 (start+3), после през 4 дни, само за престой над 4 нощи
    for (let d = addDays(s.start, 3); d <= addDays(s.end, -2); d = addDays(d, 4)) {
      if (!inRange(d)) continue
      jobs.push({
        date: d, propertyId: s.propertyId, kind: 'midstay', time: null, note: 'междинно почистване',
        sameDayArrival: false, prep: s.prep, prepFor: 'inhouse', prepDate: null, stayId: s.id,
      })
    }
  }

  for (const t of manual) {
    if (!inRange(t.date)) continue
    jobs.push({
      date: t.date, propertyId: t.propertyId, kind: 'extra', time: t.time, note: t.note,
      sameDayArrival: false, prep: null, prepFor: null, prepDate: null, stayId: null,
    })
  }

  return jobs.sort((a, b) =>
    a.date.localeCompare(b.date)
    || (a.time ?? '99:99').localeCompare(b.time ?? '99:99')
    || a.propertyId.localeCompare(b.propertyId)
    || a.kind.localeCompare(b.kind))
}
```
Проверка на последния тест: на `2026-07-08` за `p1`: `extra` (време 09:00) идва преди `turnover` (без време = `99:99`), после `p2`. Съвпада с очакването.

- [ ] **Step 4: Run - PASS.** **Step 5: Commit** `feat(hub): cleaning schedule with mid-stay and manual tasks`

---

### Task 7: Ядро на синхронизацията с предпазители

**Files:** Create `src/lib/hub/sync.ts`; Test `src/lib/hub/sync.test.ts`

- [ ] **Step 1: Failing тест**

```ts
import { syncLink, type SyncDeps, type LinkRow, type StoredBlock } from './sync'

const link: LinkRow = { id: 'l1', property_id: 'p1', channel: 'booking', url: 'https://x/cal.ics', fail_count: 0 }
const cal = (events: string) => `BEGIN:VCALENDAR\nVERSION:2.0\n${events}\nEND:VCALENDAR`
const ev = (uid: string, s: string, e: string) =>
  `BEGIN:VEVENT\nUID:${uid}\nDTSTART;VALUE=DATE:${s}\nDTEND;VALUE=DATE:${e}\nEND:VEVENT`

function deps(body: string | Error, stored: StoredBlock[] = []) {
  const calls = { saved: null as null | { upserts: unknown[]; removedUids: string[] }, failures: 0, notes: [] as string[] }
  const d: SyncDeps = {
    fetchText: async () => { if (body instanceof Error) throw body; return body },
    loadBlocks: async () => stored,
    saveResult: async (_l, r) => { calls.saved = r },
    markFailure: async (l) => { calls.failures++; return l.fail_count + 1 },
    notify: async (m) => { calls.notes.push(m) },
  }
  return { d, calls }
}
const TODAY = '2026-07-01'
const stored = (uid: string, s: string, e: string, removed: string | null = null): StoredBlock => ({ uid, start_date: s, end_date: e, removed_at: removed })

describe('syncLink', () => {
  it('adds new events', async () => {
    const { d, calls } = deps(cal(ev('a', '20260710', '20260715')))
    const r = await syncLink(link, d, TODAY)
    expect(r).toMatchObject({ status: 'ok', added: 1, changed: 0, removed: 0 })
    expect(calls.saved?.upserts).toHaveLength(1)
  })
  it('detects changed dates', async () => {
    const { d } = deps(cal(ev('a', '20260710', '20260716')), [stored('a', '2026-07-10', '2026-07-15')])
    expect(await syncLink(link, d, TODAY)).toMatchObject({ status: 'ok', added: 0, changed: 1 })
  })
  it('restores a previously removed event that came back', async () => {
    const { d } = deps(cal(ev('a', '20260710', '20260715')), [stored('a', '2026-07-10', '2026-07-15', '2026-06-01T00:00:00Z')])
    expect(await syncLink(link, d, TODAY)).toMatchObject({ status: 'ok', changed: 1 })
  })
  it('removes events that disappeared (cancellation)', async () => {
    const { d, calls } = deps(cal(ev('b', '20260801', '20260803')), [stored('a', '2026-07-10', '2026-07-15'), stored('b', '2026-08-01', '2026-08-03')])
    const r = await syncLink(link, d, TODAY)
    expect(r).toMatchObject({ status: 'ok', removed: 1 })
    expect(calls.saved?.removedUids).toEqual(['a'])
  })
  it('does not touch past blocks when they vanish from the feed', async () => {
    const { d, calls } = deps(cal(''), [stored('old', '2026-05-01', '2026-05-05')])
    await syncLink(link, d, TODAY)
    expect(calls.saved?.removedUids).toEqual([])
  })
  it('network error: keeps data, records failure', async () => {
    const { d, calls } = deps(new Error('HTTP 503'), [stored('a', '2026-07-10', '2026-07-15')])
    const r = await syncLink(link, d, TODAY)
    expect(r).toMatchObject({ status: 'failed', failCount: 1 })
    expect(calls.saved).toBeNull()
  })
  it('HTML instead of a calendar is a failure, never an empty calendar', async () => {
    const { d, calls } = deps('<html>login</html>', [stored('a', '2026-07-10', '2026-07-15')])
    expect((await syncLink(link, d, TODAY)).status).toBe('failed')
    expect(calls.saved).toBeNull()
  })
  it('a suspicious empty feed is held back on the first two tries', async () => {
    const { d, calls } = deps(cal(''), [stored('a', '2026-07-10', '2026-07-15')])
    expect((await syncLink({ ...link, fail_count: 0 }, d, TODAY)).status).toBe('failed')
    expect((await syncLink({ ...link, fail_count: 1 }, d, TODAY)).status).toBe('failed')
    expect(calls.saved).toBeNull()
  })
  it('an empty feed is accepted on the third consecutive try', async () => {
    const { d, calls } = deps(cal(''), [stored('a', '2026-07-10', '2026-07-15')])
    const r = await syncLink({ ...link, fail_count: 2 }, d, TODAY)
    expect(r).toMatchObject({ status: 'ok', removed: 1 })
    expect(calls.saved?.removedUids).toEqual(['a'])
  })
  it('sends a Telegram alert exactly when failures reach 3', async () => {
    const e = new Error('HTTP 500')
    const a = deps(e); await syncLink({ ...link, fail_count: 1 }, a.d, TODAY)
    const b = deps(e); await syncLink({ ...link, fail_count: 2 }, b.d, TODAY)
    const c = deps(e); await syncLink({ ...link, fail_count: 3 }, c.d, TODAY)
    expect(a.calls.notes).toHaveLength(0)
    expect(b.calls.notes).toHaveLength(1)
    expect(c.calls.notes).toHaveLength(0)
  })
})
```

- [ ] **Step 2: Run - FAIL.**

- [ ] **Step 3: Имплементация**

```ts
import { parseExternalFeed, type ExternalEvent } from './ical-import'
import type { Channel } from './types'

export const FAIL_ALERT_AT = 3
export const EMPTY_ACCEPT_AFTER = 3

export interface LinkRow { id: string; property_id: string; channel: Channel; url: string; fail_count: number }
export interface StoredBlock { uid: string; start_date: string; end_date: string; removed_at: string | null }

export interface SyncDeps {
  fetchText(url: string): Promise<string>
  loadBlocks(link: LinkRow): Promise<StoredBlock[]>
  saveResult(link: LinkRow, r: { upserts: ExternalEvent[]; removedUids: string[] }): Promise<void>
  /** записва неуспех и връща новия брой поредни неуспехи */
  markFailure(link: LinkRow, reason: string): Promise<number>
  notify(message: string): Promise<void>
}

export type SyncOutcome =
  | { status: 'ok'; added: number; changed: number; removed: number }
  | { status: 'failed'; reason: string; failCount: number }

async function fail(link: LinkRow, deps: SyncDeps, reason: string): Promise<SyncOutcome> {
  const failCount = await deps.markFailure(link, reason)
  if (failCount === FAIL_ALERT_AT) {
    await deps.notify(`Календарът ${link.channel} не се тегли от ${failCount} опита (≈30 мин): ${reason}. Пазя последните добри данни.`)
  }
  return { status: 'failed', reason, failCount }
}

export async function syncLink(link: LinkRow, deps: SyncDeps, today: string): Promise<SyncOutcome> {
  let events: ExternalEvent[]
  try {
    events = parseExternalFeed(await deps.fetchText(link.url))
  } catch (e) {
    return fail(link, deps, e instanceof Error ? e.message : String(e))
  }

  const stored = await deps.loadBlocks(link)
  const active = stored.filter(b => !b.removed_at && b.end_date >= today)

  // Празен отговор при известни бъдещи блокове: вероятно грешка на платформата.
  if (events.length === 0 && active.length > 0 && link.fail_count + 1 < EMPTY_ACCEPT_AFTER) {
    return fail(link, deps, 'празен календар при съществуващи резервации')
  }

  const byUid = new Map(stored.map(b => [b.uid, b]))
  const upserts = events.filter(e => {
    const s = byUid.get(e.uid)
    return !s || !!s.removed_at || s.start_date !== e.start || s.end_date !== e.end
  })
  const seen = new Set(events.map(e => e.uid))
  const removedUids = active.filter(b => !seen.has(b.uid)).map(b => b.uid)

  await deps.saveResult(link, { upserts, removedUids })
  return {
    status: 'ok',
    added: upserts.filter(e => !byUid.has(e.uid)).length,
    changed: upserts.filter(e => byUid.has(e.uid)).length,
    removed: removedUids.length,
  }
}
```

- [ ] **Step 4: Run - PASS** (10 теста). **Step 5: Run всички хъб тестове:** `npx jest src/lib/hub` → PASS.

- [ ] **Step 6: Commit** `feat(hub): sync core with failure and empty-feed safeguards`

---

## Фаза 2: База данни

### Task 8: Миграция

**Files:** Create `supabase/migrations/013_property_hub.sql`; Modify `src/types/database.ts`

- [ ] **Step 1: Миграция** (следва `supabase/TEMPLATE-new-table.sql`: GRANT към `authenticated` и `service_role`, без `anon`, плюс RLS)

```sql
-- 013_property_hub.sql: календарен хъб за имоти
-- Нови таблици: properties, channel_links, external_blocks, cleaning_tasks, hub_links, hub_alerts.
-- Разширява reservations (статус 'hold', полета за чистачка) и blocked_dates (property_id).

CREATE TABLE IF NOT EXISTS properties (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name text NOT NULL,
  group_label text,
  capacity integer,
  default_checkin_time text NOT NULL DEFAULT '14:00',
  default_checkout_time text NOT NULL DEFAULT '11:00',
  ical_key text NOT NULL UNIQUE
    DEFAULT replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS properties_tenant_idx ON properties(tenant_id);

CREATE TABLE IF NOT EXISTS channel_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  property_id uuid NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  channel text NOT NULL CHECK (channel IN ('booking', 'airbnb')),
  url text NOT NULL,
  last_synced_at timestamptz,
  last_ok_at timestamptz,
  fail_count integer NOT NULL DEFAULT 0,
  last_error text,
  UNIQUE (property_id, channel)
);

CREATE TABLE IF NOT EXISTS external_blocks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  property_id uuid NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  channel text NOT NULL CHECK (channel IN ('booking', 'airbnb')),
  uid text NOT NULL,
  start_date date NOT NULL,
  end_date date NOT NULL,
  removed_at timestamptz,
  guest_info jsonb NOT NULL DEFAULT '{}'::jsonb,
  first_seen_at timestamptz DEFAULT now(),
  UNIQUE (property_id, channel, uid)
);
CREATE INDEX IF NOT EXISTS external_blocks_prop_idx ON external_blocks(property_id, start_date);

CREATE TABLE IF NOT EXISTS cleaning_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  property_id uuid NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  task_date date NOT NULL,
  task_time text,
  note text NOT NULL DEFAULT '',
  reservation_id uuid REFERENCES reservations(id) ON DELETE SET NULL,
  created_at timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS cleaning_tasks_prop_idx ON cleaning_tasks(property_id, task_date);

CREATE TABLE IF NOT EXISTS hub_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE
    DEFAULT replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
  kind text NOT NULL CHECK (kind IN ('cleaner', 'owner')),
  label text NOT NULL DEFAULT '',
  property_ids uuid[] NOT NULL DEFAULT '{}',
  group_label text,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS hub_alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  alert_key text NOT NULL,
  created_at timestamptz DEFAULT now(),
  UNIQUE (tenant_id, alert_key)
);

-- reservations: статус hold + полета за чистачка и задържане
ALTER TABLE reservations
  ADD COLUMN IF NOT EXISTS property_id uuid REFERENCES properties(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS hold_expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS hold_reminder_stage integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cot boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS extra_towels integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS extra_sheets integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cleaner_note text;
CREATE INDEX IF NOT EXISTS reservations_property_idx ON reservations(property_id, check_in_date);

ALTER TABLE reservations DROP CONSTRAINT IF EXISTS reservations_status_check;
ALTER TABLE reservations ADD CONSTRAINT reservations_status_check
  CHECK (status IN ('inquiry', 'confirmed', 'cancelled', 'pending_payment', 'no_show', 'completed', 'hold'));

-- blocked_dates: затваряне по имот
ALTER TABLE blocked_dates
  ADD COLUMN IF NOT EXISTS property_id uuid REFERENCES properties(id) ON DELETE CASCADE;

-- Grants + RLS (виж supabase/TEMPLATE-new-table.sql). Без anon.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['properties','channel_links','external_blocks','cleaning_tasks','hub_links','hub_alerts']
  LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO service_role', t);
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format($p$CREATE POLICY "%1$s_owner_all" ON %1$I FOR ALL USING (
      tenant_id IN (SELECT id FROM tenants WHERE owner_id = auth.uid())
    )$p$, t);
  END LOOP;
END $$;
```

- [ ] **Step 2: Приложи върху Supabase клон, не директно в продукция**

Ползвай Supabase MCP: `create_branch`, после `apply_migration` с горния SQL върху клона. Провери:
```sql
select table_name from information_schema.tables where table_name in
 ('properties','channel_links','external_blocks','cleaning_tasks','hub_links','hub_alerts');
select conname from pg_constraint where conname = 'reservations_status_check';
```
Expected: 6 реда и 1 ред. После `get_advisors` (security): няма „RLS disabled" за новите таблици. Едва тогава `merge_branch` / приложи в продукция.

- [ ] **Step 3: Типове**

В `src/types/database.ts`, в `ReservationRow`: добави `'hold'` към `status` и полетата
```ts
  property_id: string | null
  hold_expires_at: string | null
  hold_reminder_stage: number
  cot: boolean
  extra_towels: number
  extra_sheets: number
  cleaner_note: string | null
```
Run: `npx tsc --noEmit`. Ако има грешки в `Insert`/`Update` типове за reservations, направи новите полета по избор (`?:`) там.

- [ ] **Step 4: Commit** `feat(hub): database migration and reservation types`

---

## Фаза 3: Връзка с базата и cron

### Task 9: Помощници за база и достъп, публични пътища

**Files:** Create `src/lib/hub/db.ts`, `src/lib/hub/cron-auth.ts`, Test `src/lib/hub/cron-auth.test.ts`; Modify `src/lib/supabase/middleware.ts`

- [ ] **Step 1: Failing тест**

```ts
import { cronAuthorized } from './cron-auth'

const req = (auth?: string) => new Request('http://x/api/cron/hub-sync', { headers: auth ? { authorization: auth } : {} })

describe('cronAuthorized', () => {
  const OLD = process.env.CRON_SECRET
  afterEach(() => { process.env.CRON_SECRET = OLD })
  it('accepts the right bearer', () => { process.env.CRON_SECRET = 's3'; expect(cronAuthorized(req('Bearer s3'))).toBe(true) })
  it('rejects a wrong or missing bearer', () => {
    process.env.CRON_SECRET = 's3'
    expect(cronAuthorized(req('Bearer nope'))).toBe(false)
    expect(cronAuthorized(req())).toBe(false)
  })
  it('rejects everything when no secret is configured', () => {
    delete process.env.CRON_SECRET
    expect(cronAuthorized(req('Bearer undefined'))).toBe(false)
  })
})
```

- [ ] **Step 2: Run - FAIL. Step 3: Имплементация**

`src/lib/hub/cron-auth.ts`:
```ts
export function cronAuthorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET
  return !!secret && request.headers.get('authorization') === `Bearer ${secret}`
}
```

`src/lib/hub/db.ts`:
```ts
import { createClient as createSupabase, type SupabaseClient } from '@supabase/supabase-js'
import { createClient } from '../supabase/server'

/** Нетипизиран клиент със service role: заобикаля RLS. Само за cron и публични страници. */
export function serviceDb(): SupabaseClient {
  return createSupabase(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  })
}

export interface TenantContext {
  tenantId: string
  tenant: { id: string; business_name: string; bank_iban: string | null; bank_name: string | null; company_name: string | null; deposit_percent: number | null }
  /** сесиен клиент: RLS важи */
  db: SupabaseClient
}

export async function requireTenant(): Promise<TenantContext | null> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  const db = supabase as unknown as SupabaseClient
  const { data: tenant } = await db
    .from('tenants')
    .select('id, business_name, bank_iban, bank_name, company_name, deposit_percent')
    .eq('owner_id', user.id)
    .single()
  if (!tenant) return null
  return { tenantId: tenant.id, tenant, db }
}
```

- [ ] **Step 4: Middleware публични пътища.** В `src/lib/supabase/middleware.ts`:
  - към `isPublicApi` добави `|| pathname.startsWith('/api/hub-ical')` (`/api/cron` вече е публичен, ключът/секретът е удостоверяването).
  - към `isPublicPage` добави `|| pathname.startsWith('/v/')`.
  `/api/hub/**` остава **защитен** (изисква сесия): не го добавяй.

- [ ] **Step 5: Run тестовете, Commit** `feat(hub): db helpers, cron auth, public routes`

---

### Task 10: Зареждане на заетост и входове за график

**Files:** Create `src/lib/hub/occupancy-store.ts`

Без юнит тест (чиста обвивка над Supabase); проверява се през Task 11-12 и Етап 1.

- [ ] **Step 1: Код**

```ts
import type { SupabaseClient } from '@supabase/supabase-js'
import { addDays, todayInSofia } from './dates'
import { buildOccupancy } from './occupancy'
import type { OccupancyItem } from './types'
import { prepFromInfo, UNKNOWN_PREP, type GuestPrep } from './types'
import type { ManualTaskInput, StayInput } from './cleaning'

export async function loadOccupancy(db: SupabaseClient, propertyId: string, from = addDays(todayInSofia(), -1)): Promise<OccupancyItem[]> {
  const [res, ext, man] = await Promise.all([
    db.from('reservations').select('id, guest_name, check_in_date, check_out_date, status')
      .eq('property_id', propertyId).in('status', ['confirmed', 'hold'])
      .gte('check_in_date', addDays(from, -120)),
    db.from('external_blocks').select('id, channel, start_date, end_date, removed_at')
      .eq('property_id', propertyId).is('removed_at', null).gte('end_date', from),
    db.from('blocked_dates').select('id, start_date, end_date, reason')
      .eq('property_id', propertyId).gte('end_date', from),
  ])
  for (const r of [res, ext, man]) if (r.error) throw new Error(r.error.message)
  return buildOccupancy({ reservations: res.data ?? [], external: ext.data ?? [], manual: man.data ?? [] })
    .filter(i => i.end >= from)
}

function prepFromReservation(r: Record<string, unknown>): GuestPrep {
  if (typeof r.adults !== 'number') return UNKNOWN_PREP
  return {
    adults: r.adults, children: typeof r.children === 'number' ? r.children : 0,
    cot: r.cot === true, extraTowels: Number(r.extra_towels ?? 0), extraSheets: Number(r.extra_sheets ?? 0),
    note: typeof r.cleaner_note === 'string' ? r.cleaner_note : '', known: true,
  }
}

export async function loadCleaningInputs(db: SupabaseClient, propertyIds: string[], from: string, to: string) {
  const lookBack = addDays(from, -120)
  const [res, ext, tasks] = await Promise.all([
    db.from('reservations').select('id, property_id, guest_name, check_in_date, check_out_date, adults, children, cot, extra_towels, extra_sheets, cleaner_note')
      .in('property_id', propertyIds).eq('status', 'confirmed').gte('check_in_date', lookBack),
    db.from('external_blocks').select('id, property_id, channel, start_date, end_date, guest_info')
      .in('property_id', propertyIds).is('removed_at', null).gte('end_date', from),
    db.from('cleaning_tasks').select('id, property_id, task_date, task_time, note')
      .in('property_id', propertyIds).gte('task_date', from).lt('task_date', to),
  ])
  for (const r of [res, ext, tasks]) if (r.error) throw new Error(r.error.message)

  const stays: StayInput[] = [
    ...(res.data ?? []).map((r): StayInput => ({
      id: r.id, propertyId: r.property_id, start: String(r.check_in_date).slice(0, 10),
      end: r.check_out_date ? String(r.check_out_date).slice(0, 10) : addDays(String(r.check_in_date).slice(0, 10), 1),
      source: 'direct', label: r.guest_name, prep: prepFromReservation(r),
    })),
    ...(ext.data ?? []).map((e): StayInput => ({
      id: e.id, propertyId: e.property_id, start: e.start_date, end: e.end_date,
      source: e.channel, label: e.channel, prep: prepFromInfo(e.guest_info),
    })),
  ]
  const manual: ManualTaskInput[] = (tasks.data ?? []).map(t => ({
    id: t.id, propertyId: t.property_id, date: t.task_date, time: t.task_time, note: t.note,
  }))
  return { stays, manual }
}
```

- [ ] **Step 2: `npx tsc --noEmit`** → без грешки. **Step 3: Commit** `feat(hub): occupancy and cleaning loaders`

---

### Task 11: Синхронизация (runner + cron маршрут)

**Files:** Create `src/lib/hub/sync-runner.ts`, `src/app/api/cron/hub-sync/route.ts`; Modify `vercel.json`

- [ ] **Step 1: Runner**

`src/lib/hub/sync-runner.ts`:
```ts
import type { SupabaseClient } from '@supabase/supabase-js'
import { sendTelegram } from '../lead-notify'
import { todayInSofia } from './dates'
import { findConflicts, conflictMessage } from './conflicts'
import { loadOccupancy } from './occupancy-store'
import { syncLink, type LinkRow, type SyncDeps } from './sync'

function depsFor(db: SupabaseClient, tenantId: string, propertyName: string): SyncDeps {
  return {
    async fetchText(url) {
      const res = await fetch(url, { signal: AbortSignal.timeout(10_000), cache: 'no-store', headers: { 'User-Agent': 'ReservAItion-Hub/1.0' } })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return res.text()
    },
    async loadBlocks(link) {
      const { data, error } = await db.from('external_blocks')
        .select('uid, start_date, end_date, removed_at')
        .eq('property_id', link.property_id).eq('channel', link.channel)
      if (error) throw new Error(error.message)
      return data ?? []
    },
    async saveResult(link, r) {
      if (r.upserts.length) {
        const { error } = await db.from('external_blocks').upsert(
          r.upserts.map(e => ({
            tenant_id: tenantId, property_id: link.property_id, channel: link.channel,
            uid: e.uid, start_date: e.start, end_date: e.end, removed_at: null,
          })),
          { onConflict: 'property_id,channel,uid' },
        )
        if (error) throw new Error(error.message)
      }
      if (r.removedUids.length) {
        const { error } = await db.from('external_blocks')
          .update({ removed_at: new Date().toISOString() })
          .eq('property_id', link.property_id).eq('channel', link.channel).in('uid', r.removedUids)
        if (error) throw new Error(error.message)
      }
      const now = new Date().toISOString()
      await db.from('channel_links').update({ last_synced_at: now, last_ok_at: now, fail_count: 0, last_error: null }).eq('id', link.id)
    },
    async markFailure(link, reason) {
      const failCount = link.fail_count + 1
      await db.from('channel_links').update({ last_synced_at: new Date().toISOString(), fail_count: failCount, last_error: reason }).eq('id', link.id)
      return failCount
    },
    async notify(message) {
      await sendTelegram(`Хъб: ${propertyName}`, { Съобщение: message })
    },
  }
}

export async function runHubSync(db: SupabaseClient) {
  const today = todayInSofia()
  const { data: links, error } = await db.from('channel_links')
    .select('id, tenant_id, property_id, channel, url, fail_count, properties(name)')
  if (error) throw new Error(error.message)

  const touched = new Map<string, { tenantId: string; name: string }>()
  const results: unknown[] = []
  const queue = [...(links ?? [])]

  // по 5 едновременно
  await Promise.all(Array.from({ length: 5 }, async () => {
    for (let l = queue.shift(); l; l = queue.shift()) {
      const name = (l.properties as unknown as { name: string } | null)?.name ?? 'имот'
      touched.set(l.property_id, { tenantId: l.tenant_id, name })
      try {
        const out = await syncLink(l as LinkRow, depsFor(db, l.tenant_id, name), today)
        results.push({ property: name, channel: l.channel, ...out })
      } catch (e) {
        results.push({ property: name, channel: l.channel, status: 'error', reason: e instanceof Error ? e.message : String(e) })
      }
    }
  }))

  let alerts = 0
  for (const [propertyId, { tenantId, name }] of touched) {
    const items = await loadOccupancy(db, propertyId, today)
    for (const c of findConflicts(items)) {
      const { data: fresh } = await db.from('hub_alerts')
        .upsert({ tenant_id: tenantId, alert_key: `conflict:${propertyId}:${c.key}` }, { onConflict: 'tenant_id,alert_key', ignoreDuplicates: true })
        .select('id')
      if (fresh && fresh.length > 0) {
        alerts++
        await sendTelegram('ДВОЙНА РЕЗЕРВАЦИЯ', { Съобщение: conflictMessage(name, c) })
      }
    }
  }
  return { synced: results.length, alerts, results }
}
```

- [ ] **Step 2: Маршрут**

`src/app/api/cron/hub-sync/route.ts`:
```ts
import { NextResponse } from 'next/server'
import { cronAuthorized } from '@/lib/hub/cron-auth'
import { serviceDb } from '@/lib/hub/db'
import { runHubSync } from '@/lib/hub/sync-runner'

export const maxDuration = 60

export async function GET(request: Request) {
  if (!cronAuthorized(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  try {
    return NextResponse.json(await runHubSync(serviceDb()))
  } catch (e) {
    console.error('[Cron] hub-sync', e)
    return NextResponse.json({ error: e instanceof Error ? e.message : 'error' }, { status: 500 })
  }
}
```

- [ ] **Step 3: `vercel.json`**: в масива `crons` добави
```json
    { "path": "/api/cron/hub-sync", "schedule": "*/10 * * * *" },
    { "path": "/api/cron/hub-holds", "schedule": "*/5 * * * *" }
```
(и `"src/app/api/cron/hub-sync/route.ts": { "maxDuration": 60 }` във `functions`, ако `export const maxDuration` не е достатъчно в тази версия.)

- [ ] **Step 4: Проверка**

```bash
npx tsc --noEmit
npm run dev
# друг терминал (CRON_SECRET от .env.local):
curl -s -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/hub-sync
```
Expected: `{"synced":0,"alerts":0,"results":[]}` (още няма линкове). Без хедъра: `401`.

- [ ] **Step 5: Commit** `feat(hub): sync runner and cron route`

---

### Task 12: Износен линк на имот и канал

**Files:** Create `src/app/api/hub-ical/[key]/[channel]/route.ts`

- [ ] **Step 1: Код**

```ts
import { generateICalFeed } from '@/lib/ical'
import { serviceDb } from '@/lib/hub/db'
import { feedEvents } from '@/lib/hub/occupancy'
import { loadOccupancy } from '@/lib/hub/occupancy-store'

export async function GET(_req: Request, { params }: { params: Promise<{ key: string; channel: string }> }) {
  const { key, channel } = await params
  if (channel !== 'booking' && channel !== 'airbnb') return new Response('Not found', { status: 404 })

  const db = serviceDb()
  const { data: property } = await db.from('properties').select('id, name, active').eq('ical_key', key).single()
  if (!property || !property.active) return new Response('Not found', { status: 404 })

  const items = await loadOccupancy(db, property.id)
  const ics = generateICalFeed(feedEvents(channel, items), property.name, '-//ReservAItion//Property Hub//BG')
  return new Response(ics, {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'attachment; filename="calendar.ics"',
      'Cache-Control': 'no-store',
    },
  })
}
```

- [ ] **Step 2: Проверка:** създай ръчно имот в Supabase SQL (клона): `insert into properties (tenant_id, name) values ('<tenant>', 'Тест') returning ical_key;` после
`curl -i http://localhost:3000/api/hub-ical/<ical_key>/booking` → `200`, `Content-Type: text/calendar`, тяло `BEGIN:VCALENDAR`. Грешен ключ → `404`; канал `foo` → `404`.

- [ ] **Step 3: Commit** `feat(hub): per-property per-channel ical export`

---

### Task 13: Cron за задържания

**Files:** Create `src/app/api/cron/hub-holds/route.ts`

- [ ] **Step 1: Код**

```ts
import { NextResponse } from 'next/server'
import { cronAuthorized } from '@/lib/hub/cron-auth'
import { serviceDb } from '@/lib/hub/db'
import { isExpired, reminderToSend } from '@/lib/hub/holds'
import { sendTelegram } from '@/lib/lead-notify'

export async function GET(request: Request) {
  if (!cronAuthorized(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const db = serviceDb()
  const now = new Date()

  const { data: holds, error } = await db.from('reservations')
    .select('id, property_id, guest_name, guest_phone, check_in_date, check_out_date, hold_expires_at, hold_reminder_stage, properties(name)')
    .eq('status', 'hold')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  let expired = 0, reminded = 0
  for (const h of holds ?? []) {
    if (!h.hold_expires_at) continue
    const name = (h.properties as unknown as { name: string } | null)?.name ?? 'имот'
    const dates = `${String(h.check_in_date).slice(0, 10)} до ${String(h.check_out_date ?? '').slice(0, 10)}`

    if (isExpired(h.hold_expires_at, now)) {
      // .eq('status','hold') пази от състезание с „Платено" в същия момент
      const { data: upd } = await db.from('reservations')
        .update({ status: 'cancelled', notes: 'Задържането изтече без капаро' })
        .eq('id', h.id).eq('status', 'hold').select('id')
      if (upd && upd.length) {
        expired++
        await sendTelegram('Датите са освободени', {
          Имот: name, Гост: h.guest_name, Дати: dates, Телефон: h.guest_phone,
          Забележка: 'Капарото не е получено в срок. В Booking и Airbnb ще се върнат свободни след следващото им теглене (2-3 ч).',
        })
      }
      continue
    }

    const stage = reminderToSend(h.hold_expires_at, now, h.hold_reminder_stage ?? 0)
    if (stage) {
      await db.from('reservations').update({ hold_reminder_stage: stage }).eq('id', h.id).eq('status', 'hold')
      reminded++
      await sendTelegram(stage === 2 ? 'СКОРО ИЗТИЧА: още няма капаро' : 'Напомняне: чакаме капаро', {
        Имот: name, Гост: h.guest_name, Телефон: h.guest_phone, Дати: dates,
        Изтича: new Intl.DateTimeFormat('bg-BG', { timeZone: 'Europe/Sofia', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(h.hold_expires_at)),
      })
    }
  }
  return NextResponse.json({ checked: holds?.length ?? 0, expired, reminded })
}
```

- [ ] **Step 2: Проверка:** в клона вмъкни `hold` резервация с `hold_expires_at = now() + interval '11 hours'`: `curl` на маршрута → `reminded: 1` и Telegram. Повторно извикване → `reminded: 0` (етапът е записан). Сложи `hold_expires_at` в миналото → `expired: 1`, статус `cancelled`.

- [ ] **Step 3: Commit** `feat(hub): hold expiry and reminder cron`

---

## Фаза 4: API за таблото

Общ шаблон за всички `/api/hub/*` маршрути:
```ts
const ctx = await requireTenant()
if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
```
Всички заявки са през `ctx.db` (RLS). При вмъкване винаги задавай `tenant_id: ctx.tenantId`.

### Task 14: Имоти и канални линкове

**ЗАДЪЛЖИТЕЛНО: маршрутът за канални линкове валидира всеки URL с `isAllowedFeedUrl` (`src/lib/hub/feed-url.ts`) преди запис и връща 400 при отказ.**

**Files:** Create `src/app/api/hub/properties/route.ts`, `src/app/api/hub/properties/[id]/links/route.ts`

- [ ] **Step 1: `properties/route.ts`**

```ts
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { requireTenant } from '@/lib/hub/db'

export async function GET() {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { data, error } = await ctx.db.from('properties')
    .select('id, name, group_label, capacity, ical_key, active, channel_links(id, channel, url, last_ok_at, fail_count, last_error)')
    .eq('active', true).order('name')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ properties: data })
}

const create = z.object({ name: z.string().min(1), groupLabel: z.string().nullable().optional(), capacity: z.number().int().min(1).nullable().optional() })

export async function POST(request: Request) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const parsed = create.safeParse(await request.json())
  if (!parsed.success) return NextResponse.json({ error: parsed.error.message }, { status: 400 })
  const { data, error } = await ctx.db.from('properties')
    .insert({ tenant_id: ctx.tenantId, name: parsed.data.name, group_label: parsed.data.groupLabel ?? null, capacity: parsed.data.capacity ?? null })
    .select('id').single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ id: data.id }, { status: 201 })
}
```

- [ ] **Step 2: `properties/[id]/links/route.ts`** (задава/изчиства URL за теглене; празен низ = изтрива)

```ts
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { requireTenant } from '@/lib/hub/db'

const body = z.object({
  booking: z.string().trim().optional(),
  airbnb: z.string().trim().optional(),
})

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const parsed = body.safeParse(await request.json())
  if (!parsed.success) return NextResponse.json({ error: parsed.error.message }, { status: 400 })

  const { data: prop } = await ctx.db.from('properties').select('id').eq('id', id).single()
  if (!prop) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  for (const channel of ['booking', 'airbnb'] as const) {
    const url = parsed.data[channel]
    if (url === undefined) continue
    if (url === '') {
      await ctx.db.from('channel_links').delete().eq('property_id', id).eq('channel', channel)
      continue
    }
    if (!/^https:\/\//.test(url)) return NextResponse.json({ error: `${channel}: линкът трябва да започва с https://` }, { status: 400 })
    const { error } = await ctx.db.from('channel_links').upsert(
      { tenant_id: ctx.tenantId, property_id: id, channel, url, fail_count: 0, last_error: null },
      { onConflict: 'property_id,channel' },
    )
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  }
  return NextResponse.json({ ok: true })
}
```

- [ ] **Step 3: Проверка:** `npx tsc --noEmit`; с влязъл потребител (cookie от `npm run dev`) `GET /api/hub/properties` → `{"properties":[...]}`; без сесия → `401`.

- [ ] **Step 4: Commit** `feat(hub): properties and channel link api`

---

### Task 15: Календар, резервации, задържани

**Files:** Create `src/app/api/hub/calendar/route.ts`, `src/app/api/hub/reservations/route.ts`, `src/app/api/hub/reservations/[id]/[action]/route.ts`

- [ ] **Step 1: Календар**

`calendar/route.ts`:
```ts
import { NextResponse } from 'next/server'
import { requireTenant } from '@/lib/hub/db'
import { addDays, todayInSofia } from '@/lib/hub/dates'
import { loadOccupancy } from '@/lib/hub/occupancy-store'

export async function GET(request: Request) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const url = new URL(request.url)
  const from = url.searchParams.get('from') || todayInSofia()
  const days = Math.min(Number(url.searchParams.get('days') || 42), 120)

  const { data: properties, error } = await ctx.db.from('properties').select('id, name, group_label').eq('active', true).order('name')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  const items: Record<string, unknown> = {}
  for (const p of properties ?? []) items[p.id] = (await loadOccupancy(ctx.db, p.id, from)).filter(i => i.start < addDays(from, days))
  return NextResponse.json({ from, days, properties, items })
}
```

- [ ] **Step 2: Нова резервация (задържане или директно потвърждение)**

`reservations/route.ts`:
```ts
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { requireTenant } from '@/lib/hub/db'
import { addDays, nightsBetween, overlaps, todayInSofia } from '@/lib/hub/dates'
import { depositMessage, holdExpiresAt } from '@/lib/hub/holds'
import { loadOccupancy } from '@/lib/hub/occupancy-store'
import { sendTelegram } from '@/lib/lead-notify'

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const schema = z.object({
  propertyId: z.string().min(1),
  checkIn: day, checkOut: day,
  guestName: z.string().trim().min(1),
  guestPhone: z.string().trim().min(5),
  adults: z.number().int().min(1).max(30),
  children: z.number().int().min(0).max(30).default(0),
  cot: z.boolean().default(false),
  extraTowels: z.number().int().min(0).max(50).default(0),
  extraSheets: z.number().int().min(0).max(50).default(0),
  cleanerNote: z.string().default(''),
  depositAmount: z.number().min(0).nullable().optional(),
  mode: z.enum(['hold', 'confirmed']).default('hold'),
})

export async function POST(request: Request) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const parsed = schema.safeParse(await request.json())
  if (!parsed.success) return NextResponse.json({ error: parsed.error.message }, { status: 400 })
  const b = parsed.data
  if (b.checkOut <= b.checkIn) return NextResponse.json({ error: 'Напускането трябва да е след пристигането' }, { status: 400 })

  const { data: property } = await ctx.db.from('properties').select('id, name').eq('id', b.propertyId).single()
  if (!property) return NextResponse.json({ error: 'Имотът не е намерен' }, { status: 404 })

  const clash = (await loadOccupancy(ctx.db, property.id, addDays(b.checkIn, -1)))
    .find(i => overlaps(i, { start: b.checkIn, end: b.checkOut }))
  if (clash) return NextResponse.json({ error: `Датите се застъпват с: ${clash.source} (${clash.label}) ${clash.start} до ${clash.end}` }, { status: 409 })

  const now = new Date()
  const expires = b.mode === 'hold' ? holdExpiresAt(now) : null
  const { data: res, error } = await ctx.db.from('reservations').insert({
    tenant_id: ctx.tenantId, property_id: property.id,
    guest_name: b.guestName, guest_phone: b.guestPhone,
    check_in_date: b.checkIn, check_out_date: b.checkOut,
    status: b.mode === 'hold' ? 'hold' : 'confirmed', channel: 'manual',
    adults: b.adults, children: b.children, guests_count: b.adults + b.children,
    cot: b.cot, extra_towels: b.extraTowels, extra_sheets: b.extraSheets, cleaner_note: b.cleanerNote || null,
    deposit_amount: b.depositAmount ?? null, hold_expires_at: expires,
  }).select('id').single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  const t = ctx.tenant
  const message = b.mode === 'hold' && expires
    ? depositMessage({
        guestName: b.guestName, property: property.name, checkIn: b.checkIn, checkOut: b.checkOut,
        amount: b.depositAmount ?? null, iban: t.bank_iban ?? '(добави IBAN в профила)', bankName: t.bank_name ?? '',
        company: t.company_name ?? t.business_name, expiresAt: expires,
      })
    : null

  const near = nightsBetween(todayInSofia(), b.checkIn) <= 14
  await sendTelegram(b.mode === 'hold' ? 'Задържана резервация (24 ч)' : 'Нова потвърдена резервация', {
    Имот: property.name, Гост: b.guestName, Дати: `${b.checkIn} до ${b.checkOut}`,
    ...(near ? { Действие: 'Дати наближават: натисни „Import now" в Booking и „Refresh" в Airbnb за този имот.' } : {}),
  })
  return NextResponse.json({ id: res.id, message }, { status: 201 })
}
```

- [ ] **Step 3: Платено / Освободи**

`reservations/[id]/[action]/route.ts`:
```ts
import { NextResponse } from 'next/server'
import { requireTenant } from '@/lib/hub/db'

export async function POST(_req: Request, { params }: { params: Promise<{ id: string; action: string }> }) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id, action } = await params
  if (action !== 'paid' && action !== 'release') return NextResponse.json({ error: 'Unknown action' }, { status: 404 })

  const patch = action === 'paid'
    ? { status: 'confirmed', hold_expires_at: null }
    : { status: 'cancelled', hold_expires_at: null, notes: 'Освободена ръчно' }
  // само задържани; RLS пази от чужди резервации
  const { data, error } = await ctx.db.from('reservations').update(patch).eq('id', id).eq('status', 'hold').select('id')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!data?.length) return NextResponse.json({ error: 'Няма такава задържана резервация (може вече да е изтекла)' }, { status: 409 })
  return NextResponse.json({ ok: true })
}
```

- [ ] **Step 4: Проверка (с `npm run dev`, влязъл потребител):** създай имот, `POST /api/hub/reservations` с валидно тяло → `201` и `message` с IBAN и срок; същото тяло втори път → `409` (застъпване); `POST .../paid` → статусът става `confirmed`, пак `paid` → `409`; износният линк (Task 12) вече съдържа събитието в **Booking** и **Airbnb** линка.

- [ ] **Step 5: Commit** `feat(hub): calendar, reservation hold, paid and release api`

---

### Task 16: Външни блокове, почиствания, линкове

**Files:** Create `src/app/api/hub/external-blocks/[id]/route.ts`, `src/app/api/hub/cleaning-tasks/route.ts`, `src/app/api/hub/links/route.ts`

- [ ] **Step 1: Гости към външен блок** (`PATCH`)

```ts
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { requireTenant } from '@/lib/hub/db'

const body = z.object({
  adults: z.number().int().min(1).max(30),
  children: z.number().int().min(0).max(30).default(0),
  cot: z.boolean().default(false),
  extraTowels: z.number().int().min(0).max(50).default(0),
  extraSheets: z.number().int().min(0).max(50).default(0),
  note: z.string().default(''),
})

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const parsed = body.safeParse(await request.json())
  if (!parsed.success) return NextResponse.json({ error: parsed.error.message }, { status: 400 })
  const { data, error } = await ctx.db.from('external_blocks').update({ guest_info: parsed.data }).eq('id', id).select('id')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!data?.length) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  return NextResponse.json({ ok: true })
}
```
(Тъй като синхронизацията прави upsert само на `uid/start/end/removed_at`, `guest_info` не се презаписва.)

- [ ] **Step 2: Допълнително почистване** (`POST` създава, `DELETE ?id=` трие)

```ts
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { requireTenant } from '@/lib/hub/db'

const body = z.object({
  propertyId: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^\d{2}:\d{2}$/).nullable().optional(),
  note: z.string().default(''),
  reservationId: z.string().nullable().optional(),
})

export async function POST(request: Request) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const parsed = body.safeParse(await request.json())
  if (!parsed.success) return NextResponse.json({ error: parsed.error.message }, { status: 400 })
  const b = parsed.data
  const { data, error } = await ctx.db.from('cleaning_tasks').insert({
    tenant_id: ctx.tenantId, property_id: b.propertyId, task_date: b.date,
    task_time: b.time ?? null, note: b.note, reservation_id: b.reservationId ?? null,
  }).select('id').single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ id: data.id }, { status: 201 })
}

export async function DELETE(request: Request) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const id = new URL(request.url).searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 })
  const { error } = await ctx.db.from('cleaning_tasks').delete().eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
```

- [ ] **Step 3: Линкове за чистачка и собственик** (`GET` списък, `POST` създава, `DELETE ?id=` трие)

```ts
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { requireTenant } from '@/lib/hub/db'

const body = z.object({
  kind: z.enum(['cleaner', 'owner']),
  label: z.string().default(''),
  propertyIds: z.array(z.string()).default([]),
  groupLabel: z.string().nullable().optional(),
})

export async function GET() {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { data, error } = await ctx.db.from('hub_links').select('id, token, kind, label, property_ids, group_label').order('created_at', { ascending: false })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ links: data })
}

export async function POST(request: Request) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const parsed = body.safeParse(await request.json())
  if (!parsed.success) return NextResponse.json({ error: parsed.error.message }, { status: 400 })
  const b = parsed.data
  const { data, error } = await ctx.db.from('hub_links').insert({
    tenant_id: ctx.tenantId, kind: b.kind, label: b.label, property_ids: b.propertyIds, group_label: b.groupLabel ?? null,
  }).select('id, token').single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data, { status: 201 })
}

export async function DELETE(request: Request) {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const id = new URL(request.url).searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 })
  const { error } = await ctx.db.from('hub_links').delete().eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
```
Изтриването на линк е и начинът да „ротираш" токена (изтриваш и правиш нов).

- [ ] **Step 4: `npx tsc --noEmit`; Commit** `feat(hub): external block guests, cleaning tasks and share links api`

---

## Фаза 5: Публични страници и табло

### Task 17: Страница за чистачка и собственик

**Files:** Create `src/app/v/[token]/page.tsx`

Страницата е публична (токенът е удостоверяването), използва `serviceDb()`, **не показва имена и телефони**.

- [ ] **Step 1: Код**

```tsx
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { serviceDb } from '@/lib/hub/db'
import { addDays, mondayOf, todayInSofia } from '@/lib/hub/dates'
import { buildCleaningSchedule, type CleaningJob } from '@/lib/hub/cleaning'
import { loadCleaningInputs, loadOccupancy } from '@/lib/hub/occupancy-store'
import type { GuestPrep } from '@/lib/hub/types'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { robots: { index: false, follow: false }, title: 'График' }

const KIND: Record<CleaningJob['kind'], string> = { turnover: 'Смяна', midstay: 'Междинно почистване', extra: 'Допълнително почистване' }
const DOW = ['неделя', 'понеделник', 'вторник', 'сряда', 'четвъртък', 'петък', 'събота']

function prepText(p: GuestPrep | null): string {
  if (!p) return ''
  if (!p.known) return 'Брой гости: непознат, питай' + (p.note ? ` · ${p.note}` : '')
  const parts = [`${p.adults} възрастни`]
  if (p.children) parts.push(`${p.children} деца`)
  if (p.cot) parts.push('кошара')
  if (p.extraTowels) parts.push(`+${p.extraTowels} кърпи`)
  if (p.extraSheets) parts.push(`+${p.extraSheets} комплекта чаршафи`)
  if (p.note) parts.push(p.note)
  return parts.join(' · ')
}

export default async function SharedPage({ params, searchParams }: {
  params: Promise<{ token: string }>
  searchParams: Promise<{ week?: string }>
}) {
  const { token } = await params
  const { week } = await searchParams
  const db = serviceDb()
  const { data: link } = await db.from('hub_links').select('tenant_id, kind, label, property_ids, group_label').eq('token', token).single()
  if (!link) notFound()

  let q = db.from('properties').select('id, name, group_label').eq('tenant_id', link.tenant_id).eq('active', true).order('name')
  if (link.property_ids?.length) q = q.in('id', link.property_ids)
  else if (link.group_label) q = q.eq('group_label', link.group_label)
  const { data: props } = await q
  const names = new Map((props ?? []).map(p => [p.id, p.name as string]))
  const ids = [...names.keys()]

  if (link.kind === 'cleaner') {
    const from = mondayOf(week && /^\d{4}-\d{2}-\d{2}$/.test(week) ? week : todayInSofia())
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
                  <div className="font-medium">{names.get(j.propertyId)} · {KIND[j.kind]}{j.time ? ` · ${j.time}` : ''}</div>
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

  // собственик: заетост за следващите 90 дни
  const from = todayInSofia()
  const perProp = await Promise.all(ids.map(async id => ({ id, items: (await loadOccupancy(db, id, from)).filter(i => i.start < addDays(from, 90)) })))
  return (
    <main className="mx-auto max-w-xl p-4 space-y-4">
      <h1 className="text-xl font-bold">{link.label || 'Заетост'}</h1>
      {perProp.map(p => (
        <section key={p.id} className="rounded-lg border p-3">
          <h2 className="font-semibold">{names.get(p.id)}</h2>
          {p.items.length === 0 && <p className="text-sm text-gray-400">Свободен през следващите 90 дни</p>}
          <ul className="text-sm">{p.items.map(i => <li key={`${i.source}${i.refId}`}>{i.start} до {i.end}: заето</li>)}</ul>
        </section>
      ))}
    </main>
  )
}
```

- [ ] **Step 2: Проверка:** създай `hub_links` ред (чрез `POST /api/hub/links` или SQL) и отвори `http://localhost:3000/v/<token>` **в прозорец без сесия**: страницата се зарежда; грешен токен → 404; в страницата **няма** имена на гости и телефони (търси в изходния код). Проверка с данните: резервация с `adults=2, children=1, cot=true` се показва като „2 възрастни · 1 деца · кошара".

- [ ] **Step 3: Commit** `feat(hub): public cleaner and owner pages`

---

### Task 18: Табло „Имоти"

**Files:** Create `src/components/properties/PropertiesNav.tsx`, `CalendarGrid.tsx`, `src/app/(dashboard)/properties/page.tsx`, `.../new/page.tsx`, `.../holds/page.tsx`, `.../setup/page.tsx`; Modify `src/components/layout/AppSidebar.tsx`, екраните от Task 0 Step 3

UI е стилизиран с обикновени Tailwind класове. Ако искаш, замени `<button>` с компонентите от `@/components/ui` по-късно.

- [ ] **Step 1: Навигация** (`AppSidebar.tsx`): в `lucide-react` импорта добави `Building2`, в `navItems` добави `{ href: '/properties', label: 'Имоти', icon: Building2 },` след „Резервации".

`src/components/properties/PropertiesNav.tsx`:
```tsx
import Link from 'next/link'

const tabs = [
  { href: '/properties', label: 'Календар' },
  { href: '/properties/new', label: 'Нова резервация' },
  { href: '/properties/holds', label: 'Задържани' },
  { href: '/properties/setup', label: 'Имоти и линкове' },
]

export function PropertiesNav() {
  return (
    <nav className="mb-4 flex gap-2 border-b pb-2 text-sm">
      {tabs.map(t => <Link key={t.href} href={t.href} className="rounded px-3 py-1 hover:bg-muted">{t.label}</Link>)}
    </nav>
  )
}
```

- [ ] **Step 2: Календарна мрежа**

`src/components/properties/CalendarGrid.tsx`:
```tsx
'use client'
import { addDays, eachDay } from '@/lib/hub/dates'
import type { OccupancyItem, Source } from '@/lib/hub/types'

const COLOR: Record<Source, string> = {
  direct: 'bg-emerald-500', hold: 'bg-amber-400', booking: 'bg-blue-500', airbnb: 'bg-rose-500', manual: 'bg-gray-400',
}
const LEGEND: [Source, string][] = [['direct', 'Директна'], ['hold', 'Задържана'], ['booking', 'Booking'], ['airbnb', 'Airbnb'], ['manual', 'Затворено']]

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
              {list.map(d => <th key={d} className="min-w-7 p-1 font-normal">{d.slice(8)}<br /><span className="text-gray-400">{d.slice(5, 7)}</span></th>)}
            </tr>
          </thead>
          <tbody>
            {properties.map(p => (
              <tr key={p.id}>
                <td className="sticky left-0 z-10 whitespace-nowrap bg-background p-1 pr-3 font-medium">{p.name}</td>
                {list.map(d => {
                  const item = (items[p.id] ?? []).find(i => d >= i.start && d < i.end)
                  return (
                    <td key={d} className="p-0">
                      <button
                        title={item ? `${item.label} (${item.start} до ${item.end})` : `Свободно ${d}`}
                        className={`h-7 w-full border border-background ${item ? COLOR[item.source] : 'bg-gray-100 hover:bg-gray-200'}`}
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
```

- [ ] **Step 3: Страница „Календар"** (клик на свободен ден -> форма; клик на външен блок -> гости; бутон за допълнително почистване)

`src/app/(dashboard)/properties/page.tsx`:
```tsx
'use client'
import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { PropertiesNav } from '@/components/properties/PropertiesNav'
import { CalendarGrid } from '@/components/properties/CalendarGrid'
import type { OccupancyItem } from '@/lib/hub/types'

type Data = { from: string; days: number; properties: { id: string; name: string }[]; items: Record<string, OccupancyItem[]> }

export default function PropertiesPage() {
  const router = useRouter()
  const [data, setData] = useState<Data | null>(null)
  const [sel, setSel] = useState<{ propertyId: string; item: OccupancyItem } | null>(null)
  const [msg, setMsg] = useState('')

  const load = useCallback(async () => {
    const r = await fetch('/api/hub/calendar?days=42')
    if (r.ok) setData(await r.json())
  }, [])
  useEffect(() => { load() }, [load])

  async function saveGuests(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!sel) return
    const f = new FormData(e.currentTarget)
    const r = await fetch(`/api/hub/external-blocks/${sel.item.refId}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        adults: Number(f.get('adults')), children: Number(f.get('children') || 0), cot: f.get('cot') === 'on',
        extraTowels: Number(f.get('towels') || 0), extraSheets: Number(f.get('sheets') || 0), note: String(f.get('note') || ''),
      }),
    })
    setMsg(r.ok ? 'Запазено' : (await r.json()).error); if (r.ok) setSel(null)
  }

  async function addCleaning(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const r = await fetch('/api/hub/cleaning-tasks', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ propertyId: f.get('propertyId'), date: f.get('date'), time: f.get('time') || null, note: String(f.get('note') || '') }),
    })
    setMsg(r.ok ? 'Почистването е добавено' : (await r.json()).error)
  }

  if (!data) return <div><PropertiesNav /><p>Зареждане...</p></div>
  const isExternal = sel && (sel.item.source === 'booking' || sel.item.source === 'airbnb')
  return (
    <div className="space-y-6">
      <PropertiesNav />
      <h1 className="text-2xl font-bold">Календар на имотите</h1>
      {data.properties.length === 0 && <p>Още няма имоти. Добави ги в „Имоти и линкове".</p>}
      <CalendarGrid
        from={data.from} days={data.days} properties={data.properties} items={data.items}
        onFree={(pid, day) => router.push(`/properties/new?property=${pid}&date=${day}`)}
        onItem={(propertyId, item) => setSel({ propertyId, item })}
      />
      {msg && <p className="text-sm text-emerald-700">{msg}</p>}

      {sel && (
        <div className="rounded border p-3 text-sm">
          <p className="font-medium">{sel.item.label}: {sel.item.start} до {sel.item.end}</p>
          {isExternal ? (
            <form onSubmit={saveGuests} className="mt-2 grid max-w-md grid-cols-2 gap-2">
              <label>Възрастни<input name="adults" type="number" min={1} required className="w-full border p-1" /></label>
              <label>Деца<input name="children" type="number" min={0} defaultValue={0} className="w-full border p-1" /></label>
              <label>Допълнителни кърпи<input name="towels" type="number" min={0} defaultValue={0} className="w-full border p-1" /></label>
              <label>Допълнителни чаршафи<input name="sheets" type="number" min={0} defaultValue={0} className="w-full border p-1" /></label>
              <label className="col-span-2"><input name="cot" type="checkbox" /> Кошара</label>
              <label className="col-span-2">Бележка<input name="note" className="w-full border p-1" /></label>
              <button className="col-span-2 rounded bg-black p-2 text-white">Запази гостите</button>
            </form>
          ) : <p className="text-gray-500">Директните резервации се управляват от „Задържани".</p>}
          <button className="mt-2 underline" onClick={() => setSel(null)}>затвори</button>
        </div>
      )}

      <form onSubmit={addCleaning} className="grid max-w-md grid-cols-2 gap-2 rounded border p-3 text-sm">
        <h2 className="col-span-2 font-semibold">Добави допълнително почистване</h2>
        <label className="col-span-2">Имот
          <select name="propertyId" required className="w-full border p-1">{data.properties.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
        </label>
        <label>Дата<input name="date" type="date" required className="w-full border p-1" /></label>
        <label>Час (по желание)<input name="time" type="time" className="w-full border p-1" /></label>
        <label className="col-span-2">Бележка<input name="note" placeholder="по желание на госта" className="w-full border p-1" /></label>
        <button className="col-span-2 rounded bg-black p-2 text-white">Добави</button>
      </form>
    </div>
  )
}
```

- [ ] **Step 4: Нова резервация**

`src/app/(dashboard)/properties/new/page.tsx` (в `Suspense`, защото ползва `useSearchParams`):
```tsx
'use client'
import { Suspense, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { PropertiesNav } from '@/components/properties/PropertiesNav'

function Form() {
  const sp = useSearchParams()
  const [props, setProps] = useState<{ id: string; name: string }[]>([])
  const [msg, setMsg] = useState('')
  const [text, setText] = useState('')
  useEffect(() => { fetch('/api/hub/properties').then(r => r.json()).then(d => setProps(d.properties ?? [])) }, [])

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const num = (k: string) => Number(f.get(k) || 0)
    const r = await fetch('/api/hub/reservations', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        propertyId: f.get('propertyId'), checkIn: f.get('checkIn'), checkOut: f.get('checkOut'),
        guestName: f.get('guestName'), guestPhone: f.get('guestPhone'),
        adults: num('adults'), children: num('children'), cot: f.get('cot') === 'on',
        extraTowels: num('towels'), extraSheets: num('sheets'), cleanerNote: String(f.get('note') || ''),
        depositAmount: f.get('deposit') ? num('deposit') : null, mode: f.get('mode'),
      }),
    })
    const d = await r.json()
    if (!r.ok) { setMsg(d.error); setText(''); return }
    setMsg('Записано. Датите са блокирани.'); setText(d.message ?? '')
  }

  return (
    <div className="space-y-4">
      <PropertiesNav />
      <h1 className="text-2xl font-bold">Нова резервация</h1>
      <form onSubmit={submit} className="grid max-w-xl grid-cols-2 gap-2 text-sm">
        <label className="col-span-2">Имот
          <select name="propertyId" defaultValue={sp.get('property') ?? ''} required className="w-full border p-1">
            <option value="" disabled>избери</option>{props.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <label>Пристигане<input name="checkIn" type="date" defaultValue={sp.get('date') ?? ''} required className="w-full border p-1" /></label>
        <label>Напускане<input name="checkOut" type="date" required className="w-full border p-1" /></label>
        <label>Име<input name="guestName" required className="w-full border p-1" /></label>
        <label>Телефон<input name="guestPhone" required className="w-full border p-1" /></label>
        <label>Възрастни<input name="adults" type="number" min={1} defaultValue={2} required className="w-full border p-1" /></label>
        <label>Деца<input name="children" type="number" min={0} defaultValue={0} className="w-full border p-1" /></label>
        <label>Допълнителни кърпи<input name="towels" type="number" min={0} defaultValue={0} className="w-full border p-1" /></label>
        <label>Допълнителни чаршафи<input name="sheets" type="number" min={0} defaultValue={0} className="w-full border p-1" /></label>
        <label className="col-span-2"><input name="cot" type="checkbox" /> Кошара</label>
        <label>Капаро (€)<input name="deposit" type="number" min={0} className="w-full border p-1" /></label>
        <label>Режим
          <select name="mode" className="w-full border p-1"><option value="hold">Задръж за 24 часа</option><option value="confirmed">Потвърдена веднага</option></select>
        </label>
        <label className="col-span-2">Бележка за чистачката<input name="note" className="w-full border p-1" /></label>
        <button className="col-span-2 rounded bg-black p-2 text-white">Запази</button>
      </form>
      {msg && <p className="text-sm">{msg}</p>}
      {text && (
        <div className="max-w-xl rounded border p-3 text-sm">
          <p className="mb-1 font-medium">Съобщение за госта (копирай и изпрати):</p>
          <pre className="whitespace-pre-wrap">{text}</pre>
          <button className="mt-2 underline" onClick={() => navigator.clipboard.writeText(text)}>Копирай</button>
        </div>
      )}
    </div>
  )
}

export default function NewReservationPage() {
  return <Suspense fallback={<p>Зареждане...</p>}><Form /></Suspense>
}
```

- [ ] **Step 5: Задържани** + етикет `hold` в старите екрани

`src/app/(dashboard)/properties/holds/page.tsx` ползва нов GET маршрут. Добави първо `src/app/api/hub/holds/route.ts`:
```ts
import { NextResponse } from 'next/server'
import { requireTenant } from '@/lib/hub/db'

export async function GET() {
  const ctx = await requireTenant()
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { data, error } = await ctx.db.from('reservations')
    .select('id, guest_name, guest_phone, check_in_date, check_out_date, hold_expires_at, deposit_amount, properties(name)')
    .eq('status', 'hold').order('hold_expires_at')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ holds: data })
}
```
Страницата:
```tsx
'use client'
import { useCallback, useEffect, useState } from 'react'
import { PropertiesNav } from '@/components/properties/PropertiesNav'

type Hold = { id: string; guest_name: string; guest_phone: string; check_in_date: string; check_out_date: string | null; hold_expires_at: string; deposit_amount: number | null; properties: { name: string } | null }

function left(iso: string) {
  const ms = Date.parse(iso) - Date.now()
  if (ms <= 0) return 'изтекло'
  return `${Math.floor(ms / 3_600_000)} ч ${Math.floor((ms % 3_600_000) / 60_000)} мин`
}

export default function HoldsPage() {
  const [holds, setHolds] = useState<Hold[]>([])
  const [msg, setMsg] = useState('')
  const load = useCallback(async () => { const r = await fetch('/api/hub/holds'); if (r.ok) setHolds((await r.json()).holds) }, [])
  useEffect(() => { load(); const t = setInterval(load, 60_000); return () => clearInterval(t) }, [load])

  async function act(id: string, action: 'paid' | 'release') {
    const r = await fetch(`/api/hub/reservations/${id}/${action}`, { method: 'POST' })
    setMsg(r.ok ? (action === 'paid' ? 'Отбелязано като платено' : 'Датите са освободени') : (await r.json()).error)
    load()
  }

  return (
    <div className="space-y-4">
      <PropertiesNav />
      <h1 className="text-2xl font-bold">Задържани (чакат капаро)</h1>
      {msg && <p className="text-sm">{msg}</p>}
      {holds.length === 0 && <p className="text-gray-500">Няма задържани резервации.</p>}
      {holds.map(h => (
        <div key={h.id} className="flex flex-wrap items-center gap-3 rounded border p-3 text-sm">
          <div className="flex-1">
            <div className="font-medium">{h.properties?.name} · {h.guest_name} · {h.guest_phone}</div>
            <div>{String(h.check_in_date).slice(0, 10)} до {String(h.check_out_date ?? '').slice(0, 10)}{h.deposit_amount != null ? ` · капаро ${h.deposit_amount} €` : ''}</div>
            <div className="text-amber-700">Остават: {left(h.hold_expires_at)}</div>
          </div>
          <button className="rounded bg-emerald-600 px-3 py-1 text-white" onClick={() => act(h.id, 'paid')}>Платено</button>
          <button className="rounded border px-3 py-1" onClick={() => act(h.id, 'release')}>Освободи</button>
        </div>
      ))}
    </div>
  )
}
```
И във файловете от Task 0 Step 3 добави към картата на етикетите/цветовете `hold: 'Задържана'` (амбър), за да не се показва празно в списъка „Резервации".

- [ ] **Step 6: Имоти и линкове**

`src/app/(dashboard)/properties/setup/page.tsx`:
```tsx
'use client'
import { useCallback, useEffect, useState } from 'react'
import { PropertiesNav } from '@/components/properties/PropertiesNav'

type Prop = { id: string; name: string; group_label: string | null; ical_key: string; channel_links: { channel: 'booking' | 'airbnb'; url: string; last_ok_at: string | null; fail_count: number; last_error: string | null }[] }
type Link = { id: string; token: string; kind: 'cleaner' | 'owner'; label: string; property_ids: string[]; group_label: string | null }

export default function SetupPage() {
  const [props, setProps] = useState<Prop[]>([])
  const [links, setLinks] = useState<Link[]>([])
  const [msg, setMsg] = useState('')
  const origin = typeof window === 'undefined' ? '' : window.location.origin

  const load = useCallback(async () => {
    const [p, l] = await Promise.all([fetch('/api/hub/properties'), fetch('/api/hub/links')])
    if (p.ok) setProps((await p.json()).properties)
    if (l.ok) setLinks((await l.json()).links)
  }, [])
  useEffect(() => { load() }, [load])

  async function post(url: string, body: unknown, method = 'POST') {
    const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    setMsg(r.ok ? 'Запазено' : (await r.json()).error); load()
  }

  return (
    <div className="space-y-8">
      <PropertiesNav />
      <h1 className="text-2xl font-bold">Имоти и линкове</h1>
      {msg && <p className="text-sm">{msg}</p>}

      <form className="flex flex-wrap items-end gap-2 text-sm" onSubmit={e => { e.preventDefault(); const f = new FormData(e.currentTarget); post('/api/hub/properties', { name: f.get('name'), groupLabel: f.get('group') || null }); e.currentTarget.reset() }}>
        <label>Нов имот<input name="name" required className="block border p-1" /></label>
        <label>Група (напр. Приморско)<input name="group" className="block border p-1" /></label>
        <button className="rounded bg-black px-3 py-1 text-white">Добави</button>
      </form>

      {props.map(p => {
        const get = (c: 'booking' | 'airbnb') => p.channel_links.find(l => l.channel === c)
        return (
          <section key={p.id} className="space-y-2 rounded border p-3 text-sm">
            <h2 className="font-semibold">{p.name}{p.group_label ? ` · ${p.group_label}` : ''}</h2>
            <form className="space-y-1" onSubmit={e => { e.preventDefault(); const f = new FormData(e.currentTarget); post(`/api/hub/properties/${p.id}/links`, { booking: String(f.get('booking') ?? ''), airbnb: String(f.get('airbnb') ?? '') }, 'PUT') }}>
              <p className="text-gray-500">Линкове, от които ТЕГЛИМ (експорт от Booking и Airbnb):</p>
              {(['booking', 'airbnb'] as const).map(c => (
                <label key={c} className="block">{c === 'booking' ? 'Booking' : 'Airbnb'} (iCal експорт)
                  <input name={c} defaultValue={get(c)?.url ?? ''} placeholder="https://..." className="w-full border p-1" />
                  {get(c) && <span className={get(c)!.fail_count ? 'text-red-600' : 'text-gray-500'}>{get(c)!.fail_count ? `грешка (${get(c)!.fail_count}): ${get(c)!.last_error}` : `последно успешно: ${get(c)!.last_ok_at ?? 'още не'}`}</span>}
                </label>
              ))}
              <button className="rounded bg-black px-3 py-1 text-white">Запази линковете</button>
            </form>
            <div className="rounded bg-amber-50 p-2">
              <p className="font-medium">Линкове, които ДАВАМЕ на платформите</p>
              <p className="text-xs text-amber-800">Не ги слагай в Booking/Airbnb, докато не си минал Етап 2 от плана за тест.</p>
              <p className="break-all">В Booking (импорт): {origin}/api/hub-ical/{p.ical_key}/booking</p>
              <p className="break-all">В Airbnb (импорт): {origin}/api/hub-ical/{p.ical_key}/airbnb</p>
            </div>
          </section>
        )
      })}

      <section className="space-y-2 text-sm">
        <h2 className="text-lg font-semibold">Линкове за чистачка и собственик (само за четене)</h2>
        <form className="flex flex-wrap items-end gap-2" onSubmit={e => {
          e.preventDefault(); const f = new FormData(e.currentTarget)
          const ids = f.getAll('ids').map(String)
          post('/api/hub/links', { kind: f.get('kind'), label: f.get('label') ?? '', propertyIds: ids, groupLabel: f.get('group') || null }); e.currentTarget.reset()
        }}>
          <label>Вид<select name="kind" className="block border p-1"><option value="cleaner">Чистачка</option><option value="owner">Собственик</option></select></label>
          <label>Име<input name="label" className="block border p-1" /></label>
          <label>Група<input name="group" placeholder="по желание" className="block border p-1" /></label>
          <fieldset className="flex flex-wrap gap-2">{props.map(p => <label key={p.id}><input type="checkbox" name="ids" value={p.id} /> {p.name}</label>)}</fieldset>
          <button className="rounded bg-black px-3 py-1 text-white">Създай линк</button>
        </form>
        <p className="text-gray-500">Избери имоти или група; ако не избереш нищо, линкът показва всички имоти.</p>
        {links.map(l => (
          <div key={l.id} className="flex flex-wrap items-center gap-2 rounded border p-2">
            <span className="font-medium">{l.kind === 'cleaner' ? 'Чистачка' : 'Собственик'}: {l.label || '(без име)'}</span>
            <span className="break-all text-gray-600">{origin}/v/{l.token}</span>
            <button className="underline" onClick={() => navigator.clipboard.writeText(`${origin}/v/${l.token}`)}>копирай</button>
            <button className="text-red-600 underline" onClick={async () => { await fetch(`/api/hub/links?id=${l.id}`, { method: 'DELETE' }); load() }}>изтрий (смени токена)</button>
          </div>
        ))}
      </section>
    </div>
  )
}
```

- [ ] **Step 7: Проверка**

```bash
npx tsc --noEmit && npm run lint && npx jest src/lib/hub
npm run dev
```
Ръчно: добави имот; въведи Booking/Airbnb линк; създай резервация със „Задръж"; провери календара (амбър), „Задържани" (таймер), „Платено" (зелено), `Освободи`; създай линк за чистачка и го отвори в прозорец без сесия.

- [ ] **Step 8: Commit** `feat(hub): dashboard calendar, reservation form, holds and setup pages`

---

## Фаза 6: Внедряване на етапи (ръчни проверки, без нов код)

### Task 19: Етап 1 - само четене (2-3 дни)

- [ ] **Step 1:** Деплой на клона като preview; миграцията (Task 8) е приложена в продукционната база **след** успешен тест на клона.
- [ ] **Step 2:** В „Имоти и линкове" добави едното студио и постави **само** линковете за теглене (Booking и Airbnb iCal експорт на имота; в Booking: Календар → Синхронизиране на календари → Експортиране; в Airbnb: Календар → Наличност → Свържи календари → Експорт).
- [ ] **Step 3:** Запази реалните `.ics` като `src/lib/hub/__fixtures__/airbnb-real.ics` / `booking-real.ics` (изтрий лични данни и UID-та, ако има) и добави тест към `ical-import.test.ts`, който ги парсва. Ако нещо не се парсва, поправи парсера **преди** да продължиш.
- [ ] **Step 4:** 2-3 дни сравнявай календара на таблото с реалните календари в екстранетите. Критерий за успех: **всяка нощ съвпада**, `fail_count` е 0, няма фалшиви аларми „ДВОЙНА РЕЗЕРВАЦИЯ".
- [ ] **Step 5:** Commit на реалните фикстури: `test(hub): real feed fixtures`

### Task 20: Етап 2 - един имот, измерване на забавянето

- [ ] **Step 1:** Потвърди в Booking и Airbnb, че импорт на календар е наличен за този обект (Booking: до 20 типа стая; един тип = един апартамент).
- [ ] **Step 2:** Постави износните линкове от „Имоти и линкове": **в Booking (импорт на календар) слагаш линка, който завършва на `/booking`, а в Airbnb (импорт на календар) линка, който завършва на `/airbnb`.** Всеки канал получава заетостта от всичко друго, без собствените си резервации.
- [ ] **Step 3:** Измери забавянето: направи ръчно затваряне (или задръж) на нощ в таблото, запиши часа и следи кога платформата я показва като заета. Повтори 3 пъти по различно време. Запиши средно и най-лошо за Booking и за Airbnb в `docs/superpowers/specs/2026-12-07-property-channel-hub-design.md` (раздел 14) и реши дали прозорецът ти е приемлив.
- [ ] **Step 4:** Тествай и освобождаването: освободи задържане и провери кога датите се връщат свободни.
- [ ] **Step 5:** Тествай конфликт (на тестов имот): направи в Airbnb блок на нощ, заета в таблото от директна резервация, и провери, че идва Telegram „ДВОЙНА РЕЗЕРВАЦИЯ" в рамките на 10 минути.
- [ ] **Step 6:** Тествай грешка: сложи грешен линк за теглене, провери, че след 3 неуспеха (~30 мин) идва Telegram, а датите **не** се освобождават.

### Task 21: Етап 3 - двете студиа, после 2-3 управлявани, едно по едно

- [ ] **Step 1:** Повтори Етап 1 → 2 за всеки следващ имот, не повече от един нов имот на ден.
- [ ] **Step 2:** За управляваните имоти създай линк за собственик и за чистачка (по група). Прегледай страниците: **няма имена и телефони**, междинните почиствания са на ден 4, допълнителните почиствания се виждат, кошарата и допълнителните кърпи/чаршафи се показват.
- [ ] **Step 3:** Връщане назад при проблем: махни износния линк от Booking/Airbnb (платформите запазват последните блокове; провери ръчно календара) и изтрий записа в `channel_links`. Нищо друго не се променя.

---

## Self-review (направен при писане)

- **Покритие на спецификацията:** данни (Task 8), износни линкове по имот и канал без ехо (3, 12), теглене на 10 мин с предпазители (7, 11), задържане/напомняния/освобождаване (5, 13, 15), двойна резервация с аларма и напомняне за „Import now" (4, 11, 15), екрани 1-4 (18), линкове чистачка/собственик без лични данни (17), полета за гости/кошара/кърпи/чаршафи, междинно почистване, допълнително почистване (6, 15, 16, 18), тест по етапи и връщане назад (19-21). Извън обхвата останаха както в спецификацията (банково четене, Apps Script връзка, гост портал).
- **Известни допускания, които се проверяват в Етап 1-2:** форматът на реалните `.ics` (фикстурите са представителни); дали `check_in_date` е `date` или `timestamptz` (кодът реже до 10 символа и приема и двете); потвърждение, че Vercel планът е Pro; дали Booking/Airbnb реално показват импортирани събития като блок за резервации.
- **Типове:** `OccupancyItem`, `GuestPrep`, `StayInput`, `ManualTaskInput`, `CleaningJob`, `SyncDeps`, `LinkRow` се използват с едни и същи имена във всички задачи.
