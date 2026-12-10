'use client'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import type { FaqItem, GuestContent } from '@/lib/hub/guest-page-content'
import type { MediaItem, MediaSection } from '@/lib/hub/guest-media'
import { Field, FieldGroup, SaveBar, useDraft } from './fields'
import { MediaManager } from './MediaManager'
import { AppliancesEditor } from './AppliancesEditor'
import { PlacesEditor } from './PlacesEditor'
import { errorOf, type Prop } from './shared'

type TextKey = Exclude<keyof GuestContent, 'faq'>
const FIELDS: { key: TextKey; label: string; hint?: string; area?: boolean; wide?: boolean; group: 'arrival' | 'access' | 'info' }[] = [
  { key: 'checkInTime', label: 'Час за настаняване', hint: 'Напр. след 15:00', group: 'arrival' },
  { key: 'checkOutTime', label: 'Час за напускане', hint: 'Напр. до 11:00', group: 'arrival' },
  { key: 'address', label: 'Адрес и как се стига', area: true, wide: true, group: 'arrival' },
  { key: 'mapUrl', label: 'Линк към картата', hint: 'Google Maps: намери сградата → Сподели → Копирай връзката. Гостът го вижда като бутон „Отвори в картата“.', wide: true, group: 'arrival' },
  { key: 'entrance', label: 'Как се влиза (код, ключове, вход)', hint: 'Скрито, докато не стане 1 ден преди пристигане.', area: true, wide: true, group: 'access' },
  { key: 'wifiName', label: 'Wi-Fi мрежа', group: 'access' },
  { key: 'wifiPassword', label: 'Wi-Fi парола', group: 'access' },
  { key: 'parking', label: 'Паркинг', area: true, wide: true, group: 'access' },
  { key: 'rules', label: 'Правила', area: true, wide: true, group: 'info' },
  { key: 'checkOutInfo', label: 'При напускане', hint: 'Напр. оставете ключа на масата.', area: true, wide: true, group: 'info' },
  { key: 'phone', label: 'Телефон за връзка', hint: 'С код на държавата, напр. +359888123456.', group: 'info' },
]
const NOT_TRANSLATED: TextKey[] = ['wifiName', 'wifiPassword', 'phone', 'mapUrl']
const GROUPS = { arrival: 'Пристигане', access: 'Вход и Wi-Fi (само 1 ден преди пристигане)', info: 'Правила и контакт' } as const

function FaqEditor({ items, onChange }: { items: FaqItem[]; onChange: (v: FaqItem[]) => void }) {
  const upd = (i: number, patch: Partial<FaqItem>) => onChange(items.map((x, j) => (j === i ? { ...x, ...patch } : x)))
  return (
    <div className="space-y-3 sm:col-span-2">
      {items.map((f, i) => (
        <div key={i} className="space-y-2 rounded-lg border p-3">
          <Input aria-label={`Въпрос ${i + 1}`} placeholder="Въпрос" maxLength={200} value={f.q} onChange={e => upd(i, { q: e.target.value })} />
          <Textarea aria-label={`Отговор ${i + 1}`} placeholder="Отговор" maxLength={1500} value={f.a} onChange={e => upd(i, { a: e.target.value })} />
          <Button type="button" variant="ghost" size="sm" onClick={() => onChange(items.filter((_, j) => j !== i))}>Махни</Button>
        </div>
      ))}
    </div>
  )
}

type Media = MediaItem & { position: number }
const GROUP_MEDIA: Record<'arrival' | 'access' | 'info', MediaSection[]> = { arrival: ['arrival'], access: ['entrance', 'parking'], info: [] }

