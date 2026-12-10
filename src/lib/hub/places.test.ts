import { groupPlaces, normCity, parsePlaceBody, parsePlaceCreate, placeFor, placeFromRow } from './places'

const P = '22222222-2222-4222-8222-222222222222'

describe('normCity', () => {
  it('без значение от главни букви и интервали', () => {
    expect(normCity('  Приморско ')).toBe('приморско')
    expect(normCity('Свети  Влас')).toBe('свети влас')
    expect(normCity(null)).toBe('')
  })
})

describe('parsePlaceCreate', () => {
  it('за град или за имот, не и двете', () => {
    expect(parsePlaceCreate({ city: 'Приморско', category: 'beach', name: 'Северен плаж' }))
      .toMatchObject({ ok: true, value: { city: 'приморско', propertyId: null, mapUrl: '', description: '' } })
    expect(parsePlaceCreate({ propertyId: P, category: 'other', name: 'Кафене долу' })).toMatchObject({ ok: true, value: { city: null, propertyId: P } })
    expect(parsePlaceCreate({ city: 'Приморско', propertyId: P, category: 'beach', name: 'x' })).toEqual({ ok: false, error: 'Мястото е или за град, или за един имот' })
    expect(parsePlaceCreate({ category: 'beach', name: 'x' }).ok).toBe(false)
  })
  it('категория, име и линк се проверяват', () => {
    expect(parsePlaceBody({ category: 'bar', name: 'x' }).ok).toBe(false)
    expect(parsePlaceBody({ category: 'shop', name: '' })).toEqual({ ok: false, error: 'Напиши име' })
    expect(parsePlaceBody({ category: 'shop', name: 'x', mapUrl: 'http://x' })).toEqual({ ok: false, error: 'Линкът към картата трябва да започва с https://' })
  })
})

describe('placeFor и groupPlaces', () => {
  const row = (o: Record<string, unknown>) => placeFromRow({ id: 'x', city: 'приморско', property_id: null, category: 'restaurant', name: 'Н', description: 'Д', name_en: '', description_en: '', map_url: '', position: 0, ...o })
  it('английски с падане към българския', () => {
    expect(placeFor(row({ name_en: 'Star' }), 'en')).toEqual({ name: 'Star', description: 'Д' })
  })
  it('групи в реда на категориите; градските преди своите', () => {
    const g = groupPlaces([
      row({ id: 'a', category: 'beach', position: 1 }),
      row({ id: 'b', category: 'restaurant', property_id: P, city: null, position: 0 }),
      row({ id: 'c', category: 'restaurant', position: 3 }),
      row({ id: 'd', category: 'nonsense' }),
    ])
    expect(g.map(x => x.category)).toEqual(['restaurant', 'beach', 'other'])
    expect(g[0].items.map(i => i.id)).toEqual(['c', 'b'])
  })
})
