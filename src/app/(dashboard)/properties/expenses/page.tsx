'use client'
import { useEffect, useRef, useState } from 'react'
import { PropertiesNav } from '@/components/properties/PropertiesNav'
import { addDays, todayInSofia } from '@/lib/hub/dates'
import { EXPENSE_CATEGORIES, EXPENSE_LABELS, type ExpenseCategory } from '@/lib/hub/finance'

type Expense = { id: string; propertyId: string; date: string; category: string; amount: number; note: string }
type Prop = { id: string; name: string }

async function errorOf(r: Response): Promise<string> {
  try { return (await r.json()).error ?? `Грешка ${r.status}` } catch { return `Грешка ${r.status}` }
}

const eur = (n: number) => `${n.toFixed(2)} €`

export default function ExpensesPage() {
  const year = todayInSofia().slice(0, 4)
  const [props, setProps] = useState<Prop[]>([])
  const [list, setList] = useState<Expense[]>([])
  const [filterProp, setFilterProp] = useState('')
  const [from, setFrom] = useState(`${year}-01-01`)
  const [to, setTo] = useState(`${year}-12-31`) // включително
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [version, setVersion] = useState(0)
  const seq = useRef(0)

  useEffect(() => {
    fetch('/api/hub/properties').then(r => r.json()).then(d => setProps(d.properties ?? [])).catch(() => setLoadError('Неуспешно зареждане на имотите'))
  }, [])

  useEffect(() => {
    const id = ++seq.current
    setLoading(true); setLoadError('')
    const q = new URLSearchParams()
    if (filterProp) q.set('property', filterProp)
    if (from) q.set('from', from)
    if (to) q.set('to', addDays(to, 1))
    fetch(`/api/hub/expenses?${q}`)
      .then(async r => {
        if (id !== seq.current) return
        if (r.ok) setList((await r.json()).expenses ?? []); else setLoadError(await errorOf(r))
      })
      .catch(() => { if (id === seq.current) setLoadError('Неуспешно зареждане на разходите') })
      .finally(() => { if (id === seq.current) setLoading(false) })
  }, [filterProp, from, to, version])

  const names = new Map(props.map(p => [p.id, p.name]))

  async function add(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy) return
    const form = e.currentTarget
    const f = new FormData(form)
    setBusy(true); setMsg('')
    try {
      const r = await fetch('/api/hub/expenses', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          propertyId: f.get('propertyId'), date: f.get('date'), category: f.get('category'),
          amount: Number(f.get('amount')), note: String(f.get('note') || ''),
        }),
      })
      if (r.ok) { setMsg('Разходът е добавен'); form.reset(); setVersion(v => v + 1) } else setMsg(await errorOf(r))
    } catch { setMsg('Грешка при връзката') } finally { setBusy(false) }
  }

  async function remove(id: string) {
    if (!confirm('Да изтрия ли този разход?')) return
    try {
      const r = await fetch(`/api/hub/expenses/${id}`, { method: 'DELETE' })
      if (r.ok) { setMsg('Разходът е изтрит'); setVersion(v => v + 1) } else setMsg(await errorOf(r))
    } catch { setMsg('Грешка при връзката') }
  }

  const total = list.reduce((s, x) => s + x.amount, 0)

  return (
    <div className="space-y-4">
      <PropertiesNav />
      <h1 className="text-2xl font-bold">Разходи</h1>

      <form onSubmit={add} className="grid max-w-xl grid-cols-2 gap-2 rounded border p-3 text-sm">
        <label className="col-span-2">Имот
          <select name="propertyId" required defaultValue="" className="w-full border bg-background p-1">
            <option value="" disabled>избери</option>{props.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <label>Дата<input name="date" type="date" defaultValue={todayInSofia()} required className="w-full border bg-background p-1" /></label>
        <label>Категория
          <select name="category" required className="w-full border bg-background p-1">
            {EXPENSE_CATEGORIES.map(c => <option key={c} value={c}>{EXPENSE_LABELS[c as ExpenseCategory]}</option>)}
          </select>
        </label>
        <label>Сума (€)<input name="amount" type="number" min={0.01} step="0.01" required className="w-full border bg-background p-1" /></label>
        <label>Бележка<input name="note" maxLength={500} className="w-full border bg-background p-1" /></label>
        <button disabled={busy} className="col-span-2 rounded bg-primary p-2 text-primary-foreground disabled:opacity-50">Добави разход</button>
      </form>
      {msg && <p className="text-sm">{msg}</p>}

      <div className="flex flex-wrap items-end gap-2 text-sm">
        <label>Имот
          <select value={filterProp} onChange={e => setFilterProp(e.target.value)} className="block border bg-background p-1">
            <option value="">всички</option>{props.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <label>От<input type="date" value={from} onChange={e => setFrom(e.target.value)} className="block border bg-background p-1" /></label>
        <label>До<input type="date" value={to} onChange={e => setTo(e.target.value)} className="block border bg-background p-1" /></label>
      </div>

      {loadError && <p className="text-sm text-red-600">{loadError}</p>}
      {loading && <p className="text-sm text-muted-foreground">Зареждане...</p>}
      {!loading && !loadError && list.length === 0 && <p className="text-muted-foreground">Няма разходи за избрания период.</p>}
      {list.length > 0 && (
        <table className="w-full max-w-3xl text-left text-sm">
          <thead><tr className="border-b"><th className="p-1">Дата</th><th className="p-1">Имот</th><th className="p-1">Категория</th><th className="p-1 text-right">Сума</th><th className="p-1">Бележка</th><th /></tr></thead>
          <tbody>
            {list.map(x => (
              <tr key={x.id} className="border-b">
                <td className="p-1">{String(x.date).slice(0, 10)}</td>
                <td className="p-1">{names.get(x.propertyId) ?? ''}</td>
                <td className="p-1">{(EXPENSE_LABELS as Record<string, string>)[x.category] ?? x.category}</td>
                <td className="p-1 text-right">{eur(x.amount)}</td>
                <td className="p-1">{x.note}</td>
                <td className="p-1"><button type="button" className="text-red-600 underline" onClick={() => remove(x.id)}>изтрий</button></td>
              </tr>
            ))}
          </tbody>
          <tfoot><tr><td colSpan={3} className="p-1 font-semibold">Общо</td><td className="p-1 text-right font-semibold">{eur(total)}</td><td colSpan={2} /></tr></tfoot>
        </table>
      )}
      {list.length >= 500 && <p className="text-xs text-muted-foreground">Показани са първите 500 разхода, стесни периода.</p>}
    </div>
  )
}
