import { findAvailability, type AvailabilityProperty } from './availability'
import type { OccupancyItem, Source } from './types'

const prop = (id: string, o: Partial<AvailabilityProperty> = {}): AvailabilityProperty => ({
  id, name: id, city: 'Приморско', building: 'Хотел X', capacityGuests: 4,
  nightlyRate: 50, weekendRate: null, cleaningFee: null, minStay: null, ...o,
})
const item = (start: string, end: string, source: Source = 'booking'): OccupancyItem => ({ start, end, source, refId: 'r', label: 'Иван Иванов' })
const base = { from: '2027-07-06', to: '2027-07-09' } // вт-пт, 3 нощи

describe('findAvailability', () => {
  it('свободен без заетост, застъпен не е свободен', () => {
    const r = findAvailability({ ...base, properties: [prop('a'), prop('b')], occupancy: { b: [item('2027-07-01', '2027-07-20')] } })
    expect(r.free.map(x => x.propertyId)).toEqual(['a'])
    expect(r.almostFree).toEqual([])
  })
  it('гръб до гръб е позволено', () => {
    const r = findAvailability({ ...base, properties: [prop('a')], occupancy: { a: [item('2027-07-01', '2027-07-06'), item('2027-07-09', '2027-07-12')] } })
    expect(r.free).toHaveLength(1)
  })
  it('задържането блокира', () => {
    const r = findAvailability({ ...base, properties: [prop('a')], occupancy: { a: [item('2027-07-01', '2027-07-20', 'hold')] } })
    expect(r.free).toHaveLength(0)
  })
  it('почти свободен при 1 и 2 блокирани нощи, не при 3', () => {
    const occ = {
      a: [item('2027-07-08', '2027-07-10', 'airbnb')], // 1 нощ (08)
      b: [item('2027-07-07', '2027-07-12', 'manual')], // 2 нощи (07,08)
      c: [item('2027-07-06', '2027-07-09', 'direct')], // 3 нощи
    }
    const r = findAvailability({ ...base, properties: [prop('a'), prop('b'), prop('c')], occupancy: occ })
    expect(r.free).toEqual([])
    expect(r.almostFree.map(x => x.propertyId)).toEqual(['a', 'b'])
    expect(r.almostFree[0].blockedBy).toEqual([{ start: '2027-07-08', end: '2027-07-10', source: 'airbnb' }])
    expect(r.almostFree[0].freeNights).toEqual(['2027-07-06', '2027-07-07'])
    expect(r.almostFree[1].freeNights).toEqual(['2027-07-06'])
  })
  it('не изтича име на гост', () => {
    const r = findAvailability({ ...base, properties: [prop('a')], occupancy: { a: [item('2027-07-08', '2027-07-10', 'direct')] } })
    expect(JSON.stringify(r)).not.toContain('Иван')
  })
  it('филтър по гости; null капацитет остава с флаг', () => {
    const r = findAvailability({ ...base, guests: 5, properties: [prop('a', { capacityGuests: 4 }), prop('b', { capacityGuests: 6 }), prop('c', { capacityGuests: null })], occupancy: {} })
    expect(r.free.map(x => x.propertyId)).toEqual(['b', 'c'])
    expect(r.free.find(x => x.propertyId === 'c')?.capacityUnknown).toBe(true)
    expect(r.free.find(x => x.propertyId === 'b')?.capacityUnknown).toBe(false)
  })
  it('филтри по град и сграда без значение на регистъра', () => {
    const props = [prop('a'), prop('b', { city: 'Созопол', building: 'ул. Аполония 5' }), prop('c', { city: null, building: null })]
    expect(findAvailability({ ...base, city: ' созопол ', properties: props, occupancy: {} }).free.map(x => x.propertyId)).toEqual(['b'])
    expect(findAvailability({ ...base, building: 'ХОТЕЛ x', properties: props, occupancy: {} }).free.map(x => x.propertyId)).toEqual(['a'])
    expect(findAvailability({ ...base, city: '  ', building: '', properties: props, occupancy: {} }).free).toHaveLength(3)
  })
  it('подредба по град, сграда, име', () => {
    const props = [
      prop('1', { name: 'Б', city: 'Созопол', building: 'А' }),
      prop('2', { name: 'Я', city: 'Градина', building: 'Б' }),
      prop('3', { name: 'А', city: 'Градина', building: 'Б' }),
      prop('4', { name: 'М', city: 'Градина', building: 'А' }),
    ]
    expect(findAvailability({ ...base, properties: props, occupancy: {} }).free.map(x => x.propertyId)).toEqual(['4', '3', '2', '1'])
  })
  it('цена и предупреждение за минимален престой', () => {
    const r = findAvailability({ ...base, properties: [prop('a', { minStay: 5 }), prop('b', { nightlyRate: null })], occupancy: {} })
    const a = r.free.find(x => x.propertyId === 'a')!
    expect(a.quote?.total).toBe(150)
    expect(a.minStayWarning).toBe(true)
    expect(r.free.find(x => x.propertyId === 'b')?.quote).toBeNull()
    expect(findAvailability({ ...base, properties: [prop('a', { minStay: 3 })], occupancy: {} }).free[0].minStayWarning).toBe(false)
  })
  it('цената ползва сезоните; липсваща цена дава quoteMissing', () => {
    const seasons = [{ id: 's1', name: 'Висок', start: '2027-07-01', end: '2027-07-07' }]
    const props = [
      prop('a', { seasonRates: { s1: { nightlyRate: 100, weekendRate: null } } }),
      prop('b'), // основна 50
      prop('c', { nightlyRate: null }), // без цена за нощи извън сезона
    ]
    const r = findAvailability({ ...base, seasons, properties: props, occupancy: {} })
    // нощи 06 (в сезона), 07 (в сезона), 08 (извън)
    const a = r.free.find(x => x.propertyId === 'a')!
    expect(a.quote?.total).toBe(100 + 100 + 50)
    expect(a.quoteMissing).toBe(false)
    expect(a.missingNights).toBe(0)
    const c = r.free.find(x => x.propertyId === 'c')!
    expect(c.quote).toBeNull()
    expect(c.quoteMissing).toBe(true)
    expect(c.missingNights).toBe(3)
    expect(r.free.find(x => x.propertyId === 'b')!.quote?.total).toBe(150)
  })
  it('сезонна цена покрива имот без основна цена', () => {
    const seasons = [{ id: 's1', name: 'Висок', start: '2027-07-01', end: '2027-07-31' }]
    const r = findAvailability({ ...base, seasons, properties: [prop('c', { nightlyRate: null, seasonRates: { s1: { nightlyRate: 80, weekendRate: null } } })], occupancy: {} })
    expect(r.free[0].quote?.total).toBe(240)
    expect(r.free[0].quoteMissing).toBe(false)
  })
  it('невалиден период дава празен резултат', () => {
    expect(findAvailability({ from: '2027-07-09', to: '2027-07-09', properties: [prop('a')], occupancy: {} })).toEqual({ free: [], almostFree: [] })
    expect(findAvailability({ from: '2027-07-10', to: '2027-07-09', properties: [prop('a')], occupancy: {} })).toEqual({ free: [], almostFree: [] })
  })
})
