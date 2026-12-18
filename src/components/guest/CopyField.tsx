'use client'
import { useState } from 'react'

async function writeClipboard(value: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(value); return true } catch { /* пробваме старият начин */ }
  try {
    const ta = document.createElement('textarea')
    ta.value = value; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0'
    document.body.appendChild(ta); ta.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(ta)
    return ok
  } catch { return false }
}

/** Ред „етикет: стойност“ (IBAN, код за плащане): целият ред е бутон, докосване копира. */
export function CopyField({ label, value, copyLabel = 'Копирай', doneLabel = 'Копирано' }: {
  label: string; value: string; copyLabel?: string; doneLabel?: string
}) {
  const [done, setDone] = useState(false)
  async function copy() {
    if (await writeClipboard(value)) { setDone(true); setTimeout(() => setDone(false), 1800) }
  }
  return (
    <button type="button" onClick={copy} aria-label={`${copyLabel}: ${label}`}
      className="flex w-full items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/20 px-3 py-2 text-left active:bg-black/40">
      <span className="min-w-0">
        <span className="block text-xs text-zinc-400">{label}</span>
        <span className="block break-all font-mono text-[15px] text-zinc-100">{value}</span>
      </span>
      <span className="shrink-0 rounded-full border border-white/20 px-3 py-1 text-xs text-zinc-200">{done ? doneLabel : copyLabel}</span>
    </button>
  )
}
