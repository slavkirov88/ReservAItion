'use client'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { parseNumField } from '@/lib/hub/setup-view'
import { paymentCodeOf } from '@/lib/hub/payment-code'
import { Field, FieldGroup, SaveBar, UnitInput, useDraft } from './fields'
import { sendJson, type Prop } from './shared'
import { OwnerPicker, type PickedOwner } from './OwnerPicker'

const s = (v: number | string | null | undefined) => (v == null ? '' : String(v))
const ACCOUNTS = [{ value: 'main', label: 'Основна сметка' }, { value: 'alt', label: 'Втора сметка' }]

export function DataTab({ p, onSaved, groups = [] }: { p: Prop; onSaved: () => void; groups?: string[] }) {
  const { draft, set, dirty } = useDraft({
    city: s(p.city), building: s(p.building), capacityGuests: s(p.capacityGuests),
    minStay: s(p.minStay), managementFeePct: s(p.managementFeePct), bookingCommissionPct: s(p.bookingCommissionPct), propertyNotes: s(p.propertyNotes),
    estiEnabled: p.estiEnabled, estiFloor: s(p.estiFloor), estiRoom: s(p.estiRoom), estiUin: s(p.estiUin),
    depositAccount: p.depositAccount ?? 'main', paymentCode: s(p.paymentCode), groupLabel: s(p.group_label),
  })
  const [saving, setSaving] = useState(false)
  const [owner, setOwner] = useState<PickedOwner | null>(p.owner ?? null)
  const ownerDirty = (owner?.id ?? null) !== (p.ownerId ?? null)
  const [cities, setCities] = useState<string[]>([])
  useEffect(() => {
    fetch('/api/hub/places').then(r => (r.ok ? r.json() : { cities: [] })).then((d: { cities: { label: string }[] }) => setCities(d.cities.map(c => c.label))).catch(() => {})
  }, [])

  async function save() {
    setSaving(true)
    const err = await sendJson(`/api/hub/properties/${p.id}`, 'PATCH', {
      ownerId: owner?.id ?? null, city: draft.city, building: draft.building,
      capacityGuests: parseNumField(draft.capacityGuests), minStay: parseNumField(draft.minStay),
      managementFeePct: parseNumField(draft.managementFeePct), bookingCommissionPct: parseNumField(draft.bookingCommissionPct), propertyNotes: draft.propertyNotes,
      estiEnabled: draft.estiEnabled, estiFloor: draft.estiFloor, estiRoom: draft.estiRoom, estiUin: draft.estiUin,
      depositAccount: draft.depositAccount, paymentCode: draft.paymentCode, groupLabel: draft.groupLabel,
    })
    setSaving(false)
    if (err) { toast.error(err); return }
    toast.success('Данните са запазени')
    onSaved()
  }

  return (
    <div className="space-y-4">
      <FieldGroup title="Собственик и управление">
        <Field id="owner" label="Собственик" hint="От CRM-а или нов. Който е избран, става Подписал." wide><OwnerPicker picked={owner} onChange={setOwner} /></Field>
        <Field id="managementFeePct" label="Процент на управителя" hint="Върху чистия приход.">
          <UnitInput id="managementFeePct" unit="%" type="number" min={0} max={100} step="0.01" value={draft.managementFeePct} onChange={v => set({ managementFeePct: v })} />
        </Field>
        <Field id="bookingCommissionPct" label="Комисионна на Booking" hint="Смята се сама от сумата на Booking резервациите. Празно = 18 %.">
          <UnitInput id="bookingCommissionPct" unit="%" type="number" min={0} max={100} step="0.01" placeholder="18" value={draft.bookingCommissionPct} onChange={v => set({ bookingCommissionPct: v })} />
        </Field>
        <Field id="depositAccount" label="Сметка за капаро" hint="Коя сметка от Профила да получи гостът в съобщението за капаро.">
          <Select value={draft.depositAccount} onValueChange={v => set({ depositAccount: v === 'alt' ? 'alt' : 'main' })} items={ACCOUNTS}>
            <SelectTrigger id="depositAccount" className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>{ACCOUNTS.map(a => <SelectItem key={a.value} value={a.value}>{a.label}</SelectItem>)}</SelectContent>
          </Select>
        </Field>
        <Field id="paymentCode" label="Код за плащане" hint={`Номерът, който гостът пише в основанието на превода. Празно = „${paymentCodeOf(p.name)}“ (от името).`}>
          <Input id="paymentCode" maxLength={40} placeholder={paymentCodeOf(p.name)} value={draft.paymentCode} onChange={e => set({ paymentCode: e.target.value })} />
        </Field>
      </FieldGroup>
      <FieldGroup title="Къде е и колко побира">
        <Field id="city" label="Град"><Input id="city" list="city-options" maxLength={100} value={draft.city} onChange={e => set({ city: e.target.value })} />
          <datalist id="city-options">{cities.map(c => <option key={c} value={c} />)}</datalist></Field>
        <Field id="capacityGuests" label="Колко души побира">
          <UnitInput id="capacityGuests" unit="гости" type="number" min={1} max={100} step={1} value={draft.capacityGuests} onChange={v => set({ capacityGuests: v })} />
        </Field>
        <Field id="groupLabel" label="Група" hint="Комплекс или сграда, в която е. Имотите с една и съща група се избират заедно при копиране.">
          <Input id="groupLabel" list="group-options" maxLength={100} value={draft.groupLabel} onChange={e => set({ groupLabel: e.target.value })} />
          <datalist id="group-options">{groups.map(g => <option key={g} value={g} />)}</datalist>
        </Field>
        <Field id="building" label="Сграда или адрес" hint="Име на хотел, номер на улица." wide><Input id="building" maxLength={200} value={draft.building} onChange={e => set({ building: e.target.value })} /></Field>
        <Field id="minStay" label="Минимален престой">
          <UnitInput id="minStay" unit="нощ" type="number" min={1} step={1} value={draft.minStay} onChange={v => set({ minStay: v })} />
        </Field>
      </FieldGroup>
      <FieldGroup title="ЕСТИ регистрация" hint="Гостите попълват данните си на страницата за госта. Кодът за вратата се показва след това.">
        <div className="flex items-center gap-3 sm:col-span-2">
          <Switch id="estiEnabled" checked={draft.estiEnabled} onCheckedChange={c => set({ estiEnabled: c })} />
          <Label htmlFor="estiEnabled">Гостите се регистрират в ЕСТИ</Label>
        </div>
        {draft.estiEnabled && (
          <>
            <Field id="estiUin" label="УИН в ЕСТИ" hint="Уникален идентификатор на мястото за настаняване, напр. ПИ-0ДУ-А1Ч-А0." wide><Input id="estiUin" maxLength={40} value={draft.estiUin} onChange={e => set({ estiUin: e.target.value })} /></Field>
            <Field id="estiRoom" label="Стая/апартамент" hint="Както е в ЕСТИ."><Input id="estiRoom" maxLength={10} value={draft.estiRoom} onChange={e => set({ estiRoom: e.target.value })} /></Field>
            <Field id="estiFloor" label="Етаж" hint="По избор."><Input id="estiFloor" maxLength={10} value={draft.estiFloor} onChange={e => set({ estiFloor: e.target.value })} /></Field>
          </>
        )}
      </FieldGroup>
      <FieldGroup title="Бележки">
        <Field id="propertyNotes" label="Бележки за имота" hint="Wi-Fi, уреди, правила." wide>
          <Textarea id="propertyNotes" maxLength={5000} rows={5} value={draft.propertyNotes} onChange={e => set({ propertyNotes: e.target.value })} />
        </Field>
      </FieldGroup>
      <SaveBar dirty={dirty || ownerDirty} saving={saving} onSave={save} label="Запази данните" />
    </div>
  )
}
