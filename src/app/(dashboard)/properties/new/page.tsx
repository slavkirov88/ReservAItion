'use client'
import { Suspense, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { toast } from 'sonner'
import { Check } from 'lucide-react'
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
import { appendGuestLink, buildGuestMessage } from '@/lib/hub/guest-message'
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
  { value: 'hold', title: 'Запитване (задържане 24 ч)', hint: 'Датите се пазят 24 часа, докато гостът плати капаро.' },
  { value: 'confirmed', title: 'Потвърдена', hint: 'Резервацията е сигурна веднага, датите са блокирани.' },
]

type Saved = { id: string; text: string; mode: Mode; propertyName: string; checkIn: string; checkOut: string; at: string }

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
      setSeasons(((d?.seasons ?? []) as { id: string; name: string; startDate: string; endDate: string }[])
        .map(s => ({ id: s.id, name: s.name, start: s.startDate, end: s.endDate })))
    }).catch(() => {})
  }, [])

  const prop = props?.find(p => p.id === propertyId)
  const petsAllowed = prop?.petsAllowed === true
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
  const missingNights = quote && !quote.ok && quote.reason === 'missing' ? quote.missingNights : 0
  useEffect(() => {
    if (!totalTouched) setTotal(suggestion ? suggestion.total.toFixed(2) : '')
  }, [suggestion, totalTouched])
  const nights = checkIn && checkOut ? nightsBetween(checkIn, checkOut) : 0
  const shortStay = prop?.minStay != null && nights > 0 && nights < prop.minStay
  const totalNum = numOrNull(total)
  const paidNum = numOrNull(paid)
  const remaining = remainingAmount(totalNum, paidNum)
  const depositNum = deposit !== '' ? numOrNull(deposit) : null
  const afterDeposit = paidNum == null ? remainingAmount(totalNum, depositNum) : null
  const lines = suggestion && !totalTouched ? summaryLines(suggestion.lines) : []

  function clearError(k: string) { setErrors(e => { if (!(k in e)) return e; const n = { ...e }; delete n[k]; return n }) }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy) return
    const errs = validateNewReservation({ propertyId, checkIn, checkOut, guestName, guestPhone, adults: int(adults) })
    setErrors(errs)
    if (Object.keys(errs).length > 0) { toast.error('Провери маркираните полета'); return }
    setBusy(true)
    try {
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
      setSaved({ id: String(d.id), text, mode, propertyName: prop?.name ?? 'Имот', checkIn, checkOut, at: new Date().toISOString() })
    } catch { toast.error('Неуспешна заявка') } finally { setBusy(false) }
  }

  function reset() {
    setSaved(null); setErrors({}); setCheckIn(''); setCheckOut(''); setGuestName(''); setGuestPhone('')
    setAdults('2'); setChildren('0'); setTowels('0'); setSheets('0'); setCot(false); setHasPet(false); setNote('')
    setDiscount(''); setDeposit(''); setTotal(''); setPaid(''); setTotalTouched(false); setMode('hold')
    setFormKey(k => k + 1)
  }

  async function copy() {
    if (!saved) return
    const link = await fetchGuestLink(saved.id)
    if (await copyText(appendGuestLink(saved.text, link))) toast.success(link ? 'Съобщението с линк за госта е копирано' : 'Съобщението е копирано (без линк за госта)'); else toast.error('Не успях да копирам')
  }

  if (saved) {
    return (
      <div className="space-y-4">
        <PropertiesNav />
        <PageHeader title="Нова резервация" />
        <Card className="max-w-xl">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Check className="h-5 w-5 text-emerald-300" />{saved.mode === 'hold' ? 'Датите са задържани за 24 часа' : 'Резервацията е потвърдена'}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <p className="mb-1 text-sm font-medium">Съобщение за госта</p>
              <pre className="whitespace-pre-wrap rounded-lg bg-muted/40 p-3 text-sm">{saved.text}</pre>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button onClick={copy}>Копирай съобщение за госта</Button>
              <Link href={`/properties/reservations?focus=${saved.id}`} className={buttonVariants({ variant: 'outline' })}>Към резервацията</Link>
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

          <Card>
            <CardHeader><CardTitle>Гост</CardTitle></CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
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
              <Field id="adults" label="Възрастни">
                <Input id="adults" type="number" inputMode="numeric" min={1} max={30} value={adults} onChange={e => { setAdults(e.target.value); clearError('adults') }} aria-invalid={inv('adults')} />
                {err('adults')}
              </Field>
              <Field id="children" label="Деца"><Input id="children" type="number" inputMode="numeric" min={0} value={children} onChange={e => setChildren(e.target.value)} /></Field>
              <Field id="towels" label="Допълнителни кърпи"><Input id="towels" type="number" inputMode="numeric" min={0} value={towels} onChange={e => setTowels(e.target.value)} /></Field>
              <Field id="sheets" label="Допълнителни чаршафи"><Input id="sheets" type="number" inputMode="numeric" min={0} value={sheets} onChange={e => setSheets(e.target.value)} /></Field>
              <div className="flex items-center gap-3"><Switch id="cot" checked={cot} onCheckedChange={setCot} /><Label htmlFor="cot">Кошара</Label></div>
              {petsAllowed && <div className="flex items-center gap-3"><Switch id="hasPet" checked={hasPet} onCheckedChange={setHasPet} /><Label htmlFor="hasPet">Домашен любимец</Label></div>}
              <Field id="note" label="Бележка за чистачката" wide><Input id="note" value={note} onChange={e => setNote(e.target.value)} maxLength={500} /></Field>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Цена и плащане</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field id="discount" label="Намаление (€)"><Input id="discount" type="number" inputMode="decimal" min={0} step="0.01" value={discount} onChange={e => setDiscount(e.target.value)} /></Field>
                <Field id="deposit" label="Капаро (€)"><Input id="deposit" type="number" inputMode="decimal" min={0} value={deposit} onChange={e => setDeposit(e.target.value)} /></Field>
                <Field id="total" label="Обща сума (€)" hint={!totalTouched && suggestion ? suggestion.description : undefined}>
                  <Input id="total" type="number" inputMode="decimal" min={0} step="0.01" value={total} onChange={e => { setTotal(e.target.value); setTotalTouched(e.target.value !== '') }} />
                </Field>
                <Field id="paid" label="Платено (€)"><Input id="paid" type="number" inputMode="decimal" min={0} step="0.01" value={paid} onChange={e => setPaid(e.target.value)} /></Field>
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
            {(paidNum != null || deposit !== '') && (
              <dl className="space-y-1">
                {deposit !== '' && <div className="flex justify-between"><dt className="text-muted-foreground">Капаро</dt><dd><Money value={numOrNull(deposit)} /></dd></div>}
                {paidNum != null && <div className="flex justify-between"><dt className="text-muted-foreground">Платено</dt><dd><Money value={paidNum} /></dd></div>}
              </dl>
            )}
            {afterDeposit != null && <div className="flex justify-between"><span className="text-muted-foreground">Остава след капаро</span><Money value={afterDeposit} className="font-medium" /></div>}
            {remaining != null && <div className="flex justify-between"><span className="text-muted-foreground">{paidNum == null && depositNum != null ? 'Остава (докато капарото не е платено)' : 'Остава за плащане'}</span><Money value={remaining} className="font-medium" /></div>}
            <Button type="submit" size="lg" disabled={busy} className="w-full">{busy ? 'Запазвам...' : mode === 'hold' ? 'Запази задържането' : 'Запази резервацията'}</Button>
          </CardContent>
        </Card>
      </form>
    </div>
  )
}

export default function NewReservationPage() {
  return <Suspense fallback={<Skeleton className="h-64 w-full" />}><Form /></Suspense>
}
