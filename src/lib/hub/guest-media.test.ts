import { captionFor, kindFromPath, mediaPath, parseMediaCreate, parseMediaPatch, parseUploadRequest, pathBelongsTo, visibleSections } from './guest-media'
import { translateTexts } from './guest-translate'

const T = '11111111-1111-4111-8111-111111111111'
const P = '22222222-2222-4222-8222-222222222222'
const F = '33333333-3333-4333-8333-333333333333'

describe('parseUploadRequest', () => {
  it('приема снимка и клип и дава разширение и вид', () => {
    const a = parseUploadRequest({ ownerType: 'property', ownerId: P, section: 'entrance', mime: 'image/jpeg', size: 300000 })
    expect(a).toEqual({ ok: true, value: expect.objectContaining({ ext: 'jpg', kind: 'image' }) })
    const b = parseUploadRequest({ ownerType: 'property', ownerId: P, section: 'parking', mime: 'video/quicktime', size: 40_000_000 })
    expect(b.ok && b.value.kind).toBe('video')
  })
  it('отказва непознат тип, голям файл, непознат раздел и чужд собственик', () => {
    expect(parseUploadRequest({ ownerType: 'property', ownerId: P, section: 'entrance', mime: 'image/heic', size: 10 })).toMatchObject({ ok: false })
    expect(parseUploadRequest({ ownerType: 'property', ownerId: P, section: 'entrance', mime: 'video/mp4', size: 60 * 1024 * 1024 }))
      .toEqual({ ok: false, error: 'Файлът е над 50 MB. Скъси клипа до около 1 минута.' })
    expect(parseUploadRequest({ ownerType: 'property', ownerId: P, section: 'kitchen', mime: 'image/png', size: 10 }).ok).toBe(false)
    expect(parseUploadRequest({ ownerType: 'place', ownerId: P, section: 'arrival', mime: 'image/png', size: 10 }).ok).toBe(false)
    expect(parseUploadRequest({ ownerType: 'place', ownerId: P, mime: 'image/png', size: 10 }).ok).toBe(true)
    expect(parseUploadRequest({ ownerType: 'room', ownerId: P, mime: 'image/png', size: 10 }).ok).toBe(false)
  })
})

describe('пътища', () => {
  it('започват с наемателя и се проверяват', () => {
    const p = mediaPath(T, F, 'mp4')
    expect(p).toBe(`${T}/${F}.mp4`)
    expect(pathBelongsTo(p, T)).toBe(true)
    expect(pathBelongsTo(p, P)).toBe(false)
    expect(pathBelongsTo(`${T}/../x.jpg`, T)).toBe(false)
    expect(kindFromPath(p)).toBe('video')
    expect(kindFromPath(`${T}/${F}.jpg`)).toBe('image')
    expect(kindFromPath(`${T}/${F}.exe`)).toBeNull()
  })
})

describe('create/patch', () => {
  it('надписът е по избор и се подрязва', () => {
    expect(parseMediaCreate({ ownerType: 'property', ownerId: P, section: 'arrival', path: 'x', size: 5, caption: ' Вход ' }))
      .toEqual({ ok: true, value: { ownerType: 'property', ownerId: P, section: 'arrival', path: 'x', size: 5, caption: 'Вход' } })
    expect(parseMediaCreate({ ownerType: 'appliance', ownerId: P, path: 'x', size: 5 })).toMatchObject({ ok: true, value: { ownerType: 'appliance', section: null } })
    expect(parseMediaCreate({ ownerType: 'appliance', ownerId: P, section: 'arrival', path: 'x', size: 5 }).ok).toBe(false)
    expect(parseMediaCreate({ ownerType: 'property', ownerId: P, path: 'x', size: 5 }).ok).toBe(false)
    expect(parseMediaPatch({})).toEqual({ ok: false, error: 'Няма полета за промяна' })
    expect(parseMediaPatch({ caption: 'а'.repeat(301) }).ok).toBe(false)
  })
})

describe('visibleSections', () => {
  it('задържана не вижда нищо; вход и паркинг само с кода', () => {
    expect([...visibleSections({ confirmed: false, accessShown: false })]).toEqual([])
    expect([...visibleSections({ confirmed: true, accessShown: false })].sort()).toEqual(['apartment', 'arrival'])
    expect([...visibleSections({ confirmed: true, accessShown: true })].sort()).toEqual(['apartment', 'arrival', 'entrance', 'parking'])
  })
  it('надпис на английски пада към българския', () => {
    expect(captionFor({ caption: 'Ключ', captionEn: '' }, 'en')).toBe('Ключ')
    expect(captionFor({ caption: 'Ключ', captionEn: 'Key' }, 'en')).toBe('Key')
    expect(captionFor({ caption: 'Ключ', captionEn: 'Key' }, 'bg')).toBe('Ключ')
  })
})

describe('translateTexts', () => {
  it('превежда само непразните', async () => {
    const complete = jest.fn(async (_s: string, u: string) => {
      expect(JSON.parse(u)).toEqual({ a: 'Ключът е вляво' })
      return 'Ето: {"a": "The key is on the left"}'
    })
    expect(await translateTexts({ a: 'Ключът е вляво', b: '  ' }, complete)).toEqual({ a: 'The key is on the left', b: '' })
  })
  it('празно не вика модела; липсващ ключ хвърля', async () => {
    const none = jest.fn()
    expect(await translateTexts({ a: '' }, none)).toEqual({ a: '' })
    expect(none).not.toHaveBeenCalled()
    await expect(translateTexts({ a: 'x' }, async () => '{"b":"y"}')).rejects.toThrow()
    await expect(translateTexts({ a: 'x' }, async () => 'no json')).rejects.toThrow()
  })
})
