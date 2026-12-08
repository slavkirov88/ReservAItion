'use client'
import { Fragment, useEffect, useState } from 'react'
import { PropertiesNav } from '@/components/properties/PropertiesNav'

type ChannelLink = { channel: 'booking' | 'airbnb'; url: string; last_ok_at: string | null; fail_count: number; last_error: string | null }
type Prop = {
  id: string; name: string; group_label: string | null; ical_key: string; channel_links: ChannelLink[]
  ownerName: string | null; nightlyRate: number | null; weekendRate: number | null; cleaningFee: number | null
  minStay: number | null; managementFeePct: number | null; propertyNotes: string | null
  city: string | null; building: string | null; capacityGuests: number | null
  petsAllowed: boolean; petFee: number | null; petFeeMode: 'stay' | 'night'
  seasonRates: { seasonId: string; nightlyRate: number; weekendRate: number | null }[]
}
type Season = { id: string; name: string; startDate: string; endDate: string }
const dmy = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}`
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
  const [seasons, setSeasons] = useState<Season[]>([])
  const [seasonMsg, setSeasonMsg] = useState('')
  const [msg, setMsg] = useState('')
  const [version, setVersion] = useState(0)
  const [origin, setOrigin] = useState('')

  useEffect(() => {
    let cancelled = false
    Promise.all([fetch('/api/hub/properties'), fetch('/api/hub/links'), fetch('/api/hub/seasons')])
      .then(async ([p, l, se]) => {
        if (cancelled) return
        if (p.ok) setProps((await p.json()).properties ?? []); else setMsg(await errorOf(p))
        if (cancelled) return
        if (l.ok) setLinks((await l.json()).links ?? []); else setMsg(await errorOf(l))
        if (cancelled) return
        if (se.ok) setSeasons((await se.json()).seasons ?? []); else setMsg(await errorOf(se))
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

  async function addSeason(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const f = new FormData(form)
    setSeasonMsg('')
    try {
      const r = await fetch('/api/hub/seasons', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: String(f.get('name') ?? ''), startDate: String(f.get('startDate') ?? ''), endDate: String(f.get('endDate') ?? '') }),
      })
      if (!r.ok) { setSeasonMsg(await errorOf(r)); return }
      form.reset()
      setSeasonMsg('Запазено')
    } catch {
      setSeasonMsg('Грешка при връзката')
    }
    reload()
  }

  async function removeSeason(s: Season) {
    if (!confirm(`Да изтрия ли сезон „${s.name}“? Цените по сезони за него се изтриват от всички имоти.`)) return
    try {
      const r = await fetch(`/api/hub/seasons/${encodeURIComponent(s.id)}`, { method: 'DELETE' })
      setSeasonMsg(r.ok ? 'Изтрито' : await errorOf(r))
    } catch {
      setSeasonMsg('Грешка при връзката')
    }
    reload()
  }

  return (
    <div className="space-y-8">
      <PropertiesNav />
      <h1 className="text-2xl font-bold">Имоти и линкове</h1>
      {msg && <p className="text-sm">{msg}</p>}

      <section className="space-y-2 rounded border p-3 text-sm">
        <h2 className="text-lg font-semibold">Сезони</h2>
        <p className="text-muted-foreground">Едни дати за всички имоти; цената по сезон се задава във всеки имот. Сезоните не могат да се застъпват.</p>
        {seasons.length === 0 && <p className="text-muted-foreground">Още няма сезони.</p>}
        {seasons.map(s => (
          <div key={s.id} className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{s.name}</span>
            <span className="text-muted-foreground">{dmy(s.startDate)} - {dmy(s.endDate)}</span>
            <button type="button" className="text-red-500 underline" onClick={() => removeSeason(s)}>изтрий</button>
          </div>
        ))}
        <form className="flex flex-wrap items-end gap-2" onSubmit={addSeason}>
          <label>Име<input name="name" required maxLength={60} className="block border bg-background p-1" /></label>
          <label>От<input name="startDate" type="date" required className="block border bg-background p-1" /></label>
          <label>До<input name="endDate" type="date" required className="block border bg-background p-1" /></label>
          <button className="rounded bg-primary px-3 py-1 text-primary-foreground">Добави сезон</button>
        </form>
        {seasonMsg && <p className={seasonMsg === 'Запазено' || seasonMsg === 'Изтрито' ? '' : 'text-red-500'}>{seasonMsg}</p>}
      </section>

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
                key={`${p.id}|${p.ownerName}|${p.nightlyRate}|${p.weekendRate}|${p.cleaningFee}|${p.minStay}|${p.managementFeePct}|${p.propertyNotes}|${p.city}|${p.building}|${p.capacityGuests}|${p.petsAllowed}|${p.petFee}|${p.petFeeMode}|${p.seasonRates.map(r => `${r.seasonId}:${r.nightlyRate}:${r.weekendRate}`).join(',')}|${seasons.map(x => x.id).join(',')}`}
                className="mt-2 grid grid-cols-2 gap-2"
                onSubmit={async e => {
                  e.preventDefault()
                  const f = new FormData(e.currentTarget)
                  const numOrNull = (k: string) => { const v = String(f.get(k) ?? '').trim().replace(',', '.'); return v === '' ? null : Number(v) }
                  const rates: { seasonId: string; nightlyRate: number; weekendRate: number | null }[] = []
                  for (const s of seasons) {
                    const nightly = numOrNull(`sr-n-${s.id}`)
                    const weekend = numOrNull(`sr-w-${s.id}`)
                    if (nightly == null && weekend == null) continue
                    if (nightly == null) { setMsg(`Сезон „${s.name}“: въведи нощна цена или изчисти и уикенд цената`); return }
                    rates.push({ seasonId: s.id, nightlyRate: nightly, weekendRate: weekend })
                  }
                  const ok = await send(`/api/hub/properties/${p.id}`, {
                    ownerName: String(f.get('ownerName') ?? ''),
                    nightlyRate: numOrNull('nightlyRate'), weekendRate: numOrNull('weekendRate'), cleaningFee: numOrNull('cleaningFee'),
                    minStay: numOrNull('minStay'), managementFeePct: numOrNull('managementFeePct'),
                    propertyNotes: String(f.get('propertyNotes') ?? ''),
                    city: String(f.get('city') ?? ''), building: String(f.get('building') ?? ''), capacityGuests: numOrNull('capacityGuests'),
                    petsAllowed: f.get('petsAllowed') === 'on', petFee: numOrNull('petFee'),
                    petFeeMode: f.get('petFeeMode') === 'night' ? 'night' : 'stay',
                  }, 'PATCH')
                  if (ok && (seasons.length > 0 || p.seasonRates.length > 0)) await send(`/api/hub/properties/${p.id}/season-rates`, { rates }, 'PUT')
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
                {seasons.length > 0 && (
                  <div className="col-span-2 space-y-1 rounded border p-2">
                    <p className="font-medium">Цени по сезони</p>
                    <div className="grid grid-cols-[1fr_7rem_7rem] items-end gap-2">
                      <span />
                      <span className="text-xs text-muted-foreground">Нощна цена €</span>
                      <span className="text-xs text-muted-foreground">Цена за уикенд €</span>
                      {seasons.map(s => {
                        const sr = p.seasonRates.find(r => r.seasonId === s.id)
                        return (
                          <Fragment key={s.id}>
                            <span>{s.name} <span className="text-xs text-muted-foreground">({dmy(s.startDate)} - {dmy(s.endDate)})</span></span>
                            <input name={`sr-n-${s.id}`} aria-label={`${s.name}: нощна цена`} type="number" min={0} step="0.01" defaultValue={sr?.nightlyRate ?? ''} className="w-full border bg-background p-1" />
                            <input name={`sr-w-${s.id}`} aria-label={`${s.name}: цена за уикенд`} type="number" min={0} step="0.01" defaultValue={sr?.weekendRate ?? ''} className="w-full border bg-background p-1" />
                          </Fragment>
                        )
                      })}
                    </div>
                    <p className="text-xs text-muted-foreground">Нощи извън сезон ползват основната нощна цена. Празен ред маха цената за сезона.</p>
                  </div>
                )}
                <label className="col-span-2"><input name="petsAllowed" type="checkbox" defaultChecked={p.petsAllowed} /> Приема домашни любимци</label>
                <label>Такса за куче (€)<input name="petFee" type="number" min={0} step="0.01" defaultValue={p.petFee ?? ''} className="w-full border bg-background p-1" /></label>
                <label>Таксата е
                  <select name="petFeeMode" defaultValue={p.petFeeMode} className="w-full border bg-background p-1"><option value="stay">на престой</option><option value="night">на нощ</option></select>
                </label>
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
