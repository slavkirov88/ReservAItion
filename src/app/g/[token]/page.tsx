import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { serviceDb } from '@/lib/hub/db'
import { addDays, todayInSofia } from '@/lib/hub/dates'
import { formatEur } from '@/lib/hub/status'
import { contentFromDb } from '@/lib/hub/guest-page-content'
import { buildGuestView, chooseLang } from '@/lib/hub/guest-page-view'
import { guestText } from '@/lib/hub/guest-i18n'
import { isGuestToken } from '@/lib/hub/guest-token'
import { pickDepositAccount, depositAccountKey } from '@/lib/hub/bank-account'
import { paymentCodeOf } from '@/lib/hub/payment-code'
import { CopyField } from '@/components/guest/CopyField'
import { loadGuestStay, stayColumn } from '@/lib/hub/guest-stay'
import { ESTI_GUEST_COLUMNS, countryOptions, monthNames, personFromRow } from '@/lib/hub/esti-guest'
import { estiCleared } from '@/lib/hub/esti-status'
import { GuestRegistration } from '@/components/guest/GuestRegistration'
import { MidstayPicker } from '@/components/guest/MidstayPicker'
import { LeftButton } from '@/components/guest/LeftButton'
import { midstayItems } from '@/lib/hub/midstay'
import { captionFor, visibleSections, type MediaItem, type MediaSection } from '@/lib/hub/guest-media'
import { MEDIA_COLUMNS, signMedia } from '@/lib/hub/guest-media-store'
import { APPLIANCE_COLUMNS, applianceFor, applianceFromRow, type Appliance } from '@/lib/hub/appliances'
import { CATEGORY_LABELS, PLACE_COLUMNS, groupPlaces, normCity, placeFor, placeFromRow, type Place } from '@/lib/hub/places'

// Публична страница: токенът в адреса е единственото удостоверяване. Показва само малкото име на госта.
export const dynamic = 'force-dynamic'
export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params
  return {
    title: 'Вашият престой · Your stay',
    robots: { index: false, follow: false },
    referrer: 'no-referrer',
    manifest: isGuestToken(token) ? `/api/pwa/manifest?k=g&t=${token}` : undefined,
    icons: { apple: '/icons/apple-touch-icon.png' },
    appleWebApp: { capable: true, title: 'Моят престой', statusBarStyle: 'black-translucent' },
  }
}

