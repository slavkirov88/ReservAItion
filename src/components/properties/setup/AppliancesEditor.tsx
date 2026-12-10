'use client'
import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { APPLIANCE_PRESETS, type Appliance } from '@/lib/hub/appliances'
import type { MediaItem } from '@/lib/hub/guest-media'
import { MediaManager } from './MediaManager'
import { errorOf, type Prop } from './shared'

type Media = MediaItem & { position: number }

function ApplianceCard({ a, first, last, onChanged, onMove }: {
  a: Appliance; first: boolean; last: boolean; onChanged: () => void; onMove: (dir: -1 | 1) => void
}) {
  const [name, setName] = useState(a.name)
  const [instructions, setInstructions] = useState(a.instructions)
  const [nameEn, setNameEn] = useState(a.nameEn)
  const [instructionsEn, setInstructionsEn] = useState(a.instructionsEn)
  const [enEdited, setEnEdited] = useState(false)
  const [saving, setSaving] = useState(false)
  const [media, setMedia] = useState<Media[]>([])
  const [tick, setTick] = useState(0)
  const dirty = name !== a.name || instructions !== a.instructions || enEdited

  useEffect(() => {
    let cancelled = false
    fetch(`/api/hub/media?ownerType=appliance&ownerId=${a.id}`)
      .then(r => (r.ok ? r.json() : { items: [] }))
      .then((d: { items: Media[] }) => { if (!cancelled) setMedia(d.items) })
      .catch(() => {})
    return () => { cancelled = true }
  }, [a.id, tick])

  async function save() {
    setSaving(true)
    try {
      const r = await fetch(`/api/hub/appliances/${a.id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, instructions, ...(enEdited ? { nameEn, instructionsEn } : {}) }),
      })
      if (!r.ok) { toast.error(await errorOf(r)); return }
      const d = await r.json() as { item: Appliance; warning: string | null }
      setNameEn(d.item.nameEn); setInstructionsEn(d.item.instructionsEn); setEnEdited(false)
      if (d.warning) toast.warning(d.warning); else toast.success('Уредът е запазен и преведен')
      onChanged()
    } catch { toast.error('Грешка при връзката') } finally { setSaving(false) }
  }

  async function remove() {
    if (!window.confirm(`Да изтрия ли „${a.name}“ заедно със снимките?`)) return
    const r = await fetch(`/api/hub/appliances/${a.id}`, { method: 'DELETE' })
    if (!r.ok) { toast.error(await errorOf(r)); return }
    onChanged()
  }

  return (
    <div className="space-y-3 rounded-lg border p-3 sm:col-span-2">
      <div className="flex items-end gap-2">
        <div className="flex-1 space-y-1.5">
          <Label htmlFor={`ap-n-${a.id}`}>Уред</Label>
          <Input id={`ap-n-${a.id}`} maxLength={100} value={name} onChange={e => setName(e.target.value)} />
        </div>
        <Button type="button" variant="ghost" size="sm" disabled={first} onClick={() => onMove(-1)} aria-label="Нагоре">↑</Button>
        <Button type="button" variant="ghost" size="sm" disabled={last} onClick={() => onMove(1)} aria-label="Надолу">↓</Button>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`ap-i-${a.id}`}>Как се ползва</Label>
        <Textarea id={`ap-i-${a.id}`} rows={4} maxLength={3000} placeholder="Напр. Дистанционното е на нощното шкафче. Режим „Сняг“ за охлаждане, 24°." value={instructions} onChange={e => setInstructions(e.target.value)} />
      </div>
      <MediaManager ownerType="appliance" ownerId={a.id} section={null} items={media} onChanged={() => setTick(t => t + 1)} />
      <details className="rounded-md border p-2">
        <summary className="cursor-pointer text-xs text-muted-foreground">Превод на английски</summary>
        <div className="mt-2 space-y-2">
          <Input aria-label="Name (English)" value={nameEn} onChange={e => { setNameEn(e.target.value); setEnEdited(true) }} />
          <Textarea aria-label="Instructions (English)" rows={3} value={instructionsEn} onChange={e => { setInstructionsEn(e.target.value); setEnEdited(true) }} />
        </div>
      </details>
      <div className="flex gap-2">
        <Button type="button" size="sm" disabled={!dirty || saving || !name.trim()} onClick={save}>{saving ? 'Запазвам…' : 'Запази и преведи'}</Button>
        <Button type="button" variant="ghost" size="sm" className="ml-auto text-red-400" onClick={remove}>Изтрий уреда</Button>
      </div>
    </div>
  )
}

/** Уредите в имота: инструкции, снимки и клипове; копиране от друг имот. */
export function AppliancesEditor({ p, others }: { p: Prop; others: Prop[] }) {
  const [items, setItems] = useState<Appliance[] | null>(null)
  const [tick, setTick] = useState(0)
  const [busy, setBusy] = useState(false)
  const [from, setFrom] = useState('')
  const reload = useCallback(() => setTick(t => t + 1), [])

  useEffect(() => {
    let cancelled = false
    fetch(`/api/hub/properties/${p.id}/appliances`)
      .then(r => (r.ok ? r.json() : { items: [] }))
      .then((d: { items: Appliance[] }) => { if (!cancelled) setItems(d.items) })
      .catch(() => { if (!cancelled) setItems([]) })
    return () => { cancelled = true }
  }, [p.id, tick])

  async function add(name: string) {
    setBusy(true)
    try {
      const r = await fetch(`/api/hub/properties/${p.id}/appliances`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }) })
      if (!r.ok) { toast.error(await errorOf(r)); return }
      reload()
    } catch { toast.error('Грешка при връзката') } finally { setBusy(false) }
  }

  async function copy() {
    if (!from) return
    setBusy(true)
    try {
      const r = await fetch(`/api/hub/properties/${p.id}/appliances/copy`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fromPropertyId: from }) })
      if (!r.ok) { toast.error(await errorOf(r)); return }
      const d = await r.json() as { copied: number; mediaFailed: number }
      if (d.mediaFailed) toast.warning(`Копирани уреди: ${d.copied}. ${d.mediaFailed} файла не се копираха.`)
      else toast.success(`Копирани уреди: ${d.copied}`)
      reload()
    } catch { toast.error('Грешка при връзката') } finally { setBusy(false) }
  }

  async function move(index: number, dir: -1 | 1) {
    if (!items) return
    const ids = items.map(i => i.id)
    const j = index + dir
    if (j < 0 || j >= ids.length) return
    ;[ids[index], ids[j]] = [ids[j], ids[index]]
    const r = await fetch('/api/hub/appliances/order', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids }) })
    if (!r.ok) toast.error(await errorOf(r))
    reload()
  }

  if (items === null) return <p className="text-sm text-muted-foreground sm:col-span-2">Зареждане...</p>
  const used = new Set(items.map(i => i.name))

  return (
    <div className="space-y-3 sm:col-span-2">
      {items.map((a, i) => (
        <ApplianceCard key={`${a.id}-${a.position}`} a={a} first={i === 0} last={i === items.length - 1} onChanged={reload} onMove={dir => move(i, dir)} />
      ))}
      <div className="flex flex-wrap gap-2">
        {APPLIANCE_PRESETS.filter(n => !used.has(n)).map(n => (
          <Button key={n} type="button" variant="outline" size="sm" disabled={busy} onClick={() => add(n)}>+ {n}</Button>
        ))}
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => add('Друг уред')}>+ Друг</Button>
      </div>
      {others.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg bg-muted/40 p-2 text-sm">
          <Label htmlFor="ap-copy">Копирай уредите от</Label>
          <select id="ap-copy" className="rounded-md border bg-background px-2 py-1" value={from} onChange={e => setFrom(e.target.value)}>
            <option value="">избери имот</option>
            {others.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
          <Button type="button" size="sm" variant="outline" disabled={busy || !from} onClick={copy}>Копирай</Button>
        </div>
      )}
    </div>
  )
}
