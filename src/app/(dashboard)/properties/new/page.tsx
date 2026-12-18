'use client'
import { Suspense, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { toast } from 'sonner'
import { Check, Plus, Trash2 } from 'lucide-react'
import { PropertiesNav } from '@/components/properties/PropertiesNav'
import { DateRangePicker } from '@/components/properties/DateRangePicker'
import { BookingRefreshCard } from '@/components/properties/BookingRefreshCard'
import { GuestSuggest } from '@/components/properties/GuestSuggest'
import { PageHeader } from '@/components/properties/ui/PageHeader'
import { Money } from '@/components/properties/ui/Money'
import { Field } from '@/components/properties/setup/fields'
import { copyText, fetchGuestLink } from '@/components/properties/setup/shared'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { nightsBetween, todayInSofia } from '@/lib/hub/dates'
import { formatBg, occupiedNights } from '@/lib/hub/date-range'
import { suggestTotalDetailed, type PricingSeason } from '@/lib/hub/pricing'
import { toPricingSeasons, type SeasonWithPeriods } from '@/lib/hub/season-periods'
import { appendGuestLink, buildGroupGuestMessage, buildGuestMessage } from '@/lib/hub/guest-message'
import { missingRatesHint, remainingAmount, summaryLines, validateNewReservation } from '@/lib/hub/booking-summary'
import type { OccupancyItem } from '@/lib/hub/types'
import { cn } from '@/lib/utils'

type PropOption = {
  id: string; name: string; city?: string | null; nightlyRate: number | null; weekendRate: number | null; cleaningFee: number | null; minStay: number | null
  petsAllowed?: boolean; petFee?: number | null; petFeeMode?: 'stay' | 'night'
  seasonRates?: { seasonId: string; nightlyRate: number; weekendRate: number | null }[]
}

type Mode = 'hold' | 'confirmed'
const MODES: { value: Mode; title: string; hint: string }[] = [
  { value: 'hold', title: 'Запитване (задържане 48 ч)', hint: 'Датите се пазят 48 часа, докато гостът плати капаро.' },
  { value: 'confirmed', title: 'Потвърдена', hint: 'Резервацията е сигурна веднага, датите са блокирани.' },
]

type SavedPart = { id: string; propertyName: string; text: string }
/** group = един общ линк за всички апартаменти; separate = по една резервация с отделно съобщение; single = един апартамент. */
type Saved = { kind: 'single' | 'group' | 'separate'; parts: SavedPart[]; link: string | null; text: string; mode: Mode; propertyName: string; checkIn: string; checkOut: string; at: string }
type Extra = { key: string; propertyId: string; adults: string; children: string; cot: boolean; pet: boolean; towels: string; sheets: string; discount: string; paid: string; note: string; total: string; touched: boolean; deposit: string }
const MAX_EXTRAS = 4

async function errorOf(r: Response): Promise<string> {
  try { return (await r.json()).error ?? `Грешка ${r.status}` } catch { return `Грешка ${r.status}` }
}

const numOrNull = (s: string): number | null => (s.trim() === '' || !Number.isFinite(Number(s.replace(',', '.'))) ? null : Number(s.replace(',', '.')))
const int = (s: string, fallback = 0): number => { const n = Number(s); return Number.isFinite(n) ? n : fallback }

function Form() {
  const sp = useSearchParams()
  const [props, setProps] = useState<PropOption[] | null>(null)
  const [seasons, setSeasons] = useState<PricingSeason[]>([])
  const [propertyId, setPropertyId] = useState(sp.get('property') ?? '')
  const [checkIn, setCheckIn] = useState(sp.get('date') ?? '')
  const [checkOut, setCheckOut] = useState(sp.get('out') ?? '')
  const [guestName, setGuestName] = useState(sp.get('name') ?? '')
  const [guestPhone, setGuestPhone] = useState(sp.get('phone') ?? '')
  const [picked, setPicked] = useState(!!sp.get('phone'))
  const [adults, setAdults] = useState(sp.get('adults') ?? '2')
  const [children, setChildren] = useState('0')
  const [towels, setTowels] = useState('0')
  const [sheets, setSheets] = useState('0')
  const [cot, setCot] = useState(false)
  const [hasPet, setHasPet] = useState(false)
  const [note, setNote] = useState('')
  const [discount, setDiscount] = useState('')
  const [deposit, setDeposit] = useState('')
  const [total, setTotal] = useState('')
  const [paid, setPaid] = useState('')
  const [totalTouched, setTotalTouched] = useState(false)
  const [mode, setMode] = useState<Mode>('hold')
  const [extras, setExtras] = useState<Extra[]>([])
  const [onePayer, setOnePayer] = useState(true)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState<Saved | null>(null)
  const [formKey, setFormKey] = useState(0)
  const [occupied, setOccupied] = useState<Set<string>>(() => new Set())
  const [occLoading, setOccLoading] = useState(false)
  const today = useMemo(() => todayInSofia(), [])

  useEffect(() => {
    if (!propertyId) { setOccupied(new Set()); setOccLoading(false); return }
    let stale = false
    setOccLoading(true)
    fetch(`/api/hub/calendar?from=${today}&days=120`)
      .then(r => (r.ok ? r.json() : null))
      .then(d => {
        if (stale) return
        setOccupied(occupiedNights((d?.items?.[propertyId] ?? []) as OccupancyItem[]))
      })
      .catch(() => { if (!stale) setOccupied(new Set()) })
      .finally(() => { if (!stale) setOccLoading(false) })
    return () => { stale = true }
  }, [propertyId, today, formKey])
  useEffect(() => {
    fetch('/api/hub/properties').then(r => r.json()).then(d => setProps(d.properties ?? [])).catch(() => { setProps([]); toast.error('Неуспешно зареждане на имотите') })
    fetch('/api/hub/seasons').then(r => (r.ok ? r.json() : null)).then(d => {
      setSeasons(((d?.seasons ?? []) as SeasonWithPeriods[]).flatMap(toPricingSeasons))
    }).catch(() => {})
  }, [])

  const prop = props?.find(p => p.id === propertyId)
  const petsAllowed = prop?.petsAllowed === true
  /** Когато апартаментите са няколко, всяко поле на първия носи името му. */
  const who = extras.length > 0 && prop ? ` · ${prop.name}` : ''
  const discountNum = numOrNull(discount)
  const quote = useMemo(() => {
    if (!prop || !checkIn || !checkOut) return null
    const seasonRates: Record<string, { nightlyRate: number | null; weekendRate: number | null }> = {}
    for (const r of prop.seasonRates ?? []) seasonRates[r.seasonId] = { nightlyRate: r.nightlyRate, weekendRate: r.weekendRate }
    return suggestTotalDetailed({
      nightlyRate: prop.nightlyRate, weekendRate: prop.weekendRate, cleaningFee: prop.cleaningFee, checkIn, checkOut,
      seasons, seasonRates,
      hasPet: hasPet && petsAllowed, petsAllowed, petFee: prop.petFee ?? null, petFeeMode: prop.petFeeMode ?? 'stay',
      discount: discountNum,
    })
  }, [prop, checkIn, checkOut, seasons, hasPet, petsAllowed, discountNum])
  const suggestion = quote && quote.ok ? quote : null
  // Допълнителните апартаменти: същите дати, цената им се смята сама, освен ако не е въведена ръчно.
  const extraQuotes = useMemo(() => {
    const out: Record<string, number | null> = {}
    for (const e of extras) {
      const ep = props?.find(x => x.id === e.propertyId)
      if (!ep || !checkIn || !checkOut) { out[e.key] = null; continue }
      const seasonRates: Record<string, { nightlyRate: number | null; weekendRate: number | null }> = {}
      for (const r of ep.seasonRates ?? []) seasonRates[r.seasonId] = { nightlyRate: r.nightlyRate, weekendRate: r.weekendRate }
      const q = suggestTotalDetailed({
        nightlyRate: ep.nightlyRate, weekendRate: ep.weekendRate, cleaningFee: ep.cleaningFee, checkIn, checkOut, seasons, seasonRates,
        hasPet: e.pet && ep.petsAllowed === true, petsAllowed: ep.petsAllowed === true, petFee: ep.petFee ?? null, petFeeMode: ep.petFeeMode ?? 'stay', discount: numOrNull(e.discount),
      })
      out[e.key] = q.ok ? q.total : null
    }
    return out
  }, [extras, props, checkIn, checkOut, seasons])
  const extraTotal = (e: Extra): number | null => (e.touched ? numOrNull(e.total) : extraQuotes[e.key] ?? null)
  /** Смяна на намалението: с цена от системата се смята наново; при ръчна сума без цена в системата намалението се прилага върху нея. */
  const discountPatch = (oldD: string, newD: string, hasAuto: boolean, touched: boolean, total: string) => {
    if (hasAuto) return { discount: newD, touched: false, total: '' }
    const cur = numOrNull(total)
    if (!touched || cur == null) return { discount: newD, touched, total }
    const next = Math.max(0, Math.round((cur + (numOrNull(oldD) ?? 0) - (numOrNull(newD) ?? 0)) * 100) / 100)
    return { discount: newD, touched, total: String(next) }
  }
  const updateExtra = (key: string, patch: Partial<Extra>) => setExtras(list => list.map(e => (e.key === key ? { ...e, ...patch } : e)))
  const addExtra = () => setExtras(list => (list.length >= MAX_EXTRAS ? list : [...list, { key: Math.random().toString(36).slice(2), propertyId: '', adults: '2', children: '0', cot: false, pet: false, towels: '0', sheets: '0', discount: '', paid: '', note: '', total: '', touched: false, deposit: '' }]))
  const takenIds = new Set([propertyId, ...extras.map(e => e.propertyId)].filter(Boolean))
  const missingNights = quote && !quote.ok && quote.reason === 'missing' ? quote.missingNights : 0
  useEffect(() => {
    if (!totalTouched) setTotal(suggestion ? suggestion.total.toFixed(2) : '')
  }, [suggestion, totalTouched])
  const nights = checkIn && checkOut ? nightsBetween(checkIn, checkOut) : 0
  const shortStay = prop?.minStay != null && nights > 0 && nights < prop.minStay
  const totalNum = numOrNull(total)
  const paidNum = numOrNull(paid)
  // Една група с общо плащане: „остава“ се смята върху сумата за всички апартаменти, не само за първия.
  const grouped = extras.length > 0 && onePayer
  const allTotals = [totalNum, ...extras.map(extraTotal)]
  const payTotal = grouped ? (allTotals.every(v => v != null) ? allTotals.reduce<number>((a, v) => a + (v ?? 0), 0) : null) : totalNum
  const remaining = remainingAmount(payTotal, grouped ? null : paidNum)
  const depositNum = deposit !== '' ? numOrNull(deposit) : null
  const afterDeposit = grouped || paidNum == null ? remainingAmount(payTotal, depositNum) : null
  const lines = suggestion && !totalTouched ? summaryLines(suggestion.lines) : []

  function clearError(k: string) { setErrors(e => { if (!(k in e)) return e; const n = { ...e }; delete n[k]; return n }) }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy) return
    const errs = validateNewReservation({ propertyId, checkIn, checkOut, guestName, guestPhone, adults: int(adults) })
    setErrors(errs)
    if (Object.keys(errs).length > 0) { toast.error('Провери маркираните полета'); return }
    if (extras.some(x => !x.propertyId || int(x.adults) < 1)) { toast.error('Избери апартамент и възрастни за всеки допълнителен ред'); return }
    setBusy(true)
    try {
      if (extras.length > 0 && onePayer) { await saveGroup(); return }
      if (extras.length > 0) { await saveSeparate(); return }
      const r = await fetch('/api/hub/reservations', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          propertyId, checkIn, checkOut, guestName, guestPhone,
          adults: int(adults), children: int(children), cot,
          extraTowels: int(towels), extraSheets: int(sheets), cleanerNote: note,
          depositAmount: deposit ? int(deposit) : null, mode,
          totalAmount: total ? Number(total) : null, paidAmount: paid ? Number(paid) : null,
          hasPet: petsAllowed && hasPet, discountAmount: discount ? Number(discount) : null,
        }),
      })
      if (!r.ok) { toast.error(await errorOf(r)); return }
      const d = await r.json()
      const text: string = d.message ?? buildGuestMessage({
        guestName, propertyName: prop?.name ?? 'Имот', city: prop?.city ?? null, checkIn, checkOut,
        total: totalNum, paid: paidNum ?? 0, deposit: depositNum, status: mode,
      })
      toast.success('Записано. Датите са блокирани.')
      setSaved({ kind: 'single', parts: [{ id: String(d.id), propertyName: prop?.name ?? 'Имот', text }], link: null, text, mode, propertyName: prop?.name ?? 'Имот', checkIn, checkOut, at: new Date().toISOString() })
    } catch { toast.error('Неуспешна заявка') } finally { setBusy(false) }
  }

  const itemBody = (e: Extra) => ({ propertyId: e.propertyId, adults: int(e.adults, 1), children: int(e.children), totalAmount: extraTotal(e), hasPet: e.pet && petOk(e), cot: e.cot, extraTowels: int(e.towels), extraSheets: int(e.sheets), discountAmount: e.discount ? Number(e.discount) : null, cleanerNote: e.note })
  const petOk = (e: Extra) => props?.find(x => x.id === e.propertyId)?.petsAllowed === true
  const nameOf = (id: string) => props?.find(x => x.id === id)?.name ?? 'Имот'

  /** Един платец: една група, един общ линк. */
  async function saveGroup() {
    const r = await fetch('/api/hub/reservations/group', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        checkIn, checkOut, guestName, guestPhone, mode, depositAmount: deposit ? int(deposit) : null,
        items: [
          { propertyId, adults: int(adults), children: int(children), totalAmount: total ? Number(total) : null, discountAmount: discount ? Number(discount) : null,
            hasPet: petsAllowed && hasPet, cot, extraTowels: int(towels), extraSheets: int(sheets), cleanerNote: note },
          ...extras.map(itemBody),
        ],
      }),
    })
    if (!r.ok) { toast.error(await errorOf(r)); return }
    const d = await r.json()
    const names = [prop?.name ?? 'Имот', ...extras.map(e => nameOf(e.propertyId))]
    const text: string = d.message ?? buildGroupGuestMessage({
      guestName, items: [
        { propertyName: names[0], checkIn, checkOut, total: totalNum },
        ...extras.map((e, i) => ({ propertyName: names[i + 1], checkIn, checkOut, total: extraTotal(e) })),
      ],
    })
    toast.success('Групата е записана. Датите са блокирани.')
    setSaved({ kind: 'group', parts: [], link: d.link ?? null, text, mode, propertyName: names.join(', '), checkIn, checkOut, at: new Date().toISOString() })
  }

  /** Различни платци: по една резервация за апартамент, всяка със свое съобщение. */
  async function saveSeparate() {
    const list = [
      { propertyId, adults: int(adults), children: int(children), total: total ? Number(total) : null, deposit: deposit ? int(deposit) : null, discount: discount ? Number(discount) : null, pet: petsAllowed && hasPet, cot, towels: int(towels), sheets: int(sheets), paid: paid ? Number(paid) : null, note, first: true },
      ...extras.map(e => ({ propertyId: e.propertyId, adults: int(e.adults, 1), children: int(e.children), total: extraTotal(e), deposit: e.deposit ? int(e.deposit) : null, discount: e.discount ? Number(e.discount) : null, pet: e.pet && petOk(e), cot: e.cot, towels: int(e.towels), sheets: int(e.sheets), paid: e.paid ? Number(e.paid) : null, note: e.note, first: false })),
    ]
    const parts: SavedPart[] = []
    for (const it of list) {
      const r = await fetch('/api/hub/reservations', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          propertyId: it.propertyId, checkIn, checkOut, guestName, guestPhone, adults: it.adults, children: it.children,
          cot: it.cot, extraTowels: it.towels, extraSheets: it.sheets, cleanerNote: it.note,
          depositAmount: it.deposit, mode, totalAmount: it.total, paidAmount: it.paid, hasPet: it.pet, discountAmount: it.discount,
        }),
      })
      if (!r.ok) {
        const msg = await errorOf(r)
        toast.error(parts.length > 0 ? `${nameOf(it.propertyId)}: ${msg}. Вече са записани: ${parts.map(x => x.propertyName).join(', ')}.` : `${nameOf(it.propertyId)}: ${msg}`)
        if (parts.length > 0) break
        return
      }
      const d = await r.json()
      const pname = nameOf(it.propertyId)
      const text: string = d.message ?? buildGuestMessage({
        guestName, propertyName: pname, city: props?.find(x => x.id === it.propertyId)?.city ?? null, checkIn, checkOut,
        total: it.total, paid: it.paid ?? 0, deposit: it.deposit, status: mode,
      })
      parts.push({ id: String(d.id), propertyName: pname, text })
    }
    if (parts.length === 0) return
    toast.success(`Записани са ${parts.length} отделни резервации. Датите са блокирани.`)
    setSaved({ kind: 'separate', parts, link: null, text: '', mode, propertyName: parts.map(x => x.propertyName).join(', '), checkIn, checkOut, at: new Date().toISOString() })
  }

  function reset() {
    setSaved(null); setErrors({}); setCheckIn(''); setCheckOut(''); setGuestName(''); setGuestPhone('')
    setAdults('2'); setChildren('0'); setTowels('0'); setSheets('0'); setCot(false); setHasPet(false); setNote('')
    setDiscount(''); setDeposit(''); setTotal(''); setPaid(''); setTotalTouched(false); setMode('hold'); setExtras([]); setOnePayer(true)
    setFormKey(k => k + 1)
  }

  async function copyPart(part: SavedPart) {
    const link = await fetchGuestLink(part.id)
    if (await copyText(appendGuestLink(part.text, link))) toast.success(link ? 'Съобщението с линк за госта е копирано' : 'Съобщението е копирано (без линк за госта)'); else toast.error('Не успях да копирам')
  }
  async function copyGroup() {
    if (!saved) return
    const text = saved.link ? `${saved.text}\n\nВсичко за резервацията ви (апартаменти, сума, плащане): ${saved.link}` : saved.text
    if (await copyText(text)) toast.success('Съобщението с общия линк е копирано'); else toast.error('Не успях да копирам')
  }

  if (saved) {
    return (
      <div className="space-y-4">
        <PropertiesNav />
        <PageHeader title="Нова резервация" />
        <Card className="max-w-xl">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Check className="h-5 w-5 text-emerald-300" />{saved.mode === 'hold' ? 'Датите са задържани за 48 часа' : saved.kind === 'single' ? 'Резервацията е потвърдена' : 'Резервациите са потвърдени'}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {saved.kind === 'separate' ? saved.parts.map(part => (
              <div key={part.id} className="space-y-2">
                <p className="text-sm font-medium">{part.propertyName}</p>
                <pre className="whitespace-pre-wrap rounded-lg bg-muted/40 p-3 text-sm">{part.text}</pre>
                <div className="flex flex-wrap gap-2">
                  <Button onClick={() => copyPart(part)}>Копирай съобщението</Button>
                  <Link href={`/properties/reservations?focus=${part.id}`} className={buttonVariants({ variant: 'outline' })}>Към резервацията</Link>
                </div>
              </div>
            )) : (
              <div>
                <p className="mb-1 text-sm font-medium">{saved.kind === 'group' ? 'Съобщение за клиентката (с общ линк)' : 'Съобщение за госта'}</p>
                <pre className="whitespace-pre-wrap rounded-lg bg-muted/40 p-3 text-sm">{saved.text}</pre>
                {saved.kind === 'group' && saved.link && <p className="mt-2 break-all text-xs text-muted-foreground">Общ линк: {saved.link}. Може да го препраща на останалите, които ще плащат.</p>}
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              {saved.kind === 'group' && <Button onClick={copyGroup}>Копирай съобщение с общия линк</Button>}
              {saved.kind === 'single' && <Button onClick={() => copyPart(saved.parts[0])}>Копирай съобщение за госта</Button>}
              {saved.kind !== 'separate' && saved.parts[0] && <Link href={`/properties/reservations?focus=${saved.parts[0].id}`} className={buttonVariants({ variant: 'outline' })}>Към резервацията</Link>}
              {saved.kind === 'group' && <Link href="/properties/holds" className={buttonVariants({ variant: 'outline' })}>Към задържаните</Link>}
              <Button variant="outline" onClick={reset}>Нова резервация</Button>
            </div>
          </CardContent>
        </Card>
        <BookingRefreshCard kind="created" propertyName={saved.propertyName} checkIn={saved.checkIn} checkOut={saved.checkOut} at={saved.at} />
      </div>
    )
  }

  const inv = (k: string) => (errors[k] ? true : undefined)
  const err = (k: string) => (errors[k] ? <p role="alert" className="text-xs text-red-400">{errors[k]}</p> : null)
  const propItems = (props ?? []).map(p => ({ value: p.id, label: p.name }))

  return (
    <div className="space-y-4">
      <PropertiesNav />
      <PageHeader title="Нова резервация" description="Избери имот и дати, въведи госта и запази." />
      <form onSubmit={submit} noValidate className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-4">
          <Card className="overflow-visible">
            <CardHeader><CardTitle>Имот и дати</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <Field id="propertyId" label="Имот">
                {props === null ? <Skeleton className="h-8 w-full" /> : (
                  <Select value={propertyId || null} onValueChange={v => { setPropertyId(v ?? ''); setHasPet(false); clearError('propertyId') }} items={propItems}>
                    <SelectTrigger id="propertyId" aria-invalid={inv('propertyId')} className="w-full"><SelectValue placeholder="Избери имот" /></SelectTrigger>
                    <SelectContent>{propItems.map(p => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}</SelectContent>
                  </Select>
                )}
                {err('propertyId')}
              </Field>
              <div className="space-y-1.5">
                <Label>Дати</Label>
                <DateRangePicker arrival={checkIn} departure={checkOut} occupied={occupied} today={today} loading={occLoading}
                  onChange={(a, d) => { setCheckIn(a); setCheckOut(d); clearError('dates') }} />
                {err('dates')}
              </div>
              {shortStay && <p className="text-sm text-amber-300">Престоят е по-кратък от минималния за имота ({nights} {nights === 1 ? 'нощувка' : 'нощувки'} вместо {prop?.minStay}). Можеш да запазиш въпреки това.</p>}
            </CardContent>
          </Card>

          <Card className="overflow-visible">
            <CardHeader><CardTitle>Още апартаменти</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {extras.length === 0 && <p className="text-sm text-muted-foreground">Ако гостът взема няколко апартамента със същите дати, добави ги тук.</p>}
              {extras.map((e, idx) => {
                const options = (props ?? []).filter(x => x.id === e.propertyId || !takenIds.has(x.id)).map(x => ({ value: x.id, label: x.name }))
                const sugg = extraQuotes[e.key]
                return (
                  <div key={e.key} className="grid items-end gap-3 rounded-lg border border-primary/30 bg-muted/20 p-3 sm:grid-cols-[minmax(0,1fr)_5rem_5rem_8rem_auto]">
                    <div className="sm:col-span-full"><span className="rounded-full bg-primary/15 px-3 py-1 text-sm font-semibold">{e.propertyId ? nameOf(e.propertyId) : `Апартамент ${idx + 2}`}</span><span className="ml-2 text-xs text-muted-foreground">всичко в този блок е само за него</span></div>
                    <Field id={`xp-${e.key}`} label="Апартамент">
                      <Select value={e.propertyId || null} onValueChange={v => updateExtra(e.key, { propertyId: v ?? '' })} items={options}>
                        <SelectTrigger id={`xp-${e.key}`} className="w-full"><SelectValue placeholder="Избери апартамент" /></SelectTrigger>
                        <SelectContent>{options.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
                      </Select>
                    </Field>
                    <Field id={`xa-${e.key}`} label="Възрастни"><Input id={`xa-${e.key}`} type="number" inputMode="numeric" min={1} max={30} value={e.adults} onChange={ev => updateExtra(e.key, { adults: ev.target.value })} /></Field>
                    <Field id={`xc-${e.key}`} label="Деца"><Input id={`xc-${e.key}`} type="number" inputMode="numeric" min={0} max={30} value={e.children} onChange={ev => updateExtra(e.key, { children: ev.target.value })} /></Field>
                    <Field id={`xt-${e.key}`} label="Сума (€)" hint={e.touched ? 'Въведена ръчно. Изтрий я, за да се смята сама.' : sugg == null && e.propertyId && checkIn && checkOut ? 'Няма цена' : undefined}>
                      <Input id={`xt-${e.key}`} type="number" inputMode="decimal" min={0} step="0.01" value={e.touched ? e.total : sugg != null ? sugg.toFixed(2) : ''}
                        onChange={ev => updateExtra(e.key, { total: ev.target.value, touched: ev.target.value !== '' })} />
                    </Field>
                    <Button type="button" variant="outline" size="icon" aria-label="Махни апартамента" onClick={() => setExtras(list => list.filter(x => x.key !== e.key))}><Trash2 className="h-4 w-4" /></Button>
                    <div className="grid gap-3 sm:col-span-full sm:grid-cols-4">
                      <Field id={`xdc-${e.key}`} label="Намаление (€)"><Input id={`xdc-${e.key}`} type="number" inputMode="decimal" min={0} step="0.01" value={e.discount} onChange={ev => updateExtra(e.key, discountPatch(e.discount, ev.target.value, sugg != null, e.touched, e.total))} /></Field>
                      <Field id={`xtw-${e.key}`} label="Допълнителни кърпи"><Input id={`xtw-${e.key}`} type="number" inputMode="numeric" min={0} value={e.towels} onChange={ev => updateExtra(e.key, { towels: ev.target.value })} /></Field>
                      <Field id={`xsh-${e.key}`} label="Допълнителни чаршафи"><Input id={`xsh-${e.key}`} type="number" inputMode="numeric" min={0} value={e.sheets} onChange={ev => updateExtra(e.key, { sheets: ev.target.value })} /></Field>
                      {!onePayer && <Field id={`xd-${e.key}`} label="Капаро (€)"><Input id={`xd-${e.key}`} type="number" inputMode="decimal" min={0} value={e.deposit} onChange={ev => updateExtra(e.key, { deposit: ev.target.value })} /></Field>}
                      {!onePayer && <Field id={`xpd-${e.key}`} label="Платено (€)"><Input id={`xpd-${e.key}`} type="number" inputMode="decimal" min={0} step="0.01" value={e.paid} onChange={ev => updateExtra(e.key, { paid: ev.target.value })} /></Field>}
                    </div>
                    <div className="sm:col-span-full"><Field id={`xn-${e.key}`} label="Бележка за чистачката"><Input id={`xn-${e.key}`} maxLength={500} value={e.note} onChange={ev => updateExtra(e.key, { note: ev.target.value })} /></Field></div>
                    <div className="flex flex-wrap items-center gap-x-6 gap-y-2 sm:col-span-full">
                      <div className="flex items-center gap-2"><Switch id={`xk-${e.key}`} checked={e.cot} onCheckedChange={c => updateExtra(e.key, { cot: c })} /><Label htmlFor={`xk-${e.key}`}>Кошара</Label></div>
                      {petOk(e) && <div className="flex items-center gap-2"><Switch id={`xpt-${e.key}`} checked={e.pet} onCheckedChange={c => updateExtra(e.key, { pet: c })} /><Label htmlFor={`xpt-${e.key}`}>Домашен любимец</Label></div>}
                    </div>
                  </div>
                )
              })}
              {extras.length < MAX_EXTRAS && <Button type="button" variant="outline" onClick={addExtra}><Plus className="mr-1 h-4 w-4" />Добави апартамент</Button>}
              {extras.length > 0 && (
                <div className="flex items-start gap-3 rounded-lg border p-3">
                  <Switch id="onePayer" checked={onePayer} onCheckedChange={setOnePayer} />
                  <div className="space-y-0.5">
                    <Label htmlFor="onePayer">Плаща един човек за всички</Label>
                    <p className="text-xs text-muted-foreground">{onePayer
                      ? 'Един общ линк със сумата за всички апартаменти, общото капаро и банковата сметка. Клиентът може да го препраща. Основанието е 222 и 224.'
                      : 'Отделна резервация за всеки апартамент, със свое съобщение, капаро и линк. Така всеки плаща за своя.'}</p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Гост</CardTitle></CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              {extras.length > 0 && <p className="rounded-lg bg-muted/40 p-2 text-sm text-muted-foreground sm:col-span-2">Възрастни, деца, кърпи, кошара и бележка тук са за <b>{prop?.name ?? 'първия апартамент'}</b>. За всеки друг апартамент са в картата „Още апартаменти“.</p>}
              <Field id="guestName" label="Име">
                <Input id="guestName" value={guestName} onChange={e => { setGuestName(e.target.value); setPicked(false); clearError('guestName') }} aria-invalid={inv('guestName')} autoComplete="off" />
                {err('guestName')}
                <GuestSuggest hidden={picked} query={guestName} onPick={g => { setPicked(true); setGuestName(g.name); setGuestPhone(g.phone); clearError('guestName'); clearError('guestPhone') }} />
              </Field>
              <Field id="guestPhone" label="Телефон">
                <Input id="guestPhone" type="tel" inputMode="tel" value={guestPhone} onChange={e => { setGuestPhone(e.target.value); setPicked(false); clearError('guestPhone') }} aria-invalid={inv('guestPhone')} autoComplete="off" />
                {err('guestPhone')}
                <GuestSuggest hidden={picked} query={guestPhone} onPick={g => { setPicked(true); setGuestName(g.name); setGuestPhone(g.phone); clearError('guestName'); clearError('guestPhone') }} />
              </Field>
              <Field id="adults" label={`Възрастни${who}`}>
                <Input id="adults" type="number" inputMode="numeric" min={1} max={30} value={adults} onChange={e => { setAdults(e.target.value); clearError('adults') }} aria-invalid={inv('adults')} />
                {err('adults')}
              </Field>
              <Field id="children" label={`Деца${who}`}><Input id="children" type="number" inputMode="numeric" min={0} value={children} onChange={e => setChildren(e.target.value)} /></Field>
              <Field id="towels" label={`Допълнителни кърпи${who}`}><Input id="towels" type="number" inputMode="numeric" min={0} value={towels} onChange={e => setTowels(e.target.value)} /></Field>
              <Field id="sheets" label={`Допълнителни чаршафи${who}`}><Input id="sheets" type="number" inputMode="numeric" min={0} value={sheets} onChange={e => setSheets(e.target.value)} /></Field>
              <div className="flex items-center gap-3"><Switch id="cot" checked={cot} onCheckedChange={setCot} /><Label htmlFor="cot">{`Кошара${who}`}</Label></div>
              {petsAllowed && <div className="flex items-center gap-3"><Switch id="hasPet" checked={hasPet} onCheckedChange={setHasPet} /><Label htmlFor="hasPet">{`Домашен любимец${who}`}</Label></div>}
              <Field id="note" label={extras.length > 0 ? `Бележка за чистачката (${prop?.name ?? 'първия апартамент'})` : 'Бележка за чистачката'} wide><Input id="note" value={note} onChange={e => setNote(e.target.value)} maxLength={500} /></Field>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Цена и плащане</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field id="discount" label={`Намаление${who} (€)`}><Input id="discount" type="number" inputMode="decimal" min={0} step="0.01" value={discount} onChange={e => {
                  const p = discountPatch(discount, e.target.value, suggestion != null, totalTouched, total)
                  setDiscount(p.discount); setTotalTouched(p.touched); setTotal(p.total)
                }} /></Field>
                <Field id="deposit" label={extras.length > 0 ? (onePayer ? 'Капаро за всички апартаменти (€)' : `Капаро${who} (€)`) : 'Капаро (€)'}><Input id="deposit" type="number" inputMode="decimal" min={0} value={deposit} onChange={e => setDeposit(e.target.value)} /></Field>
                <Field id="total" label={`Обща сума${who} (€)`} hint={!totalTouched && suggestion ? suggestion.description : undefined}>
                  <Input id="total" type="number" inputMode="decimal" min={0} step="0.01" value={total} onChange={e => { setTotal(e.target.value); setTotalTouched(e.target.value !== '') }} />
                </Field>
                {!grouped && <Field id="paid" label={`Платено${who} (€)`}><Input id="paid" type="number" inputMode="decimal" min={0} step="0.01" value={paid} onChange={e => setPaid(e.target.value)} /></Field>}
              </div>
              {missingNights > 0 && <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2 text-sm text-amber-300">{missingRatesHint(missingNights)}</p>}
              <fieldset className="space-y-2">
                <legend className="mb-1 text-sm font-medium">Тип на резервацията</legend>
                <div role="radiogroup" aria-label="Тип на резервацията" className="grid gap-2 sm:grid-cols-2">
                  {MODES.map(m => (
                    <button key={m.value} type="button" role="radio" aria-checked={mode === m.value} onClick={() => setMode(m.value)}
                      className={cn('rounded-lg border p-3 text-left transition-colors', mode === m.value ? 'border-primary bg-primary/10' : 'hover:bg-muted')}>
                      <span className="block text-sm font-medium">{m.title}</span>
                      <span className="block text-xs text-muted-foreground">{m.hint}</span>
                    </button>
                  ))}
                </div>
              </fieldset>
            </CardContent>
          </Card>
        </div>

        <Card className="lg:sticky lg:top-4">
          <CardHeader><CardTitle>Резюме</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-sm">
            <dl className="space-y-1">
              <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Имот</dt><dd className="text-right">{prop?.name ?? '-'}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Дати</dt><dd className="text-right">{checkIn && checkOut ? `${formatBg(checkIn)} до ${formatBg(checkOut)}` : '-'}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Нощувки</dt><dd>{nights > 0 ? nights : '-'}{suggestion && suggestion.weekendNights > 0 ? ` (уикенд: ${suggestion.weekendNights})` : ''}</dd></div>
            </dl>
            {lines.length > 0 && (
              <ul className="space-y-1 border-t pt-2">
                {lines.map((l, i) => (
                  <li key={i} className="flex justify-between gap-3"><span className="text-muted-foreground">{l.label}</span><Money value={l.amount} className={l.negative ? 'text-emerald-300' : undefined} /></li>
                ))}
              </ul>
            )}
            {totalTouched && <p className="text-xs text-muted-foreground">Сумата е въведена ръчно.</p>}
            {missingNights > 0 && <p className="text-xs text-amber-300">{missingRatesHint(missingNights)}</p>}
            <div className="flex items-baseline justify-between border-t pt-2">
              <span className="font-medium">Общо</span>
              <Money value={totalNum} className="text-2xl font-semibold" />
            </div>
            {extras.length > 0 && (
              <div className="space-y-1 border-t pt-2">
                {extras.map(e => (
                  <div key={e.key} className="flex justify-between gap-3"><span className="text-muted-foreground">{e.propertyId ? nameOf(e.propertyId) : 'Апартамент'}</span><Money value={extraTotal(e)} /></div>
                ))}
                {[totalNum, ...extras.map(extraTotal)].every(v => v != null) && (
                  <div className="flex items-baseline justify-between pt-1"><span className="font-medium">Общо за всички</span><Money value={[totalNum, ...extras.map(extraTotal)].reduce<number>((a, v) => a + (v ?? 0), 0)} className="text-xl font-semibold" /></div>
                )}
              </div>
            )}
            {((paidNum != null && !grouped) || deposit !== '') && (
              <dl className="space-y-1">
                {deposit !== '' && <div className="flex justify-between"><dt className="text-muted-foreground">Капаро</dt><dd><Money value={numOrNull(deposit)} /></dd></div>}
                {paidNum != null && !grouped && <div className="flex justify-between"><dt className="text-muted-foreground">Платено</dt><dd><Money value={paidNum} /></dd></div>}
              </dl>
            )}
            {afterDeposit != null && <div className="flex justify-between"><span className="text-muted-foreground">Остава след капаро</span><Money value={afterDeposit} className="font-medium" /></div>}
            {remaining != null && <div className="flex justify-between"><span className="text-muted-foreground">{paidNum == null && depositNum != null ? 'Остава (докато капарото не е платено)' : 'Остава за плащане'}</span><Money value={remaining} className="font-medium" /></div>}
            <Button type="submit" size="lg" disabled={busy} className="w-full">{busy ? 'Запазвам...' : extras.length > 0 && onePayer ? (mode === 'hold' ? 'Запази групата' : 'Запази групата (потвърдена)') : mode === 'hold' ? 'Запази задържането' : 'Запази резервацията'}</Button>
          </CardContent>
        </Card>
      </form>
    </div>
  )
}

export default function NewReservationPage() {
  return <Suspense fallback={<Skeleton className="h-64 w-full" />}><Form /></Suspense>
}
