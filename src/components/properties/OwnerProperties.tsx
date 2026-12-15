'use client'
import { useState } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

type Prop = { id: string; name: string }
type Candidate = Prop & { ownerId: string | null; owner?: { name: string } | null }

/** Имоти на собственика: списък, добавяне на имот от наличните и махане на връзката. */
export function OwnerProperties({ ownerId, properties, onChanged }: { ownerId: string; properties: Prop[]; onChanged: () => Promise<void> | void }) {
  const [adding, setAdding] = useState(false)
  const [all, setAll] = useState<Candidate[]>([])
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)

  async function openAdd() {
    setAdding(true)
    if (all.length > 0) return
    const r = await fetch('/api/hub/properties')
    const d = await r.json().catch(() => ({}))
    if (!r.ok) { toast.error(d.error ?? `Грешка ${r.status}`); return }
    setAll((d.properties as Candidate[]) ?? [])
  }

  async function setOwner(propertyId: string, value: string | null, ok: string) {
    setBusy(true)
    try {
      const body = value ? { ownerId: value } : { ownerId: null, ownerName: null }
      const r = await fetch(`/api/hub/properties/${propertyId}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) { toast.error(d.error ?? `Грешка ${r.status}`); return }
      toast.success(ok)
      setAll(list => list.map(p => (p.id === propertyId ? { ...p, ownerId: value } : p)))
      await onChanged()
    } finally { setBusy(false) }
  }

  const mine = new Set(properties.map(p => p.id))
  const needle = q.trim().toLowerCase()
  const hits = all.filter(p => !mine.has(p.id) && (!needle || p.name.toLowerCase().includes(needle))).slice(0, 12)

  return (
    <section className="space-y-2 rounded-xl border p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-medium">Имоти при нас</h2>
        {!adding && <Button type="button" size="sm" variant="outline" onClick={openAdd}>+ Добави имот</Button>}
      </div>
      {properties.length === 0 && <p className="text-sm text-muted-foreground">Още няма свързани имоти.</p>}
      <ul className="divide-y text-sm">
        {properties.map(p => (
          <li key={p.id} className="flex items-center justify-between gap-2 py-2">
            <Link href={`/properties/setup/${p.id}`} className="hover:underline">{p.name}</Link>
            <Button type="button" size="sm" variant="ghost" disabled={busy} className="text-red-400"
              onClick={() => window.confirm(`Да махна ли „${p.name}“ от този собственик? Имотът остава.`) && setOwner(p.id, null, 'Имотът е махнат от собственика')}>Махни</Button>
          </li>
        ))}
      </ul>
      {adding && (
        <div className="space-y-2 rounded-lg border p-3">
          <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Търси имот по име" aria-label="Търси имот" autoFocus />
          <ul className="divide-y text-sm">
            {hits.map(p => (
              <li key={p.id}>
                <button type="button" disabled={busy} className="flex w-full items-center justify-between gap-2 py-2 text-left hover:underline"
                  onClick={async () => { await setOwner(p.id, ownerId, 'Имотът е добавен'); setQ(''); setAdding(false) }}>
                  <span>{p.name}</span>
                  {p.owner?.name && <span className="text-xs text-muted-foreground">сега: {p.owner.name}</span>}
                </button>
              </li>
            ))}
            {hits.length === 0 && <li className="py-2 text-muted-foreground">{all.length === 0 ? 'Зареждам…' : 'Няма такъв имот.'}</li>}
          </ul>
          <Button type="button" size="sm" variant="ghost" onClick={() => { setAdding(false); setQ('') }}>Затвори</Button>
        </div>
      )}
    </section>
  )
}
