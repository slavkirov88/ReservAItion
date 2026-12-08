'use client'
import { useEffect, useState } from 'react'
import { PropertiesNav } from '@/components/properties/PropertiesNav'

type ChannelLink = { channel: 'booking' | 'airbnb'; url: string; last_ok_at: string | null; fail_count: number; last_error: string | null }
type Prop = {
  id: string; name: string; group_label: string | null; ical_key: string; channel_links: ChannelLink[]
  ownerName: string | null; nightlyRate: number | null; weekendRate: number | null; cleaningFee: number | null
  minStay: number | null; managementFeePct: number | null; propertyNotes: string | null
  city: string | null; building: string | null; capacityGuests: number | null
}
type Link = { id: string; token: string; kind: 'cleaner' | 'owner'; label: string; property_ids: string[]; group_label: string | null }

async function errorOf(r: Response): Promise<string> {
  try { return (await r.json()).error ?? `Грешка ${r.status}` } catch { return `Грешка ${r.status}` }
}

function copy(text: string) {
  navigator.clipboard.writeText(text).catch(() => {})
}

export default function SetupPage() {
  const [props, setProps] = useState<Prop[]>([])
  const [links, setLinks] = useState<Link[]>([])
  const [msg, setMsg] = useState('')
  const [version, setVersion] = useState(0)
  const [origin, setOrigin] = useState('')

  useEffect(() => {
    let cancelled = false
    Promise.all([fetch('/api/hub/properties'), fetch('/api/hub/links')])
      .then(async ([p, l]) => {
        if (cancelled) return
        if (p.ok) setProps((await p.json()).properties ?? []); else setMsg(await errorOf(p))
        if (cancelled) return
        if (l.ok) setLinks((await l.json()).links ?? []); else setMsg(await errorOf(l))
      })
      .catch(() => { if (!cancelled) setMsg('Неуспешно зареждане') })
    return () => { cancelled = true }
  }, [version])

  useEffect(() => { setOrigin(window.location.origin) }, [])

  const reload = () => setVersion(v => v + 1)

  async function send(url: string, body: unknown, method: 'POST' | 'PUT' | 'PATCH'): Promise<boolean> {
    try {
      const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      if (!r.ok) { setMsg(await errorOf(r)); return false }
      setMsg('Запазено')
      return true
    } catch {
      setMsg('Грешка при връзката')
      return false
    } finally {
      reload()
    }
  }

  async function removeLink(id: string) {
    if (!confirm('Да изтрия ли линка? Старият адрес спира да работи.')) return
    try {
      const r = await fetch(`/api/hub/links?id=${encodeURIComponent(id)}`, { method: 'DELETE' })
      setMsg(r.ok ? 'Изтрито' : await errorOf(r))
    } catch {
      setMsg('Грешка при връзката')
    }
    reload()
  }

  return (
    <div className="space-y-8">
      <PropertiesNav />
      <h1 className="text-2xl font-bold">Имоти и линкове</h1>
      {msg && <p className="text-sm">{msg}</p>}

      <form
        className="flex flex-wrap items-end gap-2 text-sm"
        onSubmit={async e => {
          e.preventDefault()
          const form = e.currentTarget
          const f = new FormData(form)
          const ok = await send('/api/hub/properties', { name: String(f.get('name') ?? '').trim(), groupLabel: String(f.get('group') ?? '').trim() || null }, 'POST')
          if (ok) form.reset()
        }}
      >
        <label>Нов имот<input name="name" required className="block border bg-background p-1" /></label>
        <label>Група (напр. Приморско)<input name="group" className="block border bg-background p-1" /></label>
        <button className="rounded bg-primary px-3 py-1 text-primary-foreground">Добави</button>
      </form>

      {props.map(p => {
        const get = (c: 'booking' | 'airbnb') => p.channel_links?.find(l => l.channel === c)
        return (
          <section key={p.id} className="space-y-2 rounded border p-3 text-sm">
            <h2 className="font-semibold">{p.name}{p.group_label ? ` · ${p.group_label}` : ''}</h2>
            <details className="rounded border p-2">
              <summary className="cursor-pointer font-medium">Данни за имота</summary>
              <form
                key={`${p.id}|${p.ownerName}|${p.nightlyRate}|${p.weekendRate}|${p.cleaningFee}|${p.minStay}|${p.managementFeePct}|${p.propertyNotes}|${p.city}|${p.building}|${p.capacityGuests}`}
                className="mt-2 grid grid-cols-2 gap-2"
                onSubmit={e => {
                  e.preventDefault()
                  const f = new FormData(e.currentTarget)
                  const numOrNull = (k: string) => { const v = String(f.get(k) ?? '').trim().replace(',', '.'); return v === '' ? null : Number(v) }
                  send(`/api/hub/properties/${p.id}`, {
                    ownerName: String(f.get('ownerName') ?? ''),
                    nightlyRate: numOrNull('nightlyRate'), weekendRate: numOrNull('weekendRate'), cleaningFee: numOrNull('cleaningFee'),
                    minStay: numOrNull('minStay'), managementFeePct: numOrNull('managementFeePct'),
                    propertyNotes: String(f.get('propertyNotes') ?? ''),
                    city: String(f.get('city') ?? ''), building: String(f.get('building') ?? ''), capacityGuests: numOrNull('capacityGuests'),
                  }, 'PATCH')
                }}
              >
                <label>Град<input name="city" maxLength={100} defaultValue={p.city ?? ''} className="w-full border bg-background p-1" /></label>
                <label>Колко души побира<input name="capacityGuests" type="number" min={1} max={100} step={1} defaultValue={p.capacityGuests ?? ''} className="w-full border bg-background p-1" /></label>
                <label className="col-span-2">Сграда или адрес (име на хотел, номер на улица)<input name="building" maxLength={200} defaultValue={p.building ?? ''} className="w-full border bg-background p-1" /></label>
                <label className="col-span-2">Собственик<input name="ownerName" maxLength={200} defaultValue={p.ownerName ?? ''} className="w-full border bg-background p-1" /></label>
                <label>Нощна цена (€)<input name="nightlyRate" type="number" min={0} step="0.01" defaultValue={p.nightlyRate ?? ''} className="w-full border bg-background p-1" /></label>
                <label>Цена за уикенд (€, петък и събота)<input name="weekendRate" type="number" min={0} step="0.01" defaultValue={p.weekendRate ?? ''} className="w-full border bg-background p-1" /></label>
                <label>Такса за почистване към госта (€, по желание)<input name="cleaningFee" type="number" min={0} step="0.01" defaultValue={p.cleaningFee ?? ''} className="w-full border bg-background p-1" />
                  <span className="text-xs text-muted-foreground">Ако е празна, не се добавя към сумата.</span></label>
                <label>Минимален престой (нощи)<input name="minStay" type="number" min={1} step={1} defaultValue={p.minStay ?? ''} className="w-full border bg-background p-1" /></label>
                <label>Процент на управителя (% върху чистия приход)<input name="managementFeePct" type="number" min={0} max={100} step="0.01" defaultValue={p.managementFeePct ?? ''} className="w-full border bg-background p-1" /></label>
                <label className="col-span-2">Бележки за имота (Wi-Fi, уреди, правила)<textarea name="propertyNotes" maxLength={5000} rows={4} defaultValue={p.propertyNotes ?? ''} className="w-full border bg-background p-1" /></label>
                <button className="col-span-2 rounded bg-primary px-3 py-1 text-primary-foreground">Запази данните</button>
              </form>
            </details>
            <form
              className="space-y-1"
              onSubmit={e => {
                e.preventDefault()
                const f = new FormData(e.currentTarget)
                send(`/api/hub/properties/${p.id}/links`, { booking: String(f.get('booking') ?? ''), airbnb: String(f.get('airbnb') ?? '') }, 'PUT')
              }}
            >
              <p className="text-muted-foreground">Линкове, от които ТЕГЛИМ (експорт от Booking и Airbnb). Празно поле изтрива линка:</p>
              {(['booking', 'airbnb'] as const).map(c => {
                const cl = get(c)
                return (
                  <label key={c} className="block">{c === 'booking' ? 'Booking' : 'Airbnb'} (iCal експорт)
                    <input name={c} defaultValue={cl?.url ?? ''} placeholder="https://..." className="w-full border bg-background p-1" />
                    {cl && (
                      <span className={cl.fail_count ? 'text-red-500' : 'text-muted-foreground'}>
                        {cl.fail_count
                          ? `грешка (${cl.fail_count}): ${cl.last_error ?? 'неизвестна'}${cl.last_ok_at ? ` · последно успешно: ${new Date(cl.last_ok_at).toLocaleString('bg-BG')}` : ''}`
                          : `последно успешно: ${cl.last_ok_at ? new Date(cl.last_ok_at).toLocaleString('bg-BG') : 'още не'}`}
                      </span>
                    )}
                  </label>
                )
              })}
              <button className="rounded bg-primary px-3 py-1 text-primary-foreground">Запази линковете</button>
            </form>
            <div className="rounded bg-amber-500/10 p-2">
              <p className="font-medium">Линкове, които ДАВАМЕ на платформите</p>
              <p className="text-xs text-amber-500">Не ги слагай в Booking/Airbnb, докато не си минал Етап 2 от плана за тест.</p>
              {(['booking', 'airbnb'] as const).map(c => {
                const url = `${origin}/api/hub-ical/${p.ical_key}/${c}`
                return (
                  <p key={c} className="flex flex-wrap items-center gap-2 break-all">
                    <span>В {c === 'booking' ? 'Booking' : 'Airbnb'} (импорт): {url}</span>
                    <button type="button" className="underline" onClick={() => copy(url)}>копирай</button>
                  </p>
                )
              })}
            </div>
          </section>
        )
      })}

      <section className="space-y-2 text-sm">
        <h2 className="text-lg font-semibold">Линкове за чистачка и собственик (само за четене)</h2>
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={async e => {
            e.preventDefault()
            const form = e.currentTarget
            const f = new FormData(form)
            const ok = await send('/api/hub/links', {
              kind: f.get('kind'), label: String(f.get('label') ?? ''),
              propertyIds: f.getAll('ids').map(String), groupLabel: String(f.get('group') ?? '').trim() || null,
            }, 'POST')
            if (ok) form.reset()
          }}
        >
          <label>Вид<select name="kind" className="block border bg-background p-1"><option value="cleaner">Чистачка</option><option value="owner">Собственик</option></select></label>
          <label>Име<input name="label" className="block border bg-background p-1" /></label>
          <label>Група<input name="group" placeholder="по желание" className="block border bg-background p-1" /></label>
          <fieldset className="flex flex-wrap gap-2">{props.map(p => <label key={p.id}><input type="checkbox" name="ids" value={p.id} /> {p.name}</label>)}</fieldset>
          <button className="rounded bg-primary px-3 py-1 text-primary-foreground">Създай линк</button>
        </form>
        <p className="text-muted-foreground">Избери имоти или група; ако не избереш нищо, линкът показва всички имоти.</p>
        {links.map(l => {
          const url = `${origin}/v/${l.token}`
          return (
            <div key={l.id} className="flex flex-wrap items-center gap-2 rounded border p-2">
              <span className="font-medium">{l.kind === 'cleaner' ? 'Чистачка' : 'Собственик'}: {l.label || '(без име)'}</span>
              <span className="break-all text-muted-foreground">{url}</span>
              <button type="button" className="underline" onClick={() => copy(url)}>копирай</button>
              <button type="button" className="text-red-500 underline" onClick={() => removeLink(l.id)}>изтрий</button>
            </div>
          )
        })}
      </section>
    </div>
  )
}
