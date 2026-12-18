/** Първото име на госта за приятелско обръщение: „Иван Петров“ → „Иван“. */
export function firstNameOf(full: string | null | undefined): string {
  return (full ?? '').trim().split(/\s+/)[0] ?? ''
}

/** „Здравейте, Иван!“, а без име просто „Здравейте!“. */
export function greeting(full: string | null | undefined): string {
  const n = firstNameOf(full)
  return n ? `Здравейте, ${n}!` : 'Здравейте!'
}