function GuestForm({ p, others, saved, savedEn, onSaved, media, reloadMedia }: {
  p: Prop; others: Prop[]; saved: GuestContent; savedEn: GuestContent; onSaved: (c: GuestContent, en: GuestContent) => void; media: Media[]; reloadMedia: () => void
}) {
  const mediaFor = (s: MediaSection) => <MediaManager key={s} ownerId={p.id} section={s} items={media.filter(m => m.section === s)} onChanged={reloadMedia} />
  const { draft, set, dirty } = useDraft(saved)
  const [en, setEn] = useState(savedEn)
  const [enEdited, setEnEdited] = useState(false)
  const [saving, setSaving] = useState(false)
  const enSet = (patch: Partial<GuestContent>) => { setEn(e => ({ ...e, ...patch })); setEnEdited(true) }

  async function save() {
    setSaving(true)
    try {
      const r = await fetch(`/api/hub/properties/${p.id}/guest-page`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: draft, ...(enEdited ? { contentEn: en } : {}) }),
      })
      if (!r.ok) { toast.error(await errorOf(r)); return }
      const d = await r.json() as { content: GuestContent; contentEn: GuestContent; warning: string | null }
      setEn(d.contentEn); setEnEdited(false)
      onSaved(d.content, d.contentEn)
      if (d.warning) toast.warning(d.warning); else toast.success('Запазено. Преводът на английски е обновен.')
    } catch { toast.error('Грешка при връзката') } finally { setSaving(false) }
  }

  const bgField = (f: (typeof FIELDS)[number]) => (
    <Field key={f.key} id={`g-${f.key}`} label={f.label} hint={f.hint} wide={f.wide}>
      {f.area
        ? <Textarea id={`g-${f.key}`} rows={3} value={draft[f.key]} onChange={e => set({ [f.key]: e.target.value } as Partial<GuestContent>)} />
        : <Input id={`g-${f.key}`} value={draft[f.key]} onChange={e => set({ [f.key]: e.target.value } as Partial<GuestContent>)} />}
    </Field>
  )

  return (
    <div className="space-y-4">
      <p className="rounded-lg bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
        Тук пишеш само на български. При запазване автоматично се прави превод на английски. Гостът отваря страницата си от личния линк (бутон „Копирай съобщение за госта“ в Резервации). Снимките и клиповете се записват веднага, без „Запази“.
      </p>
      {(['arrival', 'access', 'info'] as const).map(g => (
        <FieldGroup key={g} title={GROUPS[g]}>{FIELDS.filter(f => f.group === g).map(bgField)}{GROUP_MEDIA[g].map(mediaFor)}</FieldGroup>
      ))}
      <FieldGroup title="Апартаментът" hint="Снимки и клипове от апартамента. Гостът ги вижда след потвърждаване.">{mediaFor('apartment')}</FieldGroup>
      <FieldGroup title="Уреди" hint="Как се ползва всеки уред. Записва се с бутона на всеки уред и се превежда автоматично."><AppliancesEditor p={p} others={others} /></FieldGroup>
      <FieldGroup title="Наоколо: свои места" hint={p.city ? `Местата за целия град (${p.city}) се пишат в Настройки → Наоколо. Тук добавяш места само за този имот.` : 'Попълни „Град“ в Данни, за да се показват и местата за целия град. Тук добавяш места само за този имот.'}><PlacesEditor scope={{ propertyId: p.id }} /></FieldGroup>
      <FieldGroup title="Въпроси и отговори" hint="Неща, които гостите често питат. Показват се като разгъваеми редове.">
        <FaqEditor items={draft.faq} onChange={faq => set({ faq })} />
        <div className="sm:col-span-2">
          <Button type="button" variant="outline" size="sm" disabled={draft.faq.length >= 20} onClick={() => set({ faq: [...draft.faq, { q: '', a: '' }] })}>Добави въпрос</Button>
        </div>
      </FieldGroup>

      <details className="rounded-xl border p-4">
        <summary className="cursor-pointer text-sm font-semibold">Превод на английски (автоматичен, можеш да го поправиш)</summary>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          {FIELDS.filter(f => !NOT_TRANSLATED.includes(f.key)).map(f => (
            <div key={f.key} className={f.wide ? 'space-y-1.5 sm:col-span-2' : 'space-y-1.5'}>
              <Label htmlFor={`en-${f.key}`}>{f.label}</Label>
              {f.area
                ? <Textarea id={`en-${f.key}`} rows={3} value={en[f.key]} onChange={e => enSet({ [f.key]: e.target.value } as Partial<GuestContent>)} />
                : <Input id={`en-${f.key}`} value={en[f.key]} onChange={e => enSet({ [f.key]: e.target.value } as Partial<GuestContent>)} />}
            </div>
          ))}
          {en.faq.map((f, i) => (
            <div key={i} className="space-y-2 rounded-lg border p-3 sm:col-span-2">
              <Input aria-label={`Question ${i + 1}`} value={f.q} onChange={e => enSet({ faq: en.faq.map((x, j) => (j === i ? { ...x, q: e.target.value } : x)) })} />
              <Textarea aria-label={`Answer ${i + 1}`} value={f.a} onChange={e => enSet({ faq: en.faq.map((x, j) => (j === i ? { ...x, a: e.target.value } : x)) })} />
            </div>
          ))}
          <p className="text-xs text-muted-foreground sm:col-span-2">
            Ако промениш английския ръчно, той се запазва такъв, какъвто е. Ако промениш само българския, преводът се прави наново.
          </p>
        </div>
      </details>
      <SaveBar dirty={dirty || enEdited} saving={saving} onSave={save} label="Запази и преведи" />
    </div>
  )
}

export function GuestTab({ p, others }: { p: Prop; others: Prop[] }) {
  const [data, setData] = useState<{ c: GuestContent; en: GuestContent } | null>(null)
  const [media, setMedia] = useState<Media[]>([])
  const [mediaTick, setMediaTick] = useState(0)
  useEffect(() => {
    let cancelled = false
    fetch(`/api/hub/media?ownerType=property&ownerId=${p.id}`)
      .then(r => (r.ok ? r.json() : { items: [] }))
      .then((d: { items: Media[] }) => { if (!cancelled) setMedia(d.items) })
      .catch(() => {})
    return () => { cancelled = true }
  }, [p.id, mediaTick])
  useEffect(() => {
    let cancelled = false
    fetch(`/api/hub/properties/${p.id}/guest-page`)
      .then(async r => {
        if (cancelled) return
        if (r.ok) { const d = await r.json(); setData({ c: d.content, en: d.contentEn }) } else toast.error(await errorOf(r))
      })
      .catch(() => { if (!cancelled) toast.error('Неуспешно зареждане') })
    return () => { cancelled = true }
  }, [p.id])
  if (!data) return <p className="text-sm text-muted-foreground">Зареждане...</p>
  return <GuestForm p={p} others={others} saved={data.c} savedEn={data.en} onSaved={(c, en) => setData({ c, en })} media={media} reloadMedia={() => setMediaTick(t => t + 1)} />
}
