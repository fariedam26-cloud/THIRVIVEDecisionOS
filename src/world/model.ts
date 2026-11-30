// Pure adapter from the canonical CashPath to a scene description. No financial logic of its own:
// every packet is exactly one CashEvent (stable ID); positions depend only on the selected day.
import type { CashPath, CashState } from '../core/types.ts'
import type { Key } from '../i18n'

export type DistrictId = 'customers' | 'suppliers' | 'payroll' | 'tax' | 'operations' | 'discretionary' | 'funding'
export type PlaceId = DistrictId | 'core' | 'hq' | 'vault' | 'depot'

export const PLACES: Record<PlaceId, { pos: [number, number, number]; label: Key }> = {
  core: { pos: [0, 0, 0], label: 'district_core' },
  customers: { pos: [-21, 0, -15], label: 'district_customers' },
  suppliers: { pos: [21, 0, -15], label: 'district_suppliers' },
  payroll: { pos: [-25, 0, 9], label: 'district_payroll' },
  tax: { pos: [2, 0, 25], label: 'district_tax' },
  operations: { pos: [25, 0, 9], label: 'district_operations' },
  discretionary: { pos: [-14, 0, 24], label: 'district_discretionary' },
  funding: { pos: [0, 0, -27], label: 'district_funding' },
  hq: { pos: [46, 0, -6], label: 'district_hq' },
  vault: { pos: [-40, 0, -4], label: 'district_vault' },
  depot: { pos: [32, 0, 27], label: 'district_depot' },
}

export const DISTRICTS: DistrictId[] = ['customers', 'suppliers', 'payroll', 'tax', 'operations', 'discretionary', 'funding']

export function districtOfEvent(id: string | null, interventionId?: string): DistrictId {
  if (interventionId === 'F') return 'funding'
  if (!id) return interventionId === 'A' ? 'customers' : interventionId === 'B' ? 'suppliers' : 'discretionary'
  if (id.startsWith('BASE')) return 'operations'
  if (id.startsWith('PAYROLL')) return 'payroll'
  if (id.startsWith('TAX')) return 'tax'
  if (id.startsWith('SUP')) return 'suppliers'
  if (id.startsWith('SPEND')) return 'discretionary'
  return 'customers'
}

export interface PacketSpec {
  id: string
  eventId: string | null
  district: DistrictId
  day: number
  amountMinor: number
  dir: 'in' | 'out'
  state: CashState
  movedFrom: number | null
  origin: string
  label: string
}

export function packetsOf(path: CashPath): PacketSpec[] {
  const reversed = new Set(path.events.filter((e) => e.origin === 'reversal').map((e) => e.economicEventId))
  const out: PacketSpec[] = []
  for (const e of path.events) {
    if (e.origin === 'reversal') continue
    if (e.origin === 'base' && reversed.has(e.economicEventId)) continue
    const rev = e.origin === 'reinsert' ? path.events.find((x) => x.origin === 'reversal' && x.economicEventId === e.economicEventId) : undefined
    out.push({
      id: e.id,
      eventId: e.economicEventId,
      district: districtOfEvent(e.economicEventId, e.interventionId),
      day: e.day,
      amountMinor: e.amountMinor,
      dir: e.amountMinor >= 0 ? 'in' : 'out',
      state: e.state,
      movedFrom: rev ? rev.day : null,
      origin: e.origin,
      label: e.label,
    })
  }
  return out
}

export interface DistrictMetric {
  id: DistrictId
  totalIn: number
  totalOut: number
  next: PacketSpec | null
  pressure: boolean
  packets: PacketSpec[]
}

export function districtMetrics(path: CashPath, packets: PacketSpec[], day: number): Record<DistrictId, DistrictMetric> {
  const breach = path.firstBreachDay
  const out = {} as Record<DistrictId, DistrictMetric>
  for (const id of DISTRICTS) {
    const ps = packets.filter((p) => p.district === id).sort((a, b) => a.day - b.day)
    out[id] = {
      id,
      totalIn: ps.filter((p) => p.dir === 'in').reduce((s, p) => s + p.amountMinor, 0),
      totalOut: ps.filter((p) => p.dir === 'out').reduce((s, p) => s - p.amountMinor, 0),
      next: ps.find((p) => p.day >= day) ?? null,
      pressure: breach !== null && ps.some((p) => p.day === path.lowDay && p.dir === 'out'),
      packets: ps,
    }
  }
  return out
}
