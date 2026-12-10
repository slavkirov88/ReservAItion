'use client'
import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { CATEGORY_LABELS, PLACE_CATEGORIES, type Place, type PlaceCategory } from '@/lib/hub/places'
import type { MediaItem } from '@/lib/hub/guest-media'
import { MediaManager } from './MediaManager'
import { errorOf } from './shared'

type Media = MediaItem & { position: number }
const L = CATEGORY_LABELS.bg
const selectCls = 'rounded-md border bg-background px-2 py-1.5 text-sm'

function PlaceCard({ pl, first, last, onChanged, onMove }: {
  pl: Place; first: boolean; last: boolean; onChanged: () => void; onMove: (dir: -1 | 1) => void
}) {
  const [d, setD] = useState({ category: pl.category, name: pl.name, description: pl.description, mapUrl: pl.mapUrl })
  const [en, setEn] = useState({ nameEn: pl.nameEn, descriptionEn: pl.descriptionEn })
  const [enEdited, setEnEdited] = useState(false)
  const [saving, setSaving] = useState(false)
  const [media, setMedia] = useState<Media[]>([])
  const [tick, setTick] = useState(0)
  const dirty = d.category !== pl.category || d.name !== pl.name || d.description !== pl.description || d.mapUrl !== pl.mapUrl || enEdited

  useEffect(() => {
    let cancelled = false
    fetch(`/api/hub/media?ownerType=place&ownerId=${pl.id}`)
      .then(r => (r.ok ? r.json() : { items: [] }))
      .then((x: { items: Media[] }) => { if (!cancelled) setMedia(x.items) })
      .catch(() => {})
    return () => { cancelled = true }
  }, [pl.id, tick])

  async function save() {
    setSaving(true)
    try {
      const r = await fetch(`/api/hub/places/${pl.id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...d, ...(enEdited ? en : {}) }),
      })
      if (!r.ok) { toast.error(await errorOf(r)); return }
      const x = await r.json() as { item: Place; warning: string | null }
      setEn({ nameEn: x.item.nameEn, descriptionEn: x.item.descriptionEn }); setEnEdited(false)
      if (x.warning) toast.warning(x.warning); else toast.success('Мястото е запазено и преведено')
      onChanged()
    } catch { toast.error('Грешка при връзката') } finally { setSaving(false) }
  }

  async function remove() {
    if (!window.confirm(`Да изтрия ли „${pl.name}“?`)) return
    const r = await fetch(`/api/hub/places/${pl.id}`, { method: 'DELETE' })
    if (!r.ok) { toast.error(await errorOf(r)); return }
    onChanged()
  }

  return (
    <div className="space-y-3 rounded-lg border p-3">
      <div className="flex flex-wrap items-end gap-2">
        <div className="space-y-1.5">
          <Label htmlFor={`pl-c-${pl.id}`}>Категория</Label>
          <select id={`pl-c-${pl.id}`} className={selectCls} value={d.category} onChange={e => setD({ ...d, category: e.target.value as PlaceCategory })}>
            {PLACE_CATEGORIES.map(c => <option key={c} value={c}>{L[c]}</option>)}
          </select>
        </div>
        <div className="min-w-48 flex-1 space-y-1.5">
          <Label htmlFor={`pl-n-${pl.id}`}>Име</Label>
          <Input id={`pl-n-${pl.id}`} maxLength={150} value={d.name} onChange={e => setD({ ...d, name: e.target.value })} />
        </div>
        <Button type="button" variant="ghost" size="sm" disabled={first} onClick={() => onMove(-1)} aria-label="Нагоре">↑</Button>
        <Button type="button" variant="ghost" size="sm" disabled={last} onClick={() => onMove(1)} aria-label="Надолу">↓</Button>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`pl-d-${pl.id}`}>Защо си струва</Label>
        <Textarea id={`pl-d-${pl.id}`} rows={3} maxLength={1000} placeholder="Напр. Прясна риба, хубав залез. Резервирайте за вечеря през август." value={d.description} onChange={e => setD({ ...d, description: e.target.value })} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`pl-m-${pl.id}`}>Линк към картата</Label>
        <Input id={`pl-m-${pl.id}`} maxLength={500} placeholder="https://maps.app.goo.gl/..." value={d.mapUrl} onChange={e => setD({ ...d, mapUrl: e.target.value })} />
      </div>
      <MediaManager ownerType="place" ownerId={pl.id} section={null} items={media} onChanged={() => setTick(t => t + 1)} title="Снимка" />
      <details className="rounded-md border p-2">
        <summary className="cursor-pointer text-xs text-muted-foreground">Превод на английски</summary>
        <div className="mt-2 space-y-2">
          <Input aria-label="Name (English)" value={en.nameEn} onChange={e => { setEn({ ...en, nameEn: e.target.value }); setEnEdited(true) }} />
          <Textarea aria-label="Description (English)" rows={3} value={en.descriptionEn} onChange={e => { setEn({ ...en, descriptionEn: e.target.value }); setEnEdited(true) }} />
        </div>
      </details>
      <div className="flex gap-2">
        <Button type="button" size="sm" disabled={!dirty || saving || !d.name.trim()} onClick={save}>{saving ? 'Запазвам…' : 'Запази и преведи'}</Button>
        <Button type="button" variant="ghost" size="sm" className="ml-auto text-red-400" onClick={remove}>Изтрий</Button>
      </div>
    </div>
  )
}

/** Места за град (scope.city) или само за един имот (scope.propertyId). */
export function PlacesEditor({ scope }: { scope: { city: string } | { propertyId: string } }) {
  const [items, setItems] = useState<Place[] | null>(null)
  const [tick, setTick] = useState(0)
  const [newCat, setNewCat] = useState<PlaceCategory>('restaurant')
  const [newName, setNewName] = useState('')
  const [busy, setBusy] = useState(false)
  const reload = useCallback(() => setTick(t => t + 1), [])
  const query = 'city' in scope ? `city=${encodeURIComponent(scope.city)}` : `propertyId=${scope.propertyId}`

  useEffect(() => {
    let cancelled = false
    fetch(`/api/hub/places?${query}`)
      .then(r => (r.ok ? r.json() : { items: [] }))
      .then((x: { items: Place[] }) => { if (!cancelled) setItems(x.items) })
      .catch(() => { if (!cancelled) setItems([]) })
    return () => { cancelled = true }
  }, [query, tick])

  async function add() {
    if (!newName.trim()) return
    setBusy(true)
    try {
      const r = await fetch('/api/hub/places', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...scope, category: newCat, name: newName }),
      })
      if (!r.ok) { toast.error(await errorOf(r)); return }
      setNewName('')
      reload()
    } catch { toast.error('Грешка при връзката') } finally { setBusy(false) }
  }

  async function move(list: Place[], index: number, dir: -1 | 1) {
    const ids = list.map(i => i.id)
    const j = index + dir
    if (j < 0 || j >= ids.length) return
    ;[ids[index], ids[j]] = [ids[j], ids[index]]
    const r = await fetch('/api/hub/places/order', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids }) })
    if (!r.ok) toast.error(await errorOf(r))
    reload()
  }

  if (items === null) return <p className="text-sm text-muted-foreground">Зареждане...</p>

  return (
    <div className="space-y-4 sm:col-span-2">
      {PLACE_CATEGORIES.map(c => {
        const list = items.filter(i => i.category === c)
        if (list.length === 0) return null
        return (
          <div key={c} className="space-y-2">
            <p className="text-sm font-semibold">{L[c]}</p>
            {list.map((pl, i) => (
              <PlaceCard key={`${pl.id}-${pl.position}-${pl.category}`} pl={pl} first={i === 0} last={i === list.length - 1} onChanged={reload} onMove={dir => move(list, i, dir)} />
            ))}
          </div>
        )
      })}
      <div className="flex flex-wrap items-end gap-2 rounded-lg bg-muted/40 p-2">
        <div className="space-y-1.5">
          <Label htmlFor="pl-new-c">Категория</Label>
          <select id="pl-new-c" className={selectCls} value={newCat} onChange={e => setNewCat(e.target.value as PlaceCategory)}>
            {PLACE_CATEGORIES.map(c => <option key={c} value={c}>{L[c]}</option>)}
          </select>
        </div>
        <div className="min-w-48 flex-1 space-y-1.5">
          <Label htmlFor="pl-new-n">Ново място</Label>
          <Input id="pl-new-n" maxLength={150} placeholder="Напр. Ресторант „Морска звезда“" value={newName} onChange={e => setNewName(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add() } }} />
        </div>
        <Button type="button" disabled={busy || !newName.trim()} onClick={add}>Добави</Button>
      </div>
    </div>
  )
}
