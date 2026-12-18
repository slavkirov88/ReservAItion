'use client'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { COPY_PARTS, sameGroup, type CopyPart } from '@/lib/hub/copy-content'
import { ConfirmDialog } from './ConfirmDialog'
import { errorOf, type Prop } from './shared'

const PARTS: { key: CopyPart; label: string; hint: string }[] = [
  { key: 'texts', label: 'Текстове за госта', hint: 'Адрес, линк към картата, паркинг, правила, „при напускане“, телефон, въпроси и превода. Входът и Wi-Fi не се копират.' },
  { key: 'media', label: 'Снимки за пристигане и паркинг', hint: 'Заменя снимките в тези два раздела.' },
  { key: 'appliances', label: 'Уреди', hint: 'С инструкции, превод и снимки. Добавя само тези, чието име още го няма.' },
  { key: 'places', label: 'Наоколо (само за този имот)', hint: 'Местата за целия град са вече общи и не се копират.' },
  { key: 'prices', label: 'Цени и сезони', hint: 'Нощна, уикенд, почистване, такса за куче и цените по сезони. Заменя ги.' },
]
const DEFAULTS: Record<CopyPart, boolean> = { texts: true, media: true, appliances: false, places: false, prices: false }

/** Копира съдържанието на този апартамент към няколко други наведнъж (например всички в групата). */
export function CopyToPanel({ p, others }: { p: Prop; others: Prop[] }) {
  const [open, setOpen] = useState(false)
  const [parts, setParts] = useState<Record<CopyPart, boolean>>(DEFAULTS)
  const [picked, setPicked] = useState<Set<string>>(() => new Set())
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [report, setReport] = useState<{ id: string; name: string; errors: string[] }[] | null>(null)

  const group = useMemo(() => sameGroup(others, p), [others, p])
  const city = useMemo(() => {
    const c = (p.city ?? '').trim().toLocaleLowerCase('bg')
    return c ? others.filter(o => (o.city ?? '').trim().toLocaleLowerCase('bg') === c) : []
  }, [others, p.city])
  const chosenParts = COPY_PARTS.filter(k => parts[k])
  const setIds = (ids: string[]) => setPicked(new Set(ids))
  const toggle = (id: string) => setPicked(s => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })

  async function run() {
    setBusy(true); setReport(null)
    try {
      const r = await fetch(`/api/hub/properties/${p.id}/copy-to`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ targetIds: [...picked], parts }) })
      if (!r.ok) { toast.error(await errorOf(r)); return }
      const d = await r.json() as { results: { id: string; name: string; errors: string[] }[] }
      setReport(d.results)
      const bad = d.results.filter(x => x.errors.length > 0).length
      if (bad) toast.warning(`Копирано е към ${d.results.length - bad} от ${d.results.length}. Виж долу какво не стана.`)
      else toast.success(`Копирано към ${d.results.length} апартамента`)
    } catch { toast.error('Грешка при връзката') } finally { setBusy(false) }
  }

  if (!open) {
    return <div><Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>Копирай към други апартаменти</Button></div>
  }
  const names = others.filter(o => picked.has(o.id)).map(o => o.name)
  return (
    <fieldset className="space-y-4 rounded-xl border p-4">
      <legend className="px-1 text-sm font-semibold">Копирай от „{p.name}“ към други апартаменти</legend>
      <div className="space-y-2">
        <p className="text-sm font-medium">Какво</p>
        {PARTS.map(x => (
          <div key={x.key} className="flex items-start gap-2">
            <input id={`cp-${x.key}`} type="checkbox" className="mt-1 h-4 w-4" checked={parts[x.key]} onChange={e => setParts(s => ({ ...s, [x.key]: e.target.checked }))} />
            <div><Label htmlFor={`cp-${x.key}`}>{x.label}</Label><p className="text-xs text-muted-foreground">{x.hint}</p></div>
          </div>
        ))}
      </div>
      <div className="space-y-2">
        <p className="text-sm font-medium">Къде</p>
        <div className="flex flex-wrap gap-2">
          {group.length > 0 && <Button type="button" size="sm" variant="outline" onClick={() => setIds(group.map(o => o.id))}>Всички в групата „{p.group_label}“ ({group.length})</Button>}
          {city.length > 0 && <Button type="button" size="sm" variant="outline" onClick={() => setIds(city.map(o => o.id))}>Всички в {p.city} ({city.length})</Button>}
          <Button type="button" size="sm" variant="outline" onClick={() => setIds(others.map(o => o.id))}>Всички ({others.length})</Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setIds([])}>Изчисти</Button>
        </div>
        {!p.group_label && <p className="text-xs text-muted-foreground">За бърз избор на цяла група задай „Група“ в таба „Данни“ на имотите.</p>}
        <ul className="grid max-h-64 gap-1 overflow-auto sm:grid-cols-2">
          {others.map(o => (
            <li key={o.id} className="flex items-center gap-2">
              <input id={`ct-${o.id}`} type="checkbox" className="h-4 w-4" checked={picked.has(o.id)} onChange={() => toggle(o.id)} />
              <Label htmlFor={`ct-${o.id}`} className="font-normal">{o.name}<span className="ml-1 text-xs text-muted-foreground">{[o.group_label, o.city].filter(Boolean).join(' · ')}</span></Label>
            </li>
          ))}
        </ul>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={busy || picked.size === 0 || chosenParts.length === 0} onClick={() => setConfirm(true)}>{busy ? 'Копирам...' : `Копирай към ${picked.size} апартамента`}</Button>
        <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Затвори</Button>
      </div>
      {report && (
        <ul className="space-y-1 text-sm">
          {report.map(r => (
            <li key={r.id} className={r.errors.length ? 'text-amber-300' : 'text-emerald-300'}>
              {r.name}: {r.errors.length ? r.errors.join('; ') : 'готово'}
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog
        open={confirm} onOpenChange={setConfirm} confirmLabel="Копирай"
        title={`Копиране към ${picked.size} апартамента`}
        description={`От „${p.name}“ към: ${names.slice(0, 6).join(', ')}${names.length > 6 ? ` и още ${names.length - 6}` : ''}. Ще се копира: ${PARTS.filter(x => parts[x.key]).map(x => x.label.toLowerCase()).join(', ')}. Това заменя съществуващото в избраните апартаменти. Входът и Wi-Fi не се пипат.`}
        onConfirm={run}
      />
    </fieldset>
  )
}
