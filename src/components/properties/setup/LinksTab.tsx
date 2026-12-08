'use client'
import { useState } from 'react'
import { toast } from 'sonner'
import { Input } from '@/components/ui/input'
import { StatusBadge } from '@/components/properties/ui/StatusBadge'
import { channelHealth } from '@/lib/hub/setup-view'
import { CopyButton } from './CopyButton'
import { Field, FieldGroup, SaveBar, useDraft } from './fields'
import { sendJson, type Prop } from './shared'

const CH = [{ key: 'booking', name: 'Booking' }, { key: 'airbnb', name: 'Airbnb' }] as const
const HEALTH_LABEL = { ok: 'синхронизиран', stale: 'остаряла синхронизация', failing: 'проблем със синхронизацията', none: 'няма линк' }
const HEALTH_STATUS = { ok: 'confirmed', stale: 'hold', failing: 'problem', none: 'closed' }
const when = (iso: string) => new Date(iso).toLocaleString('bg-BG')

export function LinksTab({ p, origin, onSaved }: { p: Prop; origin: string; onSaved: () => void }) {
  const get = (c: 'booking' | 'airbnb') => p.channel_links?.find(l => l.channel === c)
  const { draft, set, dirty } = useDraft({ booking: get('booking')?.url ?? '', airbnb: get('airbnb')?.url ?? '' })
  const [saving, setSaving] = useState(false)
  const now = new Date()

  async function save() {
    setSaving(true)
    const err = await sendJson(`/api/hub/properties/${p.id}/links`, 'PUT', { booking: draft.booking, airbnb: draft.airbnb })
    setSaving(false)
    if (err) { toast.error(err); return }
    toast.success('Линковете са запазени')
    onSaved()
  }

  return (
    <div className="space-y-4">
      <FieldGroup title="Линкове, от които теглим (Booking и Airbnb)" hint="Тук поставяш iCal линка, който дава платформата. Празно поле изтрива линка.">
        {CH.map(c => {
          const cl = get(c.key)
          const h = channelHealth(cl, now)
          return (
            <Field key={c.key} id={`link-${c.key}`} label={`${c.name} (iCal експорт)`} wide>
              <Input id={`link-${c.key}`} placeholder="https://..." value={draft[c.key]} onChange={e => set({ [c.key]: e.target.value })} />
              {cl && (
                <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
                  <StatusBadge status={HEALTH_STATUS[h]} label={HEALTH_LABEL[h]} />
                  <span className={cl.fail_count ? 'text-red-400' : 'text-muted-foreground'}>
                    {cl.fail_count
                      ? `грешка (${cl.fail_count}): ${cl.last_error ?? 'неизвестна'}${cl.last_ok_at ? ` · последно успешно: ${when(cl.last_ok_at)}` : ''}`
                      : `последно успешно: ${cl.last_ok_at ? when(cl.last_ok_at) : 'още не'}`}
                  </span>
                </div>
              )}
            </Field>
          )
        })}
      </FieldGroup>
      <SaveBar dirty={dirty} saving={saving} onSave={save} label="Запази линковете" />

      <fieldset className="space-y-3 rounded-xl border border-amber-500/30 bg-amber-500/5 p-4">
        <legend className="px-1 text-sm font-semibold">Линкове, които даваме на платформите</legend>
        <p className="text-sm text-amber-300">Не ги слагай в Booking/Airbnb, докато не си минал Етап 2 от плана за тест.</p>
        <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
          <li>Копирай линка за платформата отдолу.</li>
          <li>В Booking или Airbnb отвори календара на обявата и избери импорт на календар (iCal).</li>
          <li>Поставяш линка и запазваш. Платформата сама го опреснява през няколко часа.</li>
        </ol>
        {CH.map(c => {
          const url = `${origin}/api/hub-ical/${p.ical_key}/${c.key}`
          return (
            <div key={c.key} className="flex flex-wrap items-center gap-2 text-sm">
              <span className="font-medium">В {c.name} (импорт):</span>
              <span className="min-w-0 flex-1 break-all text-xs text-muted-foreground">{url}</span>
              <CopyButton text={url} />
            </div>
          )
        })}
      </fieldset>
    </div>
  )
}