const dmy = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}`

function Section({ title, id, children }: { title: string; id?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-4 rounded-2xl border border-white/10 bg-white/[0.03] p-5">
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-amber-200/80">{title}</h2>
      <div className="space-y-3 text-[15px] leading-relaxed text-zinc-200">{children}</div>
    </section>
  )
}
const Text = ({ children }: { children: string }) => <p className="whitespace-pre-line">{children}</p>

function MediaList({ items, lang, openLabel }: { items: MediaItem[]; lang: 'bg' | 'en'; openLabel: string }) {
  if (items.length === 0) return null
  return (
    <div className="space-y-3">
      {items.map(m => {
        const cap = captionFor(m, lang)
        return (
          <figure key={m.id} className="space-y-1.5">
            {m.kind === 'video'
              ? <video src={m.url} controls playsInline preload="metadata" className="w-full rounded-xl bg-black" />
              : (
                <a href={m.url} target="_blank" rel="noopener noreferrer" aria-label={openLabel}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={m.url} alt={cap} loading="lazy" className="w-full rounded-xl bg-black object-cover" />
                </a>
              )}
            {cap && <figcaption className="text-sm text-zinc-400">{cap}</figcaption>}
          </figure>
        )
      })}
    </div>
  )
}
const Row = ({ label, value }: { label: string; value: string }) => (
  <div className="flex items-baseline justify-between gap-4"><span className="text-zinc-400">{label}</span><span className="text-right font-medium text-zinc-100">{value}</span></div>
)

export default async function GuestPage({ params, searchParams }: {
  params: Promise<{ token: string }>
  searchParams: Promise<{ lang?: string }>
}) {
  const { token } = await params
  if (!isGuestToken(token)) notFound()
  const sp = await searchParams
  const lang = chooseLang(sp.lang)
  const t = guestText(lang)

  const db = serviceDb()
  const stay = await loadGuestStay(db, token)
  if (!stay) notFound()

  const { data: prop } = await db.from('properties').select('name, city, building, esti_enabled, deposit_account').eq('id', stay.propertyId).eq('tenant_id', stay.tenantId).maybeSingle()
  const { data: page } = await db.from('property_guest_pages').select('content, content_en').eq('property_id', stay.propertyId).eq('tenant_id', stay.tenantId).maybeSingle()
  // Банкови данни за капарото: само докато резервацията е задържана и е директна.
  let pay: { iban: string; bankName: string; company: string; code: string } | null = null
  if (stay.kind === 'reservation' && stay.status === 'hold') {
    const { data: tn } = await db.from('tenants').select('business_name, bank_iban, bank_name, company_name, alt_bank_iban, alt_bank_name, alt_company_name').eq('id', stay.tenantId).maybeSingle()
    if (tn) {
      const acc = pickDepositAccount({
        business_name: String(tn.business_name ?? ''), bank_iban: tn.bank_iban, bank_name: tn.bank_name, company_name: tn.company_name,
        alt_bank_iban: tn.alt_bank_iban, alt_bank_name: tn.alt_bank_name, alt_company_name: tn.alt_company_name,
      }, depositAccountKey(prop?.deposit_account))
      // Кодът за плащане е по избор (миграция 035): липсваща колона не бива да чупи страницата.
      const { data: pc } = await db.from('properties').select('payment_code').eq('id', stay.propertyId).eq('tenant_id', stay.tenantId).maybeSingle()
      pay = { iban: acc.iban, bankName: acc.bankName, company: acc.company, code: paymentCodeOf(String(prop?.name ?? ''), (pc?.payment_code as string | null | undefined) ?? null) }
    }
  }
  const estiRequired = prop?.esti_enabled === true
  const { data: estiRows } = estiRequired
    ? await db.from('esti_guests').select(ESTI_GUEST_COLUMNS).eq(stayColumn(stay.kind), stay.id).eq('tenant_id', stay.tenantId).order('position')
    : { data: [] as Record<string, unknown>[] }
  const persons = (estiRows ?? []).map(r => personFromRow(r as Record<string, unknown>))
  const estiLocked = (estiRows ?? []).some(r => (r as Record<string, unknown>).exported_at != null)

  const view = buildGuestView({
    status: stay.status, checkIn: stay.checkIn, checkOut: stay.checkOut,
    guestName: stay.guestName || persons[0]?.firstName || '', propertyName: String(prop?.name ?? ''),
    place: [prop?.city, prop?.building].filter(Boolean).join(', ') || null,
    total: stay.total, paid: stay.paid, holdExpiresAt: stay.holdExpiresAt,
    content: contentFromDb(page?.content), contentEn: contentFromDb(page?.content_en), lang, today: todayInSofia(),
    esti: { required: estiRequired, cleared: estiCleared(stay.estiSubmittedAt, stay.estiUnlockedAt) },
  })

  // Медия само за разделите, които гостът има право да вижда; линковете изтичат след 1 час.
  const allowed = view.state === 'ok' ? visibleSections({ confirmed: view.confirmed, accessShown: view.accessState === 'shown' }) : new Set<MediaSection>()
  let media: MediaItem[] = []
  if (allowed.size > 0) {
    const { data: mRows } = await db.from('guest_media').select(MEDIA_COLUMNS).eq('tenant_id', stay.tenantId)
      .eq('owner_type', 'property').eq('owner_id', stay.propertyId).in('section', [...allowed]).order('position')
    try { media = await signMedia(db, (mRows ?? []) as Record<string, unknown>[]) } catch { media = [] }
  }
  const mediaIn = (sec: MediaSection) => media.filter(m => m.section === sec)

  // Уредите: виждат се заедно с „Апартаментът“ (потвърдена резервация).
  let appliances: Appliance[] = []
  let applianceMedia: (MediaItem & { ownerId: string })[] = []
  if (allowed.has('apartment')) {
    const { data: aRows } = await db.from('property_appliances').select(APPLIANCE_COLUMNS).eq('tenant_id', stay.tenantId).eq('property_id', stay.propertyId).order('position')
    appliances = (aRows ?? []).map(r => applianceFromRow(r as Record<string, unknown>))
    if (appliances.length > 0) {
      const { data: amRows } = await db.from('guest_media').select(MEDIA_COLUMNS).eq('tenant_id', stay.tenantId)
        .eq('owner_type', 'appliance').in('owner_id', appliances.map(a => a.id)).order('position')
      try { applianceMedia = await signMedia(db, (amRows ?? []) as Record<string, unknown>[]) } catch { applianceMedia = [] }
    }
  }
  const hasApartment = mediaIn('apartment').length > 0 || appliances.length > 0

  // Наоколо: местата за града на имота плюс неговите свои места (потвърдена резервация).
  let places: Place[] = []
  let placeMedia: (MediaItem & { ownerId: string })[] = []
  if (allowed.has('arrival')) {
    const city = normCity(prop?.city)
    const scope = city ? `property_id.eq.${stay.propertyId},city.eq.${JSON.stringify(city)}` : `property_id.eq.${stay.propertyId}`
    const { data: pRows } = await db.from('area_places').select(PLACE_COLUMNS).eq('tenant_id', stay.tenantId).or(scope).order('position')
    places = (pRows ?? []).map(r => placeFromRow(r as Record<string, unknown>))
    if (places.length > 0) {
      const { data: pmRows } = await db.from('guest_media').select(MEDIA_COLUMNS).eq('tenant_id', stay.tenantId)
        .eq('owner_type', 'place').in('owner_id', places.map(p => p.id)).order('position')
      try { placeMedia = await signMedia(db, (pmRows ?? []) as Record<string, unknown>[]) } catch { placeMedia = [] }
    }
  }
  const placeGroups = groupPlaces(places)

  const other = lang === 'bg' ? 'en' : 'bg'
  const shell = (children: React.ReactNode) => (
    <main className="mx-auto min-h-screen max-w-xl space-y-4 px-4 py-8 text-zinc-100">
      <div className="flex justify-end"><Link href={`?lang=${other}`} className="rounded-full border border-white/15 px-3 py-1 text-xs text-zinc-300 hover:bg-white/5">{t.language}</Link></div>
      {children}
    </main>
  )

  if (view.state === 'inactive') {
    return shell(<Section title={t.inactiveTitle}><Text>{t.inactiveText}</Text></Section>)
  }

  const nightsText = view.nights === 1 ? t.nights1 : t.nightsN(view.nights)
  const viberNumber = view.phone.replace(/[^\d+]/g, '')
  const holdUntil = view.holdUntil
    ? new Date(view.holdUntil).toLocaleString(lang === 'bg' ? 'bg-BG' : 'en-GB', { timeZone: 'Europe/Sofia', dateStyle: 'medium', timeStyle: 'short' })
    : null

  // Междинните, които още могат да се променят (от утре нататък).
  const today = todayInSofia()
  const midItems = view.confirmed ? midstayItems(stay.checkIn, stay.checkOut, stay.midstayOverrides).filter(i => (i.date ?? i.planned) > today) : []
  const hasMore = midItems.length > 0 || hasApartment || placeGroups.length > 0 || !!view.info?.rules || !!view.info?.checkOutInfo || (view.info?.faq.length ?? 0) > 0

  return shell(
    <>
      <header className="space-y-1 pb-2">
        <p className="text-sm text-amber-200/80">{t.hello}{view.firstName ? `, ${view.firstName}` : ''}!</p>
        <h1 className="text-2xl font-semibold">{view.propertyName}</h1>
        {view.place && <p className="text-zinc-400">{view.place}</p>}
      </header>

      {view.confirmed && today === stay.checkOut && <LeftButton token={token} lang={lang} done={!!stay.leftAt} />}

      {!view.confirmed && (
        <Section title={t.holdTitle}>
          {holdUntil && <Row label={t.holdUntil} value={holdUntil} />}
          {stay.depositAmount != null && <Row label={t.depositDue} value={formatEur(stay.depositAmount)} />}
          <Text>{t.holdHint}</Text>
          {pay && (
            <div className="space-y-2 pt-1">
              <CopyField label={`${t.iban}${pay.bankName ? ` (${pay.bankName})` : ''}`} value={pay.iban} copyLabel={lang === 'en' ? 'Copy' : undefined} doneLabel={lang === 'en' ? 'Copied' : undefined} />
              <p className="text-sm text-zinc-400">{t.recipient}: <span className="text-zinc-200">{pay.company}</span></p>
              {pay.code && <CopyField label={t.reference} value={pay.code} copyLabel={lang === 'en' ? 'Copy' : undefined} doneLabel={lang === 'en' ? 'Copied' : undefined} />}
              <p className="text-xs text-zinc-500">{t.referenceHint}</p>
            </div>
          )}
        </Section>
      )}

      {view.money && (
        <Section title={t.payment}>
          <Row label={t.total} value={formatEur(view.money.total)} />
          <Row label={t.paid} value={formatEur(view.money.paid)} />
          {view.money.left > 0 ? <Row label={t.left} value={formatEur(view.money.left)} /> : <p className="text-emerald-300">{t.paidAll}</p>}
        </Section>
      )}

      {view.registration && (
        <Section title={t.regTitle}>
          <GuestRegistration token={token} lang={lang} initial={persons} expected={stay.expected} locked={estiLocked}
            cleared={view.registration.cleared} countries={countryOptions(lang)} months={monthNames(lang)} />
        </Section>
      )}

      <Section title={t.stay}>
        <Row label={t.checkIn} value={dmy(view.checkIn)} />
        <Row label={t.checkOut} value={`${dmy(view.checkOut)} (${nightsText})`} />
      </Section>

      {view.info && (view.info.checkInTime || view.info.checkOutTime || view.info.address || view.info.mapUrl || mediaIn('arrival').length > 0) && (
        <Section title={t.arrival} id="arrival">
          {view.info.checkInTime && <Row label={t.checkInTime} value={view.info.checkInTime} />}
          {view.info.checkOutTime && <Row label={t.checkOutTime} value={view.info.checkOutTime} />}
          {view.info.address && <Text>{view.info.address}</Text>}
          {view.info.mapUrl && (
            <a href={view.info.mapUrl} target="_blank" rel="noopener noreferrer" className="inline-block rounded-full bg-amber-200 px-4 py-2 text-sm font-medium text-zinc-900">{t.openMap}</a>
          )}
          <MediaList items={mediaIn('arrival')} lang={lang} openLabel={t.openFull} />
        </Section>
      )}

      {view.accessState === 'later' && <Section title={t.access}><Text>{t.later}</Text></Section>}
      {view.accessState === 'register' && <Section title={t.access}><Text>{t.registerFirst}</Text></Section>}
      {view.access && (view.access.entrance || view.access.wifiName || view.access.wifiPassword || view.access.parking || mediaIn('entrance').length > 0 || mediaIn('parking').length > 0) && (
        <Section title={t.access} id="access">
          {view.access.entrance && <div><p className="text-zinc-400">{t.entrance}</p><Text>{view.access.entrance}</Text></div>}
          <MediaList items={mediaIn('entrance')} lang={lang} openLabel={t.openFull} />
          {(view.access.wifiName || view.access.wifiPassword) && (
            <div>
              <p className="text-zinc-400">{t.wifi}</p>
              {view.access.wifiName && <Row label={t.wifiName} value={view.access.wifiName} />}
              {view.access.wifiPassword && <Row label={t.wifiPassword} value={view.access.wifiPassword} />}
            </div>
          )}
          {view.access.parking && <div><p className="text-zinc-400">{t.parking}</p><Text>{view.access.parking}</Text></div>}
          <MediaList items={mediaIn('parking')} lang={lang} openLabel={t.openFull} />
        </Section>
      )}

      {view.phone && (
        <Section title={t.contact}>
          <div className="flex flex-wrap gap-2">
            <a href={`tel:${viberNumber}`} className="rounded-full bg-amber-200 px-4 py-2 text-sm font-medium text-zinc-900">{t.call} {view.phone}</a>
            {viberNumber.startsWith('+') && (
              <a href={`viber://chat?number=${encodeURIComponent(viberNumber)}`} className="rounded-full border border-white/20 px-4 py-2 text-sm">{t.viber}</a>
            )}
          </div>
        </Section>
      )}
      {hasMore && (
        <details className="rounded-2xl border border-white/10">
          <summary className="cursor-pointer list-none rounded-2xl p-5 text-center text-base font-semibold text-amber-200">{t.moreInfo}</summary>
          <div className="space-y-4 px-3 pb-3">
      {midItems.length > 0 && (
        <Section title={t.midTitle}>
          <Text>{t.midIntro}</Text>
          <MidstayPicker token={token} lang={lang} items={midItems} minDate={addDays(today, 1) > addDays(stay.checkIn, 1) ? addDays(today, 1) : addDays(stay.checkIn, 1)} maxDate={addDays(stay.checkOut, -1)} />
        </Section>
      )}

      {hasApartment && (
        <Section title={t.apartment} id="apartment">
          <MediaList items={mediaIn('apartment')} lang={lang} openLabel={t.openFull} />
          {appliances.length > 0 && (
            <div>
              <p className="mb-1 text-zinc-400">{t.appliances}</p>
              <div className="divide-y divide-white/10">
                {appliances.map(a => {
                  const txt = applianceFor(a, lang)
                  return (
                    <details key={a.id} className="py-2">
                      <summary className="cursor-pointer font-medium text-zinc-100">{txt.name}</summary>
                      <div className="mt-2 space-y-3">
                        {txt.instructions && <Text>{txt.instructions}</Text>}
                        <MediaList items={applianceMedia.filter(m => m.ownerId === a.id)} lang={lang} openLabel={t.openFull} />
                      </div>
                    </details>
                  )
                })}
              </div>
            </div>
          )}
        </Section>
      )}

      {placeGroups.length > 0 && (
        <Section title={t.nearby} id="nearby">
          {placeGroups.map(g => (
            <div key={g.category}>
              <p className="mb-1 text-zinc-400">{CATEGORY_LABELS[lang][g.category]}</p>
              <div className="space-y-4">
                {g.items.map(pl => {
                  const txt = placeFor(pl, lang)
                  const pics = placeMedia.filter(m => m.ownerId === pl.id)
                  return (
                    <div key={pl.id} className="space-y-2">
                      <p className="font-medium text-zinc-100">{txt.name}</p>
                      {txt.description && <Text>{txt.description}</Text>}
                      <MediaList items={pics} lang={lang} openLabel={t.openFull} />
                      {pl.mapUrl && <a href={pl.mapUrl} target="_blank" rel="noopener noreferrer" className="inline-block rounded-full border border-white/20 px-3 py-1.5 text-sm">{t.openMap}</a>}
                    </div>
                  )
                })}
              </div>
            </div>
          ))}
        </Section>
      )}

      {view.info?.rules && <Section title={t.rules} id="rules"><Text>{view.info.rules}</Text></Section>}
      {view.info?.checkOutInfo && <Section title={t.leaving}><Text>{view.info.checkOutInfo}</Text></Section>}

      {view.info && view.info.faq.length > 0 && (
        <Section title={t.questions} id="questions">
          <div className="divide-y divide-white/10">
            {view.info.faq.map((f, i) => (
              <details key={i} className="py-2">
                <summary className="cursor-pointer font-medium text-zinc-100">{f.q}</summary>
                <p className="mt-2 whitespace-pre-line text-zinc-300">{f.a}</p>
              </details>
            ))}
          </div>
        </Section>
      )}

          </div>
        </details>
      )}
    </>,
  )
}
