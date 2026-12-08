'use client'
import { Suspense, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { PropertiesNav } from '@/components/properties/PropertiesNav'

async function errorOf(r: Response): Promise<string> {
  try { return (await r.json()).error ?? `Грешка ${r.status}` } catch { return `Грешка ${r.status}` }
}

function Form() {
  const sp = useSearchParams()
  const [props, setProps] = useState<{ id: string; name: string }[]>([])
  const [msg, setMsg] = useState('')
  const [text, setText] = useState('')
  const [propertyId, setPropertyId] = useState(sp.get('property') ?? '')
  const [busy, setBusy] = useState(false)
  const [total, setTotal] = useState('')
  const [paid, setPaid] = useState('')
  useEffect(() => {
    fetch('/api/hub/properties').then(r => r.json()).then(d => setProps(d.properties ?? [])).catch(() => setMsg('Неуспешно зареждане на имотите'))
  }, [])

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy) return
    const f = new FormData(e.currentTarget)
    const num = (k: string) => Number(f.get(k) || 0)
    setBusy(true)
    try {
    const r = await fetch('/api/hub/reservations', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        propertyId: f.get('propertyId'), checkIn: f.get('checkIn'), checkOut: f.get('checkOut'),
        guestName: f.get('guestName'), guestPhone: f.get('guestPhone'),
        adults: num('adults'), children: num('children'), cot: f.get('cot') === 'on',
        extraTowels: num('towels'), extraSheets: num('sheets'), cleanerNote: String(f.get('note') || ''),
        depositAmount: f.get('deposit') ? num('deposit') : null, mode: f.get('mode'),
        totalAmount: f.get('total') ? num('total') : null, paidAmount: f.get('paid') ? num('paid') : null,
      }),
    })
    if (!r.ok) { setMsg(await errorOf(r)); setText(''); return }
    const d = await r.json()
    setMsg('Записано. Датите са блокирани.'); setText(d.message ?? '')
    } catch { setMsg('Неуспешна заявка'); setText('') } finally { setBusy(false) }
  }

  return (
    <div className="space-y-4">
      <PropertiesNav />
      <h1 className="text-2xl font-bold">Нова резервация</h1>
      <form onSubmit={submit} className="grid max-w-xl grid-cols-2 gap-2 text-sm">
        <label className="col-span-2">Имот
          <select name="propertyId" value={propertyId} onChange={e => setPropertyId(e.target.value)} required className="w-full border bg-background p-1">
            <option value="" disabled>избери</option>{props.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <label>Пристигане<input name="checkIn" type="date" defaultValue={sp.get('date') ?? ''} required className="w-full border bg-background p-1" /></label>
        <label>Напускане<input name="checkOut" type="date" required className="w-full border bg-background p-1" /></label>
        <label>Име<input name="guestName" required className="w-full border bg-background p-1" /></label>
        <label>Телефон<input name="guestPhone" required minLength={5} className="w-full border bg-background p-1" /></label>
        <label>Възрастни<input name="adults" type="number" min={1} max={30} defaultValue={2} required className="w-full border bg-background p-1" /></label>
        <label>Деца<input name="children" type="number" min={0} defaultValue={0} className="w-full border bg-background p-1" /></label>
        <label>Допълнителни кърпи<input name="towels" type="number" min={0} defaultValue={0} className="w-full border bg-background p-1" /></label>
        <label>Допълнителни чаршафи<input name="sheets" type="number" min={0} defaultValue={0} className="w-full border bg-background p-1" /></label>
        <label className="col-span-2"><input name="cot" type="checkbox" /> Кошара</label>
        <label>Капаро (€)<input name="deposit" type="number" min={0} className="w-full border bg-background p-1" /></label>
        <label>Обща сума (€)<input name="total" type="number" min={0} step="0.01" value={total} onChange={e => setTotal(e.target.value)} className="w-full border bg-background p-1" /></label>
        <label>Платено (€)<input name="paid" type="number" min={0} step="0.01" value={paid} onChange={e => setPaid(e.target.value)} className="w-full border bg-background p-1" /></label>
        {total !== '' && (
          <p className="col-span-2 text-muted-foreground">Остава: {Math.max(0, Number(total) - Number(paid || 0)).toFixed(2)} €</p>
        )}
        <label>Режим
          <select name="mode" className="w-full border bg-background p-1"><option value="hold">Задръж за 24 часа</option><option value="confirmed">Потвърдена веднага</option></select>
        </label>
        <label className="col-span-2">Бележка за чистачката<input name="note" className="w-full border bg-background p-1" /></label>
        <button disabled={busy} className="col-span-2 rounded bg-primary p-2 text-primary-foreground disabled:opacity-50">Запази</button>
      </form>
      {msg && <p className="text-sm">{msg}</p>}
      {text && (
        <div className="max-w-xl rounded border p-3 text-sm">
          <p className="mb-1 font-medium">Съобщение за госта (копирай и изпрати):</p>
          <pre className="whitespace-pre-wrap">{text}</pre>
          <button type="button" className="mt-2 underline" onClick={() => navigator.clipboard.writeText(text)}>Копирай</button>
        </div>
      )}
    </div>
  )
}

export default function NewReservationPage() {
  return <Suspense fallback={<p>Зареждане...</p>}><Form /></Suspense>
}
