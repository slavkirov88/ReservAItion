export interface FilterableProperty { id: string; name: string; city?: string | null; building?: string | null }

export const ALL = 'all'
/** Имоти без попълнен град или сграда. */
export const NONE = 'none'

export interface PropertyFilter { city: string; building: string }
export const NO_FILTER: PropertyFilter = { city: ALL, building: ALL }

const clean = (v: string | null | undefined) => (v ?? '').trim()
const key = (v: string | null | undefined) => clean(v).toLocaleLowerCase('bg')

/** Отделните градове (без значение от главни букви), по азбучен ред. „Без град“ е последен, ако има такива имоти. */
export function cityOptions(props: FilterableProperty[]): { value: string; label: string }[] {
  const seen = new Map<string, string>()
  let none = false
  for (const p of props) {
    const c = clean(p.city)
    if (!c) { none = true; continue }
    if (!seen.has(key(c))) seen.set(key(c), c)
  }
  const out = [...seen.entries()].sort((a, b) => a[1].localeCompare(b[1], 'bg')).map(([k, label]) => ({ value: k, label }))
  if (none) out.push({ value: NONE, label: 'Без град' })
  return out
}

/** Сградите в избрания град (или във всички, ако градът е „всички“). */
export function buildingOptions(props: FilterableProperty[], city: string): { value: string; label: string }[] {
  const seen = new Map<string, string>()
  let none = false
  for (const p of props.filter(p => matchesCity(p, city))) {
    const b = clean(p.building)
    if (!b) { none = true; continue }
    if (!seen.has(key(b))) seen.set(key(b), b)
  }
  const out = [...seen.entries()].sort((a, b) => a[1].localeCompare(b[1], 'bg')).map(([k, label]) => ({ value: k, label }))
  if (none && out.length > 0) out.push({ value: NONE, label: 'Без сграда' })
  return out
}

function matchesCity(p: FilterableProperty, city: string): boolean {
  if (city === ALL) return true
  return city === NONE ? !clean(p.city) : key(p.city) === city
}
function matchesBuilding(p: FilterableProperty, building: string): boolean {
  if (building === ALL) return true
  return building === NONE ? !clean(p.building) : key(p.building) === building
}

export function filterProperties<T extends FilterableProperty>(props: T[], f: PropertyFilter): T[] {
  return props.filter(p => matchesCity(p, f.city) && matchesBuilding(p, f.building))
}

/** Запазен избор, който вече не съществува (изтрит град), пада обратно на „всички“. */
export function sanitizeFilter(props: FilterableProperty[], f: PropertyFilter): PropertyFilter {
  const city = f.city === ALL || cityOptions(props).some(o => o.value === f.city) ? f.city : ALL
  const building = f.building === ALL || buildingOptions(props, city).some(o => o.value === f.building) ? f.building : ALL
  return { city, building }
}
