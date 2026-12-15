import { parsePromoCreate, parsePromoPatch, promoText } from './promo-body'

const s1 = '8f14e45f-ceea-467a-9575-1a3b6c0b6d11'

describe('parsePromoCreate', () => {
  it('приема "4 за 3"', () => {
    expect(parsePromoCreate({ kind: 'free_nights', minNights: 4, payNights: 3, seasonIds: [s1] }).ok).toBe(true)
  })
  it('отказва платени нощувки >= нощувките', () => {
    expect(parsePromoCreate({ kind: 'free_nights', minNights: 4, payNights: 4, seasonIds: [s1] }).ok).toBe(false)
  })
  it('иска поне един сезон', () => {
    expect(parsePromoCreate({ kind: 'free_nights', minNights: 4, payNights: 3, seasonIds: [] }).ok).toBe(false)
  })
  it('приема процент и отказва 0 или над 100', () => {
    expect(parsePromoCreate({ kind: 'percent', minNights: 1, percent: 10, seasonIds: [s1] }).ok).toBe(true)
    expect(parsePromoCreate({ kind: 'percent', minNights: 1, percent: 0, seasonIds: [s1] }).ok).toBe(false)
    expect(parsePromoCreate({ kind: 'percent', minNights: 1, percent: 101, seasonIds: [s1] }).ok).toBe(false)
  })
})

describe('parsePromoPatch и текст', () => {
  it('иска поне едно поле', () => {
    expect(parsePromoPatch({}).ok).toBe(false)
    expect(parsePromoPatch({ active: false }).ok).toBe(true)
  })
  it('описва правилата', () => {
    expect(promoText({ kind: 'free_nights', minNights: 7, payNights: 5, percent: null })).toBe('7 нощувки: плащат се 5')
    expect(promoText({ kind: 'percent', minNights: 1, payNights: null, percent: 10 })).toBe('−10 % от цената')
  })
})
