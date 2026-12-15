'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'

/** Чистачката натиска, когато имотът е изчистен и готов за настаняване. Управителят получава известие. */
export function CleanedButton({ token, stayId }: { token: string; stayId: string }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)

  async function press() {
    if (!window.confirm('Имотът изчистен ли е и готов за настаняване?')) return
    setBusy(true); setError(false)
    try {
      const r = await fetch(`/api/v/${encodeURIComponent(token)}/cleaned`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ stayId }),
      })
      if (r.ok) router.refresh(); else setError(true)
    } catch { setError(true) } finally { setBusy(false) }
  }
  return (
    <div className="space-y-1">
      <button type="button" onClick={press} disabled={busy} className="w-full rounded-xl bg-green-600 px-4 py-4 text-lg font-bold text-white disabled:opacity-60">
        {busy ? 'Изпращам...' : 'Изчистено · готов за настаняване'}
      </button>
      {error && <p role="alert" className="text-center text-sm font-medium text-red-600">Не успя. Опитай пак.</p>}
    </div>
  )
}
