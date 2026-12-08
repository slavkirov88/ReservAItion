'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { PropertiesNav } from '@/components/properties/PropertiesNav'
import { PageHeader } from '@/components/properties/ui/PageHeader'
import { EmptyState } from '@/components/properties/ui/EmptyState'
import { Money } from '@/components/properties/ui/Money'
import { ConfirmDialog } from '@/components/properties/setup/ConfirmDialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { addDays, todayInSofia } from '@/lib/hub/dates'
import { EXPENSE_CATEGORIES, EXPENSE_LABELS, type ExpenseCategory } from '@/lib/hub/finance'
import { splitEqualCents } from '@/lib/hub/expense-split'
import { dmy } from '@/components/properties/setup/shared'
import { cn } from '@/lib/utils'

type Expense = { id: string; propertyId: string; date: string; category: string; amount: number; note: string }
type Prop = { id: string; name: string }
type Mode = 'one' | 'split'

async function errorOf(r: Response): Promise<string> {
  try { return (await r.json()).error ?? `Грешка ${r.status}` } catch { return `Грешка ${r.status}` }
}

const catItems = EXPENSE_CATEGORIES.map(c => ({ value: c, label: EXPENSE_LABELS[c] }))
const catLabel = (c: string) => (EXPENSE_LABELS as Record<string, string>)[c] ?? c
const chip = 'rounded-full border px-3 py-1 text-sm transition-colors'
const chipOn = 'border-primary bg-primary text-primary-foreground'
const FieldError = ({ id, msg }: { id: string; msg?: string }) => (msg ? <p id={id} role="alert" className="text-xs text-red-400">{msg}</p> : null)

