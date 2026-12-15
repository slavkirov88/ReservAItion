'use client'
import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { promoText } from '@/lib/hub/promo-body'
import { errorOf, type Season } from './shared'

type Promo = { id: string; kind: 'free_nights' | 'percent'; minNights: number; payNights: number | null; percent: number | null; seasonIds: string[]; active: boolean }

export function PromosCard({ seasons }: { seasons: Season[] }) {
  const [promos, setPromos] = useState<Promo[]>([])
  const [kind, setKind] = useState<'free_nights' | 'percent'>('free_nights')
  const [min, setMin] = useState('4')
  const [pay, setPay] = useState('3')
  const [pct, setPct] = useState('10')
  const [picked, setPicked] = useState<string[]>([])
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const r = await fetch('/api/hub/promos')
    if (r.ok) setPromos(((await r.json()) as { promos: Promo[] }).promos ?? [])
  }, [])
  useEffect(() => { load().catch(() => {}) }, [load])

  async function call(url: string, method: string, body?: unknown, ok?: string) {
    setBusy(true)
    try {
      const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
      if (!r.ok) { toast.error(await errorOf(r)); return false }
      if (ok) toast.success(ok)
      await load()
      return true
    } catch { toast.error('Грешка при връзката'); return false } finally { setBusy(false) }
  }

  async function add(e: React.FormEvent) {
    e.preventDefault()
    const body = kind === 'free_nights'
      ? { kind, minNights: Number(min), payNights: Number(pay), seasonIds: picked }
      : { kind, minNights: Number(min) || 1, percent: Number(pct.replace(',', '.')), seasonIds: picked }
    if (await call('/api/hub/promos', 'POST', body, 'Промоцията е добавена')) setPicked([])
  }

  const name = (id: string) => seasons.find(s => s.id === id)?.name
  const toggle = (id: string) => setPicked(p => (p.includes(id) ? p.filter(x => x !== id) : [...p, id]))

  return (
    <Card>
      <CardHeader>
        <CardTitle>Промоции за дълъг престой</CardTitle>
        <CardDescription>
          Важат за избраните сезони във всички имоти. При цена на резервация се прилага най-изгодната промоция, а ако въведеш ръчно намаление, то я заменя (не се комбинират). Нощите над правилото се плащат по пълна цена.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {promos.length === 0 ? <p className="text-sm text-muted-foreground">Още няма промоции.</p> : (
          <ul className="divide-y rounded-lg border">
            {promos.map(p => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                <div className={p.active ? '' : 'opacity-50'}>
                  <div className="font-medium">{promoText(p)}</div>
                  <div className="text-xs text-muted-foreground">{p.seasonIds.map(name).filter(Boolean).join(', ') || 'без сезони'}</div>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => call(`/api/hub/promos/${p.id}`, 'PATCH', { active: !p.active })}>{p.active ? 'Изключи' : 'Включи'}</Button>
                  <Button size="sm" variant="destructive" disabled={busy} onClick={() => window.confirm('Да изтрия ли промоцията?') && call(`/api/hub/promos/${p.id}`, 'DELETE', undefined, 'Изтрита')}>Изтрий</Button>
                </div>
              </li>
            ))}
          </ul>
        )}
        {seasons.length === 0 ? <p className="text-sm text-muted-foreground">Първо добави сезони.</p> : (
          <form onSubmit={add} className="space-y-3 rounded-lg border border-dashed p-3">
            <div className="grid gap-3 sm:grid-cols-4 sm:items-end">
              <div className="space-y-1.5">
                <Label htmlFor="promo-kind">Вид</Label>
                <select id="promo-kind" value={kind} onChange={e => setKind(e.target.value as 'free_nights' | 'percent')} className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm">
                  <option value="free_nights">X за Y нощувки</option>
                  <option value="percent">Процент</option>
                </select>
              </div>
              <div className="space-y-1.5"><Label htmlFor="promo-min">{kind === 'free_nights' ? 'От нощувки' : 'От нощувки (1 = винаги)'}</Label><Input id="promo-min" type="number" min={1} value={min} onChange={e => setMin(e.target.value)} required /></div>
              {kind === 'free_nights'
                ? <div className="space-y-1.5"><Label htmlFor="promo-pay">Плащат се</Label><Input id="promo-pay" type="number" min={1} value={pay} onChange={e => setPay(e.target.value)} required /></div>
                : <div className="space-y-1.5"><Label htmlFor="promo-pct">Намаление (%)</Label><Input id="promo-pct" type="number" min={1} max={100} step="0.5" value={pct} onChange={e => setPct(e.target.value)} required /></div>}
              <Button type="submit" disabled={busy || picked.length === 0}>Добави</Button>
            </div>
            <div className="flex flex-wrap gap-3 text-sm" role="group" aria-label="Сезони">
              {seasons.map(s => (
                <label key={s.id} className="flex items-center gap-1.5"><input type="checkbox" checked={picked.includes(s.id)} onChange={() => toggle(s.id)} />{s.name}</label>
              ))}
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  )
}
