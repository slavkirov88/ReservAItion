'use client'

/** Отваря прозореца за печат; там се избира „Запази като PDF“. */
export function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()}
      className="rounded-full border border-white/20 px-4 py-2 text-sm text-zinc-200 hover:bg-white/5 print:hidden">
      Запази като PDF
    </button>
  )
}