export default function ExpensesPage() {
  const year = todayInSofia().slice(0, 4)
  const [props, setProps] = useState<Prop[]>([])
  const [list, setList] = useState<Expense[] | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [filterProp, setFilterProp] = useState('all')
  const [from, setFrom] = useState(`${year}-01-01`)
  const [to, setTo] = useState(`${year}-12-31`) // включително
  const [version, setVersion] = useState(0)
  const seq = useRef(0)

  const [mode, setMode] = useState<Mode>('one')
  const [propertyId, setPropertyId] = useState('')
  const [picked, setPicked] = useState<string[]>([])
  const [date, setDate] = useState(todayInSofia())
  const [category, setCategory] = useState<string>(EXPENSE_CATEGORIES[0])
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [toDelete, setToDelete] = useState<Expense | null>(null)

  useEffect(() => {
    fetch('/api/hub/properties').then(r => r.json()).then(d => setProps(d.properties ?? [])).catch(() => toast.error('Неуспешно зареждане на имотите'))
  }, [])

  useEffect(() => {
    const id = ++seq.current
    setLoadFailed(false)
    const q = new URLSearchParams()
    if (filterProp !== 'all') q.set('property', filterProp)
    if (from) q.set('from', from)
    if (to) q.set('to', addDays(to, 1))
    fetch(`/api/hub/expenses?${q}`)
      .then(async r => {
        if (id !== seq.current) return
        if (r.ok) setList((await r.json()).expenses ?? [])
        else { setList([]); setLoadFailed(true); toast.error(await errorOf(r)) }
      })
      .catch(() => { if (id === seq.current) { setList([]); setLoadFailed(true); toast.error('Неуспешно зареждане на разходите') } })
  }, [filterProp, from, to, version])

  const names = useMemo(() => new Map(props.map(p => [p.id, p.name])), [props])
  const propItems = props.map(p => ({ value: p.id, label: p.name }))
  const filterItems = [{ value: 'all', label: 'Всички имоти' }, ...propItems]

  const amountNum = Number(amount)
  const totalCents = Math.round(amountNum * 100)
  const parts = mode === 'split' && picked.length > 0 && amountNum > 0 && Number.isFinite(totalCents) ? splitEqualCents(totalCents, picked.length) : []
  const remainder = parts.length > 0 ? totalCents % picked.length : 0
  const eur = (c: number) => `${(c / 100).toFixed(2).replace('.', ',')} €`

  const clear = (k: string) => setErrors(e => { if (!(k in e)) return e; const n = { ...e }; delete n[k]; return n })

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    const errs: Record<string, string> = {}
    if (mode === 'one' && !propertyId) errs.property = 'Избери имот'
    if (mode === 'split' && picked.length === 0) errs.property = 'Избери поне един имот'
    if (!date) errs.date = 'Избери дата'
    if (!(amountNum > 0)) errs.amount = 'Въведи сума над 0'
    setErrors(errs)
    if (Object.keys(errs).length > 0) return
    setBusy(true)
    try {
      const r = mode === 'split'
        ? await fetch('/api/hub/expenses/split', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ propertyIds: picked, date, category, totalAmount: amountNum, note }),
        })
        : await fetch('/api/hub/expenses', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ propertyId, date, category, amount: amountNum, note }),
        })
      if (r.ok) {
        toast.success(mode === 'split' ? `Разходът е разпределен между ${picked.length} ${picked.length === 1 ? 'имот' : 'имота'}` : 'Разходът е добавен')
        setNote(''); setAmount(''); setPicked([]); setVersion(v => v + 1)
      } else toast.error(await errorOf(r))
    } catch { toast.error('Грешка при връзката') } finally { setBusy(false) }
  }

  async function remove(x: Expense) {
    try {
      const r = await fetch(`/api/hub/expenses/${x.id}`, { method: 'DELETE' })
      if (r.ok) { toast.success('Разходът е изтрит'); setVersion(v => v + 1) } else toast.error(await errorOf(r))
    } catch { toast.error('Грешка при връзката') }
  }

  const total = (list ?? []).reduce((s, x) => s + x.amount, 0)
  const amountField = (
    <div className="space-y-1">
      <Label htmlFor="ex-amount">{mode === 'split' ? 'Обща сума (€)' : 'Сума (€)'}</Label>
      <Input id="ex-amount" type="number" inputMode="decimal" min={0.01} step="0.01" value={amount} aria-invalid={!!errors.amount} aria-describedby="ex-amount-err"
        onChange={e => { setAmount(e.target.value); clear('amount') }} />
      <FieldError id="ex-amount-err" msg={errors.amount} />
    </div>
  )
  const common = (
    <>
      <div className="space-y-1">
        <Label htmlFor="ex-date">Дата</Label>
        <Input id="ex-date" type="date" value={date} aria-invalid={!!errors.date} onChange={e => { setDate(e.target.value); clear('date') }} />
        <FieldError id="ex-date-err" msg={errors.date} />
      </div>
      <div className="space-y-1">
        <Label htmlFor="ex-cat">Категория</Label>
        <Select value={category} onValueChange={v => setCategory(v ?? EXPENSE_CATEGORIES[0])} items={catItems}>
          <SelectTrigger id="ex-cat" className="w-full"><SelectValue /></SelectTrigger>
          <SelectContent>{catItems.map(c => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      {amountField}
      <div className="space-y-1">
        <Label htmlFor="ex-note">Бележка</Label>
        <Input id="ex-note" maxLength={500} value={note} onChange={e => setNote(e.target.value)} placeholder="по желание" />
      </div>
    </>
  )

  return (
    <div className="space-y-4">
      <PropertiesNav />
      <PageHeader title="Разходи" description="Добавяй разходи по имот или ги раздели поравно между няколко имота." />

      <Card>
        <CardHeader><CardTitle>Нов разход</CardTitle></CardHeader>
        <CardContent>
          <Tabs value={mode} onValueChange={v => { setMode(v as Mode); setErrors({}); setPicked([]); if (v === 'split') setCategory('cleaning') }}>
            <TabsList>
              <TabsTrigger value="one">Един имот</TabsTrigger>
              <TabsTrigger value="split">Раздели поравно</TabsTrigger>
            </TabsList>
            <form onSubmit={submit} className="mt-3 space-y-3" noValidate>
              <TabsContent value="one" className="space-y-1">
                <Label htmlFor="ex-prop">Имот</Label>
                <Select value={propertyId || null} onValueChange={v => { setPropertyId(v ?? ''); clear('property') }} items={propItems}>
                  <SelectTrigger id="ex-prop" aria-invalid={!!errors.property} className="w-full sm:w-72"><SelectValue placeholder="Избери имот" /></SelectTrigger>
                  <SelectContent>{propItems.map(p => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}</SelectContent>
                </Select>
                <FieldError id="ex-prop-err" msg={errors.property} />
              </TabsContent>
              <TabsContent value="split" className="space-y-2">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <Label>Имоти</Label>
                  <button type="button" className="text-xs underline" onClick={() => { setPicked(props.map(p => p.id)); clear('property') }}>Всички</button>
                  <button type="button" className="text-xs underline" onClick={() => setPicked([])}>Нито един</button>
                </div>
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Имоти за разделяне">
                  {props.map(p => {
                    const on = picked.includes(p.id)
                    return (
                      <button key={p.id} type="button" aria-pressed={on} className={cn(chip, on ? chipOn : 'hover:bg-muted')}
                        onClick={() => { setPicked(cur => (cur.includes(p.id) ? cur.filter(x => x !== p.id) : [...cur, p.id])); clear('property') }}>{p.name}</button>
                    )
                  })}
                </div>
                <FieldError id="ex-split-err" msg={errors.property} />
              </TabsContent>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{common}</div>

              {mode === 'split' && parts.length > 0 && (
                <div className="rounded-lg border bg-muted/30 p-3 text-sm" aria-live="polite">
                  <p className="font-medium">{parts.every(p => p === parts[0]) ? `по ${eur(parts[0])} на имот` : `по ${eur(parts[parts.length - 1])} на имот, първите ${remainder} с по 1 цент повече`}</p>
                  {remainder > 0 && <p className="text-xs text-muted-foreground">Остатъкът от {remainder} {remainder === 1 ? 'цент' : 'цента'} се раздава по 1 цент на първите имоти, сборът е точно {eur(totalCents)}.</p>}
                  <ul className="mt-2 space-y-0.5">
                    {picked.map((id, i) => <li key={id} className="flex justify-between gap-2"><span>{names.get(id) ?? ''}</span><Money value={parts[i] / 100} /></li>)}
                  </ul>
                </div>
              )}

              <Button type="submit" disabled={busy} className="w-full sm:w-auto">{busy ? 'Запис...' : mode === 'split' ? 'Разпредели разхода' : 'Добави разход'}</Button>
            </form>
          </Tabs>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Списък</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1">
              <Label htmlFor="f-prop">Имот</Label>
              <Select value={filterProp} onValueChange={v => setFilterProp(v ?? 'all')} items={filterItems}>
                <SelectTrigger id="f-prop" className="w-full sm:w-56"><SelectValue /></SelectTrigger>
                <SelectContent>{filterItems.map(p => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1"><Label htmlFor="f-from">От</Label><Input id="f-from" type="date" value={from} onChange={e => setFrom(e.target.value)} className="w-40" /></div>
            <div className="space-y-1"><Label htmlFor="f-to">До (включително)</Label><Input id="f-to" type="date" value={to} onChange={e => setTo(e.target.value)} className="w-40" /></div>
          </div>

          {list === null && <div className="space-y-2" aria-busy="true">{[0, 1, 2].map(i => <Skeleton key={i} className="h-14 w-full" />)}</div>}
          {list !== null && list.length === 0 && (
            <EmptyState title={loadFailed ? 'Разходите не се заредиха' : 'Няма разходи за избрания период'} hint={loadFailed ? 'Опитай отново след малко.' : 'Промени филтрите или добави разход по-горе.'} />
          )}
          {list !== null && list.length > 0 && (
            <>
              <ul className="divide-y rounded-xl ring-1 ring-foreground/10">
                {list.map(x => (
                  <li key={x.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-sm">
                    <div className="min-w-0 flex-1 basis-48 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline">{catLabel(x.category)}</Badge>
                        <span className="font-medium">{names.get(x.propertyId) ?? ''}</span>
                      </div>
                      <div className="text-xs text-muted-foreground">{dmy(String(x.date).slice(0, 10))}{x.note ? ` · ${x.note}` : ''}</div>
                    </div>
                    <Money value={x.amount} className="font-medium" />
                    <Button variant="ghost" size="sm" className="text-red-400" onClick={() => setToDelete(x)} aria-label={`Изтрий разход ${catLabel(x.category)} ${dmy(String(x.date).slice(0, 10))}`}>Изтрий</Button>
                  </li>
                ))}
              </ul>
              <div className="flex items-center justify-between rounded-lg bg-muted/40 px-3 py-2 text-sm font-semibold">
                <span>Общо за избраното ({list.length})</span><Money value={total} />
              </div>
              {list.length >= 500 && <p className="text-xs text-muted-foreground">Показани са първите 500 разхода, стесни периода.</p>}
            </>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={o => { if (!o) setToDelete(null) }}
        title="Да изтрия ли този разход?"
        description={toDelete ? `${catLabel(toDelete.category)}, ${toDelete.amount.toFixed(2).replace('.', ',')} € от ${dmy(String(toDelete.date).slice(0, 10))}. Действието не може да се върне.` : ''}
        confirmLabel="Изтрий"
        onConfirm={() => { const x = toDelete; if (x) void remove(x) }}
      />
    </div>
  )
}
