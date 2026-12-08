'use client'
import { useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

/** Чернова на форма: dirty = различава се от записаното; нулира се, когато записаното се промени. */
export function useDraft<T extends object>(initial: T) {
  const key = JSON.stringify(initial)
  const [draft, setDraft] = useState<T>(initial)
  const [seenKey, setSeenKey] = useState(key)
  if (seenKey !== key) { setSeenKey(key); setDraft(initial) }
  const dirty = JSON.stringify(draft) !== key
  return { draft, set: (patch: Partial<T>) => setDraft(d => ({ ...d, ...patch })), dirty }
}

export function FieldGroup({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <fieldset className="space-y-3 rounded-xl border p-4">
      <legend className="px-1 text-sm font-semibold">{title}</legend>
      {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </fieldset>
  )
}

export function Field({ id, label, hint, wide, children }: { id: string; label: string; hint?: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={wide ? 'space-y-1.5 sm:col-span-2' : 'space-y-1.5'}>
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  )
}

/** Поле със стойност и единица до него. */
export function UnitInput({ id, unit, value, onChange, ...rest }: {
  id: string; unit: string; value: string; onChange: (v: string) => void
} & Omit<React.ComponentProps<'input'>, 'value' | 'onChange' | 'id'>) {
  return (
    <div className="flex items-center gap-2">
      <Input id={id} inputMode="decimal" value={value} onChange={e => onChange(e.target.value)} {...rest} />
      <span className="w-8 shrink-0 text-sm text-muted-foreground">{unit}</span>
    </div>
  )
}

export function SaveBar({ dirty, saving, onSave, label }: { dirty: boolean; saving: boolean; onSave: () => void; label: string }) {
  return (
    <div className="sticky bottom-0 -mx-1 flex flex-wrap items-center justify-end gap-3 border-t bg-background/95 px-1 py-3 backdrop-blur">
      {dirty && <span className="text-sm text-amber-300">Има незапазени промени</span>}
      <Button type="button" disabled={saving || !dirty} onClick={onSave}>{saving ? 'Запазвам...' : label}</Button>
    </div>
  )
}
