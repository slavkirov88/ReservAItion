'use client'
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { PropertiesNav } from '@/components/properties/PropertiesNav'
import { PageHeader } from '@/components/properties/ui/PageHeader'
import { EmptyState } from '@/components/properties/ui/EmptyState'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { OWNER_STAGES, OWNER_STAGE_CLASS, OWNER_STAGE_LABEL, type OwnerStage } from '@/lib/crm/owner-body'
import { dmy } from '@/components/properties/setup/shared'

type Row = { id: string; name: string; phone: string; email: string; stage: OwnerStage; location: string; property_type: string; properties_count: number | null; stage_changed_at: string }

export default function OwnersPage() {
  const [q, setQ] = useState('')
  const [stage, setStage] = useState('')
  const [rows, setRows] = useState<Row[] | null>(null)
  const [counts, setCounts] = useState<Record<string, number>>({})
  const [error, setError] = useState('')
  const [adding, setAdding] = useState(false)
  const [form, setForm] = useState({ name: '', phone: '', email: '' })
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let stale = false
    const t = setTimeout(() => {
      fetch(`/api/hub/owners?q=${encodeURIComponent(q)}&stage=${stage}`)
        .then(async r => {
          const d = await r.json().catch(() => ({}))
          if (stale) return
          if (!r.ok) { setError(d.error ?? `Грешка ${r.status}`); return }
          setError(''); setRows(d.owners as Row[]); setCounts(d.counts ?? {})
        })
        .catch(() => { if (!stale) setError('Неуспешно зареждане') })
    }, 250)
    return () => { stale = true; clearTimeout(t) }
  }, [q, stage, tick])

  const changeStage = useCallback(async (id: string, next: OwnerStage) => {
    const r = await fetch(`/api/hub/owners/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ stage: next }) })
    if (!r.ok) { const d = await r.json().catch(() => ({})); toast.error(d.error ?? `Грешка ${r.status}`); return }
    setTick(n => n + 1)
  }, [])

  async function create() {
    const r = await fetch('/api/hub/owners', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) })
    const d = await r.json().catch(() => ({}))
    if (!r.ok) { toast.error(d.error ?? `Грешка ${r.status}`); return }
    toast.success('Собственикът е добавен')
    setForm({ name: '', phone: '', email: '' }); setAdding(false); setTick(n => n + 1)
  }

  return (
    <div className="space-y-4">
      <PropertiesNav />
      <PageHeader title="Собственици" description="Хората, на които предлагаме да управляваме имотите им. Цветът показва докъде е стигнал разговорът." />
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Етап">
        <Button type="button" size="sm" variant={stage === '' ? 'default' : 'outline'} onClick={() => setStage('')}>Всички</Button>
        {OWNER_STAGES.map(s => (
          <Button key={s} type="button" size="sm" variant={stage === s ? 'default' : 'outline'} onClick={() => setStage(stage === s ? '' : s)}>
            {OWNER_STAGE_LABEL[s]} · {counts[s] ?? 0}
          </Button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Търси по име, телефон, имейл или град" autoComplete="off" aria-label="Търсене" className="max-w-md" />
        <Button type="button" variant="outline" onClick={() => setAdding(a => !a)}>{adding ? 'Затвори' : 'Нов собственик'}</Button>
      </div>
      {adding && (
        <div className="flex flex-wrap items-end gap-2 rounded-xl border p-3">
          <Input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Име" aria-label="Име" className="w-48" />
          <Input value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} placeholder="Телефон" type="tel" aria-label="Телефон" className="w-44" />
          <Input value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} placeholder="Имейл" type="email" aria-label="Имейл" className="w-56" />
          <Button type="button" disabled={!form.name.trim()} onClick={create}>Добави</Button>
        </div>
      )}
      {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
      {!rows && !error && <Skeleton className="h-40 w-full" />}
      {rows && rows.length === 0 && <EmptyState title="Няма собственици" hint={q || stage ? 'Опитай с друг филтър.' : 'Нови собственици идват от формата на сайта или се добавят на ръка.'} />}
      {rows && rows.length > 0 && (
        <ul className="divide-y rounded-xl border">
          {rows.map(o => (
            <li key={o.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 p-3">
              <Link href={`/properties/owners/${o.id}`} className="min-w-0 flex-1 basis-48">
                <div className="truncate font-medium">{o.name || 'Без име'}</div>
                <div className="truncate text-sm text-muted-foreground">
                  {[o.phone || o.email, o.location, o.properties_count ? `${o.properties_count} имота` : ''].filter(Boolean).join(' · ') || 'Без данни'}
                </div>
              </Link>
              <span className="text-xs text-muted-foreground">{dmy(o.stage_changed_at.slice(0, 10))}</span>
              <select
                value={o.stage}
                onChange={e => changeStage(o.id, e.target.value as OwnerStage)}
                aria-label={`Етап на ${o.name}`}
                className={`rounded-md border px-2 py-1 text-sm ${OWNER_STAGE_CLASS[o.stage]}`}
              >
                {OWNER_STAGES.map(s => <option key={s} value={s}>{OWNER_STAGE_LABEL[s]}</option>)}
              </select>
            </li>
          ))}
        </ul>
      )}
      {rows && rows.length >= 500 && <p className="text-xs text-muted-foreground">Показани са първите 500. Търси, за да стесниш.</p>}
    </div>
  )
}
