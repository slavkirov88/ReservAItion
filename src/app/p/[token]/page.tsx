import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { serviceDb } from '@/lib/hub/db'
import { isGuestToken } from '@/lib/hub/guest-token'
import { formatEur } from '@/lib/hub/status'
import { pickDepositAccount } from '@/lib/hub/bank-account'
import { firstNameOf } from '@/lib/hub/first-name'
import { buildGroupView, type GroupItemRow } from '@/lib/hub/group-page'
import { CopyField } from '@/components/guest/CopyField'

// Публична страница за групова резервация: токенът в адреса е единственото удостоверяване.
// Показва само апартаменти, дати, суми и банкови данни. Без телефони, имейли и бележки.
export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Вашата резервация', robots: { index: false, follow: false }, referrer: 'no-referrer' }

const dmy = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}`
const num = (v: unknown) => (v == null ? null : Number(v))

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-amber-200/80">{title}</h2>
      <div className="space-y-3 text-[15px] leading-relaxed text-zinc-200">{children}</div>
    </section>
  )
}
const Row = ({ label, value, strong }: { label: string; value: string; strong?: boolean }) => (
  <div className="flex items-baseline justify-between gap-4"><span className="text-zinc-400">{label}</span><span className={`text-right ${strong ? 'text-lg font-semibold text-amber-200' : 'font-medium text-zinc-100'}`}>{value}</span></div>
)

export default async function GroupPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  if (!isGuestToken(token)) notFound()
  const db = serviceDb()
  const { data: g } = await db.from('reservation_groups').select('id, tenant_id, guest_name, deposit_amount, deposit_account, payment_code').eq('token', token).maybeSingle()
  if (!g) notFound()
  const tenantId = String(g.tenant_id)

  const { data: rs } = await db.from('reservations')
    .select('status, check_in_date, check_out_date, total_amount, paid_amount, hold_expires_at, properties(name)')
    .eq('group_id', g.id).eq('tenant_id', tenantId).order('check_in_date')
  const rows: GroupItemRow[] = (rs ?? []).map(r => {
    const p = r.properties as { name?: string } | { name?: string }[] | null
    const name = Array.isArray(p) ? p[0]?.name : p?.name
    return {
      propertyName: String(name ?? 'Апартамент'), checkIn: String(r.check_in_date).slice(0, 10), checkOut: String(r.check_out_date ?? r.check_in_date).slice(0, 10),
      status: String(r.status), total: num(r.total_amount), paid: num(r.paid_amount), holdExpiresAt: r.hold_expires_at ? String(r.hold_expires_at) : null,
    }
  })
  const view = buildGroupView(rows, num(g.deposit_amount))
  const name = firstNameOf(String(g.guest_name ?? ''))

  const shell = (children: React.ReactNode) => <main className="mx-auto min-h-screen max-w-xl space-y-4 px-4 py-8 text-zinc-100">{children}</main>

  if (view.state === 'closed') {
    return shell(<Section title="Резервацията не е активна"><p>Тази резервация е освободена или отказана. Ако имате въпроси, пишете ни.</p></Section>)
  }

  const { data: t } = await db.from('tenants')
    .select('business_name, bank_iban, bank_name, company_name, alt_bank_iban, alt_bank_name, alt_company_name').eq('id', tenantId).maybeSingle()
  const account = t ? pickDepositAccount({
    business_name: String(t.business_name ?? ''), bank_iban: t.bank_iban, bank_name: t.bank_name, company_name: t.company_name,
    alt_bank_iban: t.alt_bank_iban, alt_bank_name: t.alt_bank_name, alt_company_name: t.alt_company_name,
  }, g.deposit_account === 'alt' ? 'alt' : 'main') : null
  const until = view.holdUntil ? new Date(view.holdUntil).toLocaleString('bg-BG', { timeZone: 'Europe/Sofia', dateStyle: 'medium', timeStyle: 'short' }) : null
  const payNow = view.state === 'hold' ? (view.depositDue ?? null) : view.remaining
  const confirmed = view.state === 'confirmed'

  return shell(
    <>
      <header className="space-y-1 pt-2">
        <h1 className="text-2xl font-semibold text-zinc-50">{name ? `Здравейте, ${name}!` : 'Здравейте!'}</h1>
        <p className="text-zinc-300">{confirmed ? 'Резервацията ви е потвърдена.' : `Запазихме ${view.items.length} апартамента за вас.`}</p>
      </header>

      <Section title="Апартаменти">
        {view.items.map((i, k) => (
          <div key={k} className="space-y-1 border-b border-white/10 pb-3 last:border-0 last:pb-0">
            <div className="font-medium text-zinc-100">{i.propertyName}</div>
            <div className="text-zinc-400">{dmy(i.checkIn)} - {dmy(i.checkOut)} · {i.nights === 1 ? '1 нощувка' : `${i.nights} нощувки`}</div>
            {i.total != null && <div className="text-zinc-200">{formatEur(i.total)}</div>}
          </div>
        ))}
      </Section>

      <Section title="Плащане">
        {view.total != null && <Row label="Обща сума" value={formatEur(view.total)} />}
        {view.paid > 0 && <Row label="Платено" value={formatEur(view.paid)} />}
        {payNow != null && payNow > 0 && <Row strong label={view.state === 'hold' ? 'Капаро за плащане' : 'Остава за плащане'} value={formatEur(payNow)} />}
        {payNow === 0 && confirmed && <p className="font-medium text-emerald-300">Сумата е платена изцяло.</p>}
        {view.state === 'hold' && until && <p className="text-sm text-zinc-400">Датите се пазят до {until} часа. След това се освобождават.</p>}
        {view.state === 'hold' && account && (
          <div className="space-y-2 pt-1">
            <CopyField label={`IBAN${account.bankName ? ` (${account.bankName})` : ''}`} value={account.iban} />
            <div className="text-sm text-zinc-400">Получател: <span className="text-zinc-200">{account.company}</span></div>
            {g.payment_code && <CopyField label="Основание за плащане" value={String(g.payment_code)} />}
            <p className="text-xs text-zinc-500">Моля, напишете точно този код в основанието, за да разпознаем плащането.</p>
          </div>
        )}
      </Section>
    </>,
  )
}
