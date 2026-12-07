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
  it('saveResult throwing is recorded as a failure', async () => {
    const { d, calls } = deps(cal(ev('a', '20260710', '20260715')))
    d.saveResult = async () => { throw new Error('db down') }
    const r = await syncLink(link, d, TODAY)
    expect(r).toMatchObject({ status: 'failed', failCount: 1 })
    expect(calls.failures).toBe(1)
  })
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
