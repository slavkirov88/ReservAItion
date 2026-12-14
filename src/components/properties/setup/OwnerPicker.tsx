'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { OWNER_STAGE_CLASS, OWNER_STAGE_LABEL, type OwnerStage } from '@/lib/crm/owner-body'

export type PickedOwner = { id: string; name: string; phone: string; stage?: string }

/** Избор на собственик за имота: търсене сред CRM-а или нов на място. Който е избран, става "Подписал". */
export function OwnerPicker({ picked, onChange }: { picked: PickedOwner | null; onChange: (o: PickedOwner | null) => void }) {
  const [changing, setChanging] = useState(false)
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<PickedOwner[]>([])
  const [adding, setAdding] = useState(false)
  const [form, setForm] = useState({ name: '', phone: '' })
  const open = !picked || changing

  useEffect(() => {
    if (!open) return
    let stale = false
    const t = setTimeout(() => {
      fetch(`/api/hub/owners?q=${encodeURIComponent(q)}`).then(r => (r.ok ? r.json() : { owners: [] })).then(d => {
        if (!stale) setHits((d.owners as PickedOwner[]).slice(0, 8))
      }).catch(() => {})
    }, 200)
    return () => { stale = true; clearTimeout(t) }
  }, [q, open])

  function choose(o: PickedOwner) { onChange(o); setChanging(false); setQ(''); setAdding(false) }

  async function create() {
    const r = await fetch('/api/hub/owners', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: form.name, phone: form.phone, stage: 'signed' }) })
    const d = await r.json().catch(() => ({}))
    if (r.status === 409 && d.id) { toast.message('Този собственик вече го има, избирам го'); choose({ id: d.id, name: form.name, phone: form.phone }); return }
    if (!r.ok) { toast.error(d.error ?? `Грешка ${r.status}`); return }
    choose({ id: d.id, name: form.name, phone: form.phone, stage: 'signed' })
    setForm({ name: '', phone: '' })
  }

  return (
    <div className="space-y-2">
      {picked && !changing && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border p-3">
          <div className="min-w-0 flex-1">
            <Link href={`/properties/owners/${picked.id}`} className="font-medium hover:underline">{picked.name || 'Без име'}</Link>
            <div className="text-sm text-muted-foreground">{picked.phone || 'Без телефон'}</div>
          </div>
          {picked.stage && <span className={`rounded-md border px-2 py-0.5 text-xs ${OWNER_STAGE_CLASS[picked.stage as OwnerStage] ?? ''}`}>{OWNER_STAGE_LABEL[picked.stage as OwnerStage] ?? picked.stage}</span>}
          <Button type="button" size="sm" variant="outline" onClick={() => setChanging(true)}>Смени</Button>
          <Button type="button" size="sm" variant="outline" onClick={() => onChange(null)}>Махни</Button>
        </div>
      )}
      {open && (
        <div className="space-y-2 rounded-lg border p-3">
          <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Търси собственик по име или телефон" aria-label="Търсене на собственик" autoComplete="off" />
          {hits.length > 0 && (
            <ul className="divide-y rounded-md border">
              {hits.map(h => (
                <li key={h.id}>
                  <button type="button" onClick={() => choose(h)} className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-muted">
                    <span className="truncate font-medium">{h.name || 'Без име'}</span>
                    <span className="shrink-0 text-muted-foreground">{h.phone}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {hits.length === 0 && q && <p className="text-sm text-muted-foreground">Няма такъв в CRM-а.</p>}
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => setAdding(a => !a)}>{adding ? 'Затвори' : '+ Нов собственик'}</Button>
            {changing && <Button type="button" size="sm" variant="ghost" onClick={() => setChanging(false)}>Отказ</Button>}
          </div>
          {adding && (
            <div className="flex flex-wrap items-end gap-2">
              <Input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Име" aria-label="Име" className="w-48" />
              <Input value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} placeholder="Телефон" type="tel" aria-label="Телефон" className="w-44" />
              <Button type="button" size="sm" disabled={!form.name.trim()} onClick={create}>Добави и избери</Button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
