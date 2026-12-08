'use client'
import { useState } from 'react'
import { toast } from 'sonner'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { buildSeasonRates, parseNumField, seasonsMissingRate } from '@/lib/hub/setup-view'
import { Field, FieldGroup, SaveBar, UnitInput, useDraft } from './fields'
import { dmy, sendJson, type Prop, type Season } from './shared'

const s = (v: number | string | null | undefined) => (v == null ? '' : String(v))
const MODES = [{ value: 'stay', label: 'на престой' }, { value: 'night', label: 'на нощ' }]

export function PricesTab({ p, seasons, onSaved }: { p: Prop; seasons: Season[]; onSaved: () => void }) {
  const initialRates: Record<string, { nightly: string; weekend: string }> = {}
  for (const sea of seasons) {
    const r = p.seasonRates.find(x => x.seasonId === sea.id)
    initialRates[sea.id] = { nightly: s(r?.nightlyRate), weekend: s(r?.weekendRate) }
  }
  const { draft, set, dirty } = useDraft({
    nightlyRate: s(p.nightlyRate), weekendRate: s(p.weekendRate), cleaningFee: s(p.cleaningFee),
    petsAllowed: p.petsAllowed, petFee: s(p.petFee), petFeeMode: p.petFeeMode as string, rates: initialRates,
  })
  const [saving, setSaving] = useState(false)

  const missing = seasonsMissingRate(seasons, p.seasonRates)
  const setRate = (id: string, patch: Partial<{ nightly: string; weekend: string }>) =>
    set({ rates: { ...draft.rates, [id]: { ...(draft.rates[id] ?? { nightly: '', weekend: '' }), ...patch } } })

  async function save() {
    const built = buildSeasonRates(seasons, draft.rates)
    if (!built.ok) { toast.error(built.error); return }
    setSaving(true)
    let err = await sendJson(`/api/hub/properties/${p.id}`, 'PATCH', {
      nightlyRate: parseNumField(draft.nightlyRate), weekendRate: parseNumField(draft.weekendRate), cleaningFee: parseNumField(draft.cleaningFee),
      petsAllowed: draft.petsAllowed, petFee: parseNumField(draft.petFee), petFeeMode: draft.petFeeMode === 'night' ? 'night' : 'stay',
    })
    if (!err && (seasons.length > 0 || p.seasonRates.length > 0)) err = await sendJson(`/api/hub/properties/${p.id}/season-rates`, 'PUT', { rates: built.rates })
    setSaving(false)
    if (err) { toast.error(err); onSaved(); return }
    toast.success('Цените са запазени')
    onSaved()
  }

  return (
    <div className="space-y-4">
      <FieldGroup title="Основни цени" hint="Нощите извън сезон ползват основната нощна цена.">
        <Field id="nightlyRate" label="Нощна цена"><UnitInput id="nightlyRate" unit="€" type="number" min={0} step="0.01" value={draft.nightlyRate} onChange={v => set({ nightlyRate: v })} /></Field>
        <Field id="weekendRate" label="Цена за уикенд" hint="Петък и събота."><UnitInput id="weekendRate" unit="€" type="number" min={0} step="0.01" value={draft.weekendRate} onChange={v => set({ weekendRate: v })} /></Field>
        <Field id="cleaningFee" label="Такса за почистване към госта" hint="По желание. Ако е празна, не се добавя към сумата.">
          <UnitInput id="cleaningFee" unit="€" type="number" min={0} step="0.01" value={draft.cleaningFee} onChange={v => set({ cleaningFee: v })} />
        </Field>
      </FieldGroup>

      <FieldGroup title="Домашни любимци">
        <div className="flex items-center gap-3 sm:col-span-2">
          <Switch id="petsAllowed" checked={draft.petsAllowed} onCheckedChange={c => set({ petsAllowed: c })} />
          <Label htmlFor="petsAllowed">Приема домашни любимци</Label>
        </div>
        <Field id="petFee" label="Такса за куче"><UnitInput id="petFee" unit="€" type="number" min={0} step="0.01" value={draft.petFee} onChange={v => set({ petFee: v })} /></Field>
        <Field id="petFeeMode" label="Таксата е">
          <Select value={draft.petFeeMode} onValueChange={v => set({ petFeeMode: v ?? 'stay' })} items={MODES}>
            <SelectTrigger id="petFeeMode" className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>{MODES.map(m => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}</SelectContent>
          </Select>
        </Field>
      </FieldGroup>

      <fieldset className="space-y-3 rounded-xl border p-4">
        <legend className="px-1 text-sm font-semibold">Цени по сезони</legend>
        {seasons.length === 0 ? (
          <p className="text-sm text-muted-foreground">Още няма сезони. Добави ги от страницата „Имоти и настройки“, после ще зададеш цена тук.</p>
        ) : (
          <>
            {missing.length > 0 && (
              <p className="rounded-lg bg-amber-500/10 px-3 py-2 text-sm text-amber-300">
                Няма цена за: {missing.map(m => m.name).join(', ')}. Докато е празно, важи основната нощна цена.
              </p>
            )}
            <Table>
              <TableHeader>
                <TableRow><TableHead>Сезон</TableHead><TableHead>Дати</TableHead><TableHead>Нощна цена</TableHead><TableHead>Уикенд</TableHead></TableRow>
              </TableHeader>
              <TableBody>
                {seasons.map(sea => {
                  const v = draft.rates[sea.id] ?? { nightly: '', weekend: '' }
                  return (
                    <TableRow key={sea.id}>
                      <TableCell className="font-medium">{sea.name}</TableCell>
                      <TableCell className="text-muted-foreground">{dmy(sea.startDate)} - {dmy(sea.endDate)}</TableCell>
                      <TableCell><UnitInput id={`sr-n-${sea.id}`} aria-label={`${sea.name}: нощна цена`} unit="€" type="number" min={0} step="0.01" className="min-w-24" value={v.nightly} onChange={x => setRate(sea.id, { nightly: x })} /></TableCell>
                      <TableCell><UnitInput id={`sr-w-${sea.id}`} aria-label={`${sea.name}: цена за уикенд`} unit="€" type="number" min={0} step="0.01" className="min-w-24" value={v.weekend} onChange={x => setRate(sea.id, { weekend: x })} /></TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
            <p className="text-xs text-muted-foreground">Празен ред маха цената за сезона.</p>
          </>
        )}
      </fieldset>

      <SaveBar dirty={dirty} saving={saving} onSave={save} label="Запази цените" />
    </div>
  )
}
