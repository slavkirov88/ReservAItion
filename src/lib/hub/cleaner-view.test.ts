import { prepText, jobTitle, jobBadge, jobInstructions, ownerRows, isValidToken, parseWeek, turnoverState, groupJobsByCity } from './cleaner-view'
import type { GuestPrep, OccupancyItem } from './types'

const base: GuestPrep = { adults: 2, children: 0, cot: false, extraTowels: 0, extraSheets: 0, note: '', known: true }

describe('prepText', () => {
  it('null е празен низ', () => expect(prepText(null)).toBe(''))
  it('пълен пример', () => {
    expect(prepText({ ...base, children: 1, cot: true, extraTowels: 2, extraSheets: 1, note: 'късно' }))
      .toBe('2 възрастни · 1 дете · кошара · +2 кърпи · +1 комплект чаршафи · късно')
  })
  it('единствено и множествено число', () => {
    expect(prepText({ ...base, adults: 1 })).toBe('1 възрастен')
    expect(prepText({ ...base, children: 2, extraTowels: 1, extraSheets: 3 })).toBe('2 възрастни · 2 деца · +1 кърпа · +3 комплекта чаршафи')
  })
  it('непознат брой гости', () => {
    expect(prepText({ ...base, adults: null, known: false })).toBe('Брой гости: непознат, питай')
    expect(prepText({ ...base, adults: null, known: false, note: 'бележка' })).toBe('Брой гости: непознат, питай · бележка')
  })
})

describe('jobTitle', () => {
  it('заглавия', () => {
    expect(jobTitle('turnover')).toBe('Смяна')
    expect(jobTitle('midstay')).toBe('Междинно почистване')
    expect(jobTitle('extra')).toBe('Допълнително почистване')
  })
})

describe('jobBadge и jobInstructions', () => {
  it('смяната е червена, междинното синьо, различават се по текст', () => {
    expect(jobBadge('turnover')).toEqual({ label: 'СМЯНА НА ГОСТИ', tone: 'red' })
    expect(jobBadge('midstay')).toEqual({ label: 'МЕЖДИННО', tone: 'blue' })
    expect(jobBadge('extra').label).toBe('ДОПЪЛНИТЕЛНО')
  })
  it('междинното има 4-те неща, снимка преди и след, и белина само в краен случай', () => {
    const t = jobInstructions('midstay').join(' ')
    for (const w of ['чаршафите и хавлиите', 'боклука', 'Прахосмукачка', 'Пране', 'белина', 'в краен случай', 'снимка преди и след']) expect(t).toContain(w)
  })
  it('смяната е пълно почистване, допълнителното няма стандартен текст', () => {
    expect(jobInstructions('turnover').join(' ')).toContain('Пълно почистване')
    expect(jobInstructions('extra')).toEqual([])
  })
})

describe('ownerRows', () => {
  it('връща само начало и край, без имена', () => {
    const items: OccupancyItem[] = [{ start: '2026-12-10', end: '2026-12-12', source: 'direct', refId: 'r1', label: 'Иван Иванов +359888123456' }]
    const rows = ownerRows(items)
    expect(rows).toEqual([{ start: '2026-12-10', end: '2026-12-12' }])
    expect(Object.keys(rows[0]).sort()).toEqual(['end', 'start'])
    expect(JSON.stringify(rows)).not.toContain('Иван')
  })
})

describe('isValidToken', () => {
  it('приема 64 hex малки букви', () => expect(isValidToken('a'.repeat(64))).toBe(true))
  it('отхвърля останалото', () => {
    for (const t of ['', 'abc', 'A'.repeat(64), 'g'.repeat(64), 'a'.repeat(65), 'a'.repeat(63) + '\n'])
      expect(isValidToken(t)).toBe(false)
  })
})

describe('parseWeek', () => {
  it('валидна дата', () => expect(parseWeek('2026-12-07')).toBe('2026-12-07'))
  it('невалидни стойности дават null', () => {
    for (const w of [undefined, '', 'x', '2026-02-30', '2026-13-01', '2026-1-1', '2026-12-07x'])
      expect(parseWeek(w)).toBeNull()
  })
})

describe('turnoverState', () => {
  it('is free when the guests pressed the button, waiting otherwise, only for today\'s turnover', () => {
    expect(turnoverState({ kind: 'turnover', date: '2027-07-10', left: true }, '2027-07-10')).toBe('free')
    expect(turnoverState({ kind: 'turnover', date: '2027-07-10', left: false }, '2027-07-10')).toBe('waiting')
    expect(turnoverState({ kind: 'turnover', date: '2027-07-11', left: true }, '2027-07-10')).toBeNull()
    expect(turnoverState({ kind: 'midstay', date: '2027-07-10', left: false }, '2027-07-10')).toBeNull()
  })
})

describe('groupJobsByCity', () => {
  const props = new Map([
    ['a', { name: 'Студио 2', city: 'Приморско' }],
    ['b', { name: 'Апартамент 1', city: 'Приморско' }],
    ['c', { name: 'Къща', city: 'Бургас' }],
    ['d', { name: 'Без град', city: '' }],
  ])
  it('groups by city alphabetically, no-city last, and sorts by time then name inside', () => {
    const jobs = [
      { propertyId: 'd', time: null }, { propertyId: 'a', time: null }, { propertyId: 'c', time: null }, { propertyId: 'b', time: '09:00' },
    ]
    const g = groupJobsByCity(jobs, props)
    expect(g.map(x => x.city)).toEqual(['Бургас', 'Приморско', ''])
    expect(g[1].jobs.map(j => j.propertyId)).toEqual(['b', 'a'])
  })
})
