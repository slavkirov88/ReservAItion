'use client'
import { useEffect, useState } from 'react'
import { PropertiesNav } from '@/components/properties/PropertiesNav'

type Hold = {
  id: string
  guest_name: string
  guest_phone: string
  check_in_date: string
  check_out_date: string | null
  hold_expires_at: string
  deposit_amount: number | null
  total_amount?: number | string | null
  paid_amount?: number | string | null
  propertyName: string
}

async function errorOf(r: Response): Promise<string> {
  try { return (await r.json()).error ?? `Грешка ${r.status}` } catch { return `Грешка ${r.status}` }
}

function left(iso: string, now: number) {
  const ms = Date.parse(iso) - now
  if (ms <= 0) return 'изтекло'
  return `${Math.floor(ms / 3_600_000)} ч ${Math.floor((ms % 3_600_000) / 60_000)} мин`
}

export default function HoldsPage() {
  const [holds, setHolds] = useState<Hold[]>([])
  const [msg, setMsg] = useState('')
  const [now, setNow] = useState(() => Date.now())
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let cancelled = false
    function load() {
      fetch('/api/hub/holds')
        .then(async r => {
          if (cancelled) return
          if (r.ok) { setHolds((await r.json()).holds ?? []); setNow(Date.now()) } else setMsg(await errorOf(r))
        })
        .catch(() => { if (!cancelled) setMsg('Неуспешно зареждане на задържаните') })
    }
    load()
    const t = setInterval(load, 60_000)
    return () => { cancelled = true; clearInterval(t) }
  }, [version])

  async function act(id: string, action: 'paid' | 'release') {
    if (action === 'release' && !confirm('Да освободя ли датите? Резервацията ще бъде освободена.')) return
    try {
      const r = await fetch(`/api/hub/reservations/${id}/${action}`, { method: 'POST' })
      setMsg(r.ok ? (action === 'paid' ? 'Отбелязано като платено' : 'Датите са освободени') : await errorOf(r))
    } catch {
      setMsg('Грешка при връзката')
    }
    setVersion(v => v + 1)
  }

  return (
    <div className="space-y-4">
      <PropertiesNav />
      <h1 className="text-2xl font-bold">Задържани (чакат капаро)</h1>
      {msg && <p className="text-sm">{msg}</p>}
      {holds.length === 0 && <p className="text-muted-foreground">Няма задържани резервации.</p>}
      {holds.map(h => (
        <div key={h.id} className="flex flex-wrap items-center gap-3 rounded border p-3 text-sm">
          <div className="flex-1">
            <div className="font-medium">{h.propertyName} · {h.guest_name} · {h.guest_phone}</div>
            <div>{String(h.check_in_date).slice(0, 10)} до {String(h.check_out_date ?? '').slice(0, 10)}{h.deposit_amount != null ? ` · капаро ${h.deposit_amount} €` : ''}</div>
            {h.total_amount != null && (() => {
              const t = Number(h.total_amount), p = Number(h.paid_amount ?? 0)
              return <div>Обща сума {t.toFixed(2)} €, платено {p.toFixed(2)} €, остава {Math.max(0, t - p).toFixed(2)} €</div>
            })()}
            <div className="text-amber-500">Остават: {left(h.hold_expires_at, now)}</div>
          </div>
          <button type="button" className="rounded bg-emerald-600 px-3 py-1 text-white" onClick={() => act(h.id, 'paid')}>Платено</button>
          <button type="button" className="rounded border px-3 py-1" onClick={() => act(h.id, 'release')}>Освободи</button>
        </div>
      ))}
    </div>
  )
}
