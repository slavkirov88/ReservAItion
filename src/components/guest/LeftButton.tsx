'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { guestText } from '@/lib/hub/guest-i18n'
import type { GuestLang } from '@/lib/hub/guest-page-view'

/** В деня на напускане: един голям бутон. След натискане чистачката вижда, че стаята е свободна. */
export function LeftButton({ token, lang, done }: { token: string; lang: GuestLang; done: boolean }) {
  const t = guestText(lang)
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)

  if (done) {
    return (
      <section className="rounded-2xl border border-emerald-400/30 bg-emerald-400/10 p-5 text-center">
        <p className="text-lg font-semibold text-emerald-200">{t.leftDone}</p>
      </section>
    )
  }
  async function press() {
    setBusy(true); setError(false)
    try {
      const r = await fetch(`/api/g/${encodeURIComponent(token)}/left`, { method: 'POST' })
      if (r.ok) router.refresh(); else setError(true)
    } catch { setError(true) } finally { setBusy(false) }
  }
  return (
    <section className="space-y-3 rounded-2xl border border-amber-200/30 bg-amber-200/10 p-5 text-center">
      <p className="font-semibold text-zinc-100">{t.leftTitle}</p>
      <p className="text-sm text-zinc-300">{t.leftHint}</p>
      <button type="button" onClick={press} disabled={busy} className="w-full rounded-xl bg-amber-200 px-4 py-4 text-lg font-semibold text-zinc-900 disabled:opacity-60">
        {t.leftButton}
      </button>
      {error && <p role="alert" className="text-sm text-red-300">{t.midError}</p>}
    </section>
  )
}
