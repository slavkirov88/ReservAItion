'use client'
import { useState } from 'react'

/** Ред „етикет: стойност“ с бутон за копиране (IBAN, код за плащане). */
export function CopyField({ label, value }: { label: string; value: string }) {
  const [done, setDone] = useState(false)
  async function copy() {
    try { await navigator.clipboard.writeText(value); setDone(true); setTimeout(() => setDone(false), 1800) } catch { /* без права за клипборд */ }
  }
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/20 px-3 py-2">
      <div className="min-w-0">
        <div className="text-xs text-zinc-400">{label}</div>
        <div className="break-all font-mono text-[15px] text-zinc-100">{value}</div>
      </div>
      <button type="button" onClick={copy} className="shrink-0 rounded-full border border-white/20 px-3 py-1 text-xs text-zinc-200">{done ? 'Копирано' : 'Копирай'}</button>
    </div>
  )
}
