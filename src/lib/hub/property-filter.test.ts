import { ALL, NONE, buildingOptions, cityOptions, filterProperties, sanitizeFilter, type FilterableProperty } from './property-filter'

const P: FilterableProperty[] = [
  { id: '1', name: 'Студио 222', city: 'Приморско', building: 'Сграда А' },
  { id: '2', name: 'Студио 224', city: 'приморско ', building: 'сграда а' },
  { id: '3', name: 'Градина 1', city: 'Приморско', building: null },
  { id: '4', name: 'Хотел 5', city: 'Созопол', building: 'Хотел Лазур' },
  { id: '5', name: 'Без град', city: null, building: null },
]

describe('cityOptions', () => {
  it('merges spellings, sorts and puts "no city" last', () => {
    expect(cityOptions(P).map(o => o.label)).toEqual(['Приморско', 'Созопол', 'Без град'])
    expect(cityOptions(P)[2].value).toBe(NONE)
  })
})

describe('buildingOptions', () => {
  it('lists buildings of the chosen city only', () => {
    expect(buildingOptions(P, 'приморско').map(o => o.label)).toEqual(['Сграда А', 'Без сграда'])
    expect(buildingOptions(P, 'созопол').map(o => o.label)).toEqual(['Хотел Лазур'])
  })
  it('has no "no building" entry when nobody has a building', () => {
    expect(buildingOptions([{ id: '9', name: 'x', city: 'Варна' }], ALL)).toEqual([])
  })
})

describe('filterProperties', () => {
  it('filters by city and building together', () => {
    expect(filterProperties(P, { city: 'приморско', building: ALL }).map(p => p.id)).toEqual(['1', '2', '3'])
    expect(filterProperties(P, { city: 'приморско', building: 'сграда а' }).map(p => p.id)).toEqual(['1', '2'])
    expect(filterProperties(P, { city: NONE, building: ALL }).map(p => p.id)).toEqual(['5'])
    expect(filterProperties(P, { city: ALL, building: ALL })).toHaveLength(5)
  })
})

describe('sanitizeFilter', () => {
  it('drops a saved choice that no longer exists', () => {
    expect(sanitizeFilter(P, { city: 'варна', building: ALL })).toEqual({ city: ALL, building: ALL })
    expect(sanitizeFilter(P, { city: 'созопол', building: 'сграда а' })).toEqual({ city: 'созопол', building: ALL })
    expect(sanitizeFilter(P, { city: 'приморско', building: 'сграда а' })).toEqual({ city: 'приморско', building: 'сграда а' })
  })
})
