'use client'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { EmptyState } from '@/components/properties/ui/EmptyState'
import { ConfirmDialog } from './ConfirmDialog'
import { shiftYear } from '@/lib/hub/price-copy'
import { dmy, errorOf, type Season } from './shared'

type Draft = { id: string; name: string; start: string; end: string; periods: { id: string; start: string; end: string }[] }

export function SeasonsCard({ seasons, onChanged }: { seasons: Season[]; onChanged: () => void }) {
  const [toDelete, setToDelete] = useState<Season | null>(null)
  const [addingFor, setAddingFor] = useState<string | null>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [saving, setSaving] = useState(false)
  const years = [...new Set(seasons.map(x => Number(x.startDate.slice(0, 4))))].sort((a, b) => a - b)
  const [fromYear, setFromYear] = useState('')
  const [percent, setPercent] = useState('0')
  const [copying, setCopying] = useState(false)
  const chosenYear = fromYear || String(years[years.length - 1] ?? '')

  async function copyYear() {
    const pct = Number(percent.trim().replace(',', '.'))
    if (!Number.isFinite(pct)) { toast.error('Процентът трябва да е число'); return }
    setCopying(true)
    try {
      const r = await fetch('/api/hub/seasons/copy-year', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fromYear: Number(chosenYear), percent: pct }),
      })
      if (!r.ok) { toast.error(await errorOf(r)) } else {
        const d = await r.json() as { created: number; ratesCopied: number; toYear: number; skipped: { name: string; reason: string }[] }
        const skipped = d.skipped.length > 0 ? ` Пропуснати: ${d.skipped.map(x => `${x.name} (${x.reason})`).join(', ')}.` : ''
        toast.success(`Копирани ${d.created} сезона за ${d.toYear} и ${d.ratesCopied} цени по имоти.${skipped}`)
      }
    } catch {
      toast.error('Грешка при връзката')
    }
    setCopying(false)
    onChanged()
  }

  async function addSeason(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const f = new FormData(form)
    try {
      const r = await fetch('/api/hub/seasons', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: String(f.get('name') ?? ''), startDate: String(f.get('startDate') ?? ''), endDate: String(f.get('endDate') ?? '') }),
      })
      if (!r.ok) { toast.error(await errorOf(r)); return }
      form.reset()
      toast.success('Сезонът е добавен')
    } catch {
      toast.error('Грешка при връзката')
    }
    onChanged()
  }

  async function addPeriod(e: React.FormEvent<HTMLFormElement>, seasonId: string) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    try {
      const r = await fetch(`/api/hub/seasons/${encodeURIComponent(seasonId)}/periods`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ startDate: String(f.get('startDate') ?? ''), endDate: String(f.get('endDate') ?? '') }),
      })
      if (!r.ok) { toast.error(await errorOf(r)); return }
      toast.success('Периодът е добавен')
      setAddingFor(null)
    } catch {
      toast.error('Грешка при връзката')
    }
    onChanged()
  }

  function startEdit(s: Season) {
    setAddingFor(null)
    setDraft({ id: s.id, name: s.name, start: s.startDate, end: s.endDate, periods: (s.extra ?? []).map(x => ({ id: x.id, start: x.startDate, end: x.endDate })) })
  }
  const shiftDraft = (years: number) => setDraft(d => d && ({
    ...d, start: shiftYear(d.start, years), end: shiftYear(d.end, years),
    periods: d.periods.map(p => ({ ...p, start: shiftYear(p.start, years), end: shiftYear(p.end, years) })),
  }))

  async function saveEdit(e: React.FormEvent) {
    e.preventDefault()
    if (!draft) return
    setSaving(true)
    try {
      const r = await fetch(`/api/hub/seasons/${encodeURIComponent(draft.id)}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: draft.name, startDate: draft.start, endDate: draft.end, periods: draft.periods.map(p => ({ id: p.id, startDate: p.start, endDate: p.end })) }),
      })
      if (!r.ok) { toast.error(await errorOf(r)) } else { toast.success('Сезонът е променен'); setDraft(null); onChanged() }
    } catch {
      toast.error('Грешка при връзката')
    }
    setSaving(false)
  }

  async function removePeriod(seasonId: string, periodId: string) {
    try {
      const r = await fetch(`/api/hub/seasons/${encodeURIComponent(seasonId)}/periods/${encodeURIComponent(periodId)}`, { method: 'DELETE' })
      if (r.ok) toast.success('Периодът е махнат'); else toast.error(await errorOf(r))
    } catch {
      toast.error('Грешка при връзката')
    }
    onChanged()
  }

  async function removeSeason(s: Season) {
    try {
      const r = await fetch(`/api/hub/seasons/${encodeURIComponent(s.id)}`, { method: 'DELETE' })
      if (r.ok) toast.success('Сезонът е изтрит'); else toast.error(await errorOf(r))
    } catch {
      toast.error('Грешка при връзката')
    }
    onChanged()
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Сезони</CardTitle>
        <CardDescription>Едни дати за всички имоти; цената по сезон се задава във всеки имот. Един сезон може да има няколко периода (напр. юни и септември). Периодите не могат да се застъпват.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {seasons.length === 0 ? (
          <EmptyState title="Още няма сезони" hint="Добави сезон отдолу, после му задай цена във всеки имот." />
        ) : (
          <ul className="divide-y rounded-lg border">
            {seasons.map(s => (
              <li key={s.id} className="space-y-2 px-3 py-2 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">{s.name}</span>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={() => (draft?.id === s.id ? setDraft(null) : startEdit(s))}>Промени</Button>
                    <Button variant="outline" size="sm" onClick={() => { setDraft(null); setAddingFor(addingFor === s.id ? null : s.id) }}>+ Период</Button>
                    <Button variant="destructive" size="sm" onClick={() => setToDelete(s)}>Изтрий</Button>
                  </div>
                </div>
                {draft?.id === s.id && (
                  <form className="space-y-3 rounded-lg border border-dashed p-3" onSubmit={saveEdit}>
                    <div className="space-y-1.5"><Label htmlFor={`en-${s.id}`}>Име</Label><Input id={`en-${s.id}`} value={draft.name} maxLength={60} required onChange={e => setDraft({ ...draft, name: e.target.value })} /></div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <div className="space-y-1.5"><Label htmlFor={`es-${s.id}`}>От</Label><Input id={`es-${s.id}`} type="date" required value={draft.start} onChange={e => setDraft({ ...draft, start: e.target.value })} /></div>
                      <div className="space-y-1.5"><Label htmlFor={`ee-${s.id}`}>До</Label><Input id={`ee-${s.id}`} type="date" required value={draft.end} onChange={e => setDraft({ ...draft, end: e.target.value })} /></div>
                    </div>
                    {draft.periods.map((p, i) => (
                      <div key={p.id} className="grid gap-2 sm:grid-cols-2">
                        <div className="space-y-1.5"><Label htmlFor={`ps-${p.id}`}>Период {i + 2}: от</Label><Input id={`ps-${p.id}`} type="date" required value={p.start} onChange={e => setDraft({ ...draft, periods: draft.periods.map(x => (x.id === p.id ? { ...x, start: e.target.value } : x)) })} /></div>
                        <div className="space-y-1.5"><Label htmlFor={`pe-${p.id}`}>до</Label><Input id={`pe-${p.id}`} type="date" required value={p.end} onChange={e => setDraft({ ...draft, periods: draft.periods.map(x => (x.id === p.id ? { ...x, end: e.target.value } : x)) })} /></div>
                      </div>
                    ))}
                    <div className="flex flex-wrap gap-2">
                      <Button type="button" size="sm" variant="outline" onClick={() => shiftDraft(1)}>Всички дати +1 година</Button>
                      <Button type="button" size="sm" variant="outline" onClick={() => shiftDraft(-1)}>Всички дати −1 година</Button>
                      <Button type="submit" size="sm" disabled={saving}>{saving ? 'Записвам...' : 'Запази'}</Button>
                      <Button type="button" size="sm" variant="ghost" onClick={() => setDraft(null)}>Отказ</Button>
                    </div>
                    <p className="text-xs text-muted-foreground">Цените по имоти и промоциите остават. Променят се само името и датите.</p>
                  </form>
                )}
                <ul className="space-y-1 text-muted-foreground">
                  <li>{dmy(s.startDate)} - {dmy(s.endDate)}</li>
                  {(s.extra ?? []).map(x => (
                    <li key={x.id} className="flex items-center gap-2">
                      <span>{dmy(x.startDate)} - {dmy(x.endDate)}</span>
                      <button type="button" className="text-xs text-red-400 hover:underline" onClick={() => removePeriod(s.id, x.id)}>Махни</button>
                    </li>
                  ))}
                </ul>
                {addingFor === s.id && (
                  <form className="grid gap-2 sm:grid-cols-[10rem_10rem_auto] sm:items-end" onSubmit={e => addPeriod(e, s.id)}>
                    <div className="space-y-1.5"><Label htmlFor={`pf-${s.id}`}>От</Label><Input id={`pf-${s.id}`} name="startDate" type="date" required /></div>
                    <div className="space-y-1.5"><Label htmlFor={`pt-${s.id}`}>До</Label><Input id={`pt-${s.id}`} name="endDate" type="date" required /></div>
                    <Button type="submit" size="sm">Добави период</Button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
        {years.length > 0 && (
          <div className="grid gap-3 rounded-lg border border-dashed p-3 sm:grid-cols-[8rem_9rem_auto] sm:items-end">
            <div className="space-y-1.5">
              <Label htmlFor="copy-year">Копирай сезоните от</Label>
              <select id="copy-year" value={chosenYear} onChange={e => setFromYear(e.target.value)}
                className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm">
                {years.map(y => <option key={y} value={y}>{y} г.</option>)}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="copy-pct">Промяна на цените (%)</Label>
              <Input id="copy-pct" type="number" step="0.5" min={-50} max={100} value={percent} onChange={e => setPercent(e.target.value)} />
            </div>
            <Button type="button" variant="outline" disabled={copying} onClick={copyYear}>
              {copying ? 'Копирам...' : `Копирай за ${Number(chosenYear) + 1} г.`}
            </Button>
            <p className="text-xs text-muted-foreground sm:col-span-3">
              Прави същите сезони (с всички периоди) с година напред и пренася цените по имоти. Напр. 5 прави цените с 5 % по-високи. Сезони, които се застъпват с вече налични, се пропускат.
            </p>
          </div>
        )}
        <form className="grid gap-3 sm:grid-cols-[1fr_10rem_10rem_auto] sm:items-end" onSubmit={addSeason}>
          <div className="space-y-1.5"><Label htmlFor="season-name">Име</Label><Input id="season-name" name="name" required maxLength={60} /></div>
          <div className="space-y-1.5"><Label htmlFor="season-from">От</Label><Input id="season-from" name="startDate" type="date" required /></div>
          <div className="space-y-1.5"><Label htmlFor="season-to">До</Label><Input id="season-to" name="endDate" type="date" required /></div>
          <Button type="submit">Добави сезон</Button>
        </form>
      </CardContent>
      <ConfirmDialog
        open={toDelete != null}
        onOpenChange={o => { if (!o) setToDelete(null) }}
        title={`Изтриване на сезон „${toDelete?.name ?? ''}“`}
        description="Цените по сезони за него се изтриват от всички имоти. Действието не може да се върне."
        confirmLabel="Изтрий сезона"
        onConfirm={() => { if (toDelete) removeSeason(toDelete) }}
      />
    </Card>
  )
}
