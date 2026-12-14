import { applyMidstayAction, midstayDates, midstayItems, midstayPossible, parseOverrides, scheduledMidstays } from './midstay'

const START = '2026-07-01'
const END = '2026-07-16' // 15 нощувки

describe('scheduledMidstays', () => {
  it('ден 4, 8, 12 за 15 нощувки', () => {
    expect(scheduledMidstays(START, END)).toEqual(['2026-07-04', '2026-07-08', '2026-07-12'])
  })
  it('няма при 4 нощувки', () => {
    expect(scheduledMidstays('2026-07-06', '2026-07-10')).toEqual([])
    expect(midstayPossible('2026-07-06', '2026-07-10')).toBe(false)
  })
  it('едно при 5 нощувки', () => {
    expect(scheduledMidstays('2026-07-06', '2026-07-11')).toEqual(['2026-07-09'])
    expect(midstayPossible('2026-07-06', '2026-07-11')).toBe(true)
  })
})

describe('parseOverrides', () => {
  it('приема само валидни дати и null', () => {
    expect(parseOverrides({ '2026-07-04': null, '2026-07-08': '2026-07-07', x: '2026-07-01', '2026-07-12': 'утре', '2026-07-13': 5 }))
      .toEqual({ '2026-07-04': null, '2026-07-08': '2026-07-07' })
  })
  it('друго от обект е празно', () => {
    expect(parseOverrides(null)).toEqual({})
    expect(parseOverrides([])).toEqual({})
    expect(parseOverrides('x')).toEqual({})
  })
})

describe('midstayItems и midstayDates', () => {
  it('отказаното го няма, преместеното е на новата дата', () => {
    const o = { '2026-07-04': null, '2026-07-08': '2026-07-07' }
    expect(midstayItems(START, END, o)).toEqual([
      { planned: '2026-07-04', date: null },
      { planned: '2026-07-08', date: '2026-07-07' },
      { planned: '2026-07-12', date: '2026-07-12' },
    ])
    expect(midstayDates(START, END, o)).toEqual(['2026-07-07', '2026-07-12'])
  })
  it('без повторения, когато две се събират на една дата', () => {
    expect(midstayDates(START, END, { '2026-07-04': '2026-07-08' })).toEqual(['2026-07-08', '2026-07-12'])
  })
})

describe('applyMidstayAction', () => {
  const today = '2026-07-02'
  it('откажи следващото, другите остават', () => {
    const r = applyMidstayAction(START, END, {}, { planned: '2026-07-04', action: 'skip' }, today)
    expect(r).toEqual({ ok: true, overrides: { '2026-07-04': null } })
  })
  it('премести на друга дата вътре в престоя', () => {
    const r = applyMidstayAction(START, END, {}, { planned: '2026-07-04', action: 'move', to: '2026-07-07' }, today)
    expect(r).toEqual({ ok: true, overrides: { '2026-07-04': '2026-07-07' } })
  })
  it('преместване на същата дата маха промяната', () => {
    const r = applyMidstayAction(START, END, { '2026-07-04': '2026-07-07' }, { planned: '2026-07-04', action: 'move', to: '2026-07-04' }, today)
    expect(r).toEqual({ ok: true, overrides: {} })
  })
  it('върни обратно', () => {
    const r = applyMidstayAction(START, END, { '2026-07-04': null }, { planned: '2026-07-04', action: 'reset' }, today)
    expect(r).toEqual({ ok: true, overrides: {} })
  })
  it('непланирана дата се отхвърля', () => {
    expect(applyMidstayAction(START, END, {}, { planned: '2026-07-05', action: 'skip' }, today)).toEqual({ ok: false, error: 'unknown_date' })
  })
  it('днес и минало не се пипат (чистачката няма срок)', () => {
    expect(applyMidstayAction(START, END, {}, { planned: '2026-07-04', action: 'skip' }, '2026-07-04')).toEqual({ ok: false, error: 'too_late' })
    expect(applyMidstayAction(START, END, {}, { planned: '2026-07-04', action: 'skip' }, '2026-07-10')).toEqual({ ok: false, error: 'too_late' })
  })
  it('нова дата: не в миналото, не на пристигане, не на напускане, не извън престоя', () => {
    const mv = (to: string) => applyMidstayAction(START, END, {}, { planned: '2026-07-08', action: 'move', to }, today)
    expect(mv('2026-07-02')).toEqual({ ok: false, error: 'bad_target' })
    expect(mv('2026-07-01')).toEqual({ ok: false, error: 'bad_target' })
    expect(mv('2026-07-16')).toEqual({ ok: false, error: 'bad_target' })
    expect(mv('2026-08-01')).toEqual({ ok: false, error: 'bad_target' })
    expect(mv('утре')).toEqual({ ok: false, error: 'bad_target' })
    expect(mv('2026-07-03')).toEqual({ ok: true, overrides: { '2026-07-08': '2026-07-03' } })
  })
})
