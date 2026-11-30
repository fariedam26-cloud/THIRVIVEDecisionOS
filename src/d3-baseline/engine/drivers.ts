import type { Dataset, Lever } from '../domain/types.ts'
import { addDays } from './calendar.ts'
import { cashAhead } from './cashAhead.ts'
import { cashNow } from './cashNow.ts'

export interface DriverNode {
  id: string
  value: number
  kind: 'money' | 'days' | 'count' | 'ratio'
  children?: DriverNode[]
}

export interface Sensitivity {
  id: string
  lever: Lever
  deltaMin: number
  deltaAhead: number
}

export interface DriversResult {
  tree: DriverNode
  sensitivities: Sensitivity[]
}

export function drivers(ds: Dataset, levers: Lever[] = []): DriversResult {
  const now = cashNow(ds, levers)
  const ahead = cashAhead(ds, levers)
  const sum = (k: string) => now.weeks.reduce((s, w) => s + ((w.inflows as Record<string, number>)[k] ?? (w.outflows as Record<string, number>)[k] ?? 0), 0)
  const headcount = ds.employees.length + ds.plannedHires.length
  const m1 = ahead.months[0]

  const tree: DriverNode = {
    id: 'min_cash',
    value: now.minClosing,
    kind: 'money',
    children: [
      { id: 'opening', value: now.opening, kind: 'money' },
      {
        id: 'inflows',
        value: now.totalIn,
        kind: 'money',
        children: [
          { id: 'receivables', value: sum('receivables'), kind: 'money', children: [{ id: 'dso', value: ahead.dso, kind: 'days' }] },
          { id: 'retainers', value: sum('retainers'), kind: 'money', children: [{ id: 'retainer_book', value: m1.revenue.retainers, kind: 'money' }] },
          { id: 'pipeline', value: sum('pipeline'), kind: 'money', children: [{ id: 'deals', value: ds.pipeline.length, kind: 'count' }] },
          { id: 'financing_in', value: sum('financing'), kind: 'money' },
        ],
      },
      {
        id: 'outflows',
        value: now.totalOut,
        kind: 'money',
        children: [
          { id: 'payroll', value: sum('payroll') + sum('social'), kind: 'money', children: [{ id: 'headcount', value: headcount, kind: 'count' }] },
          { id: 'vat', value: sum('vat'), kind: 'money', children: [{ id: 'vat_rate', value: ds.policy.vatRate, kind: 'ratio' }] },
          { id: 'vendors', value: sum('vendors') + sum('rent'), kind: 'money', children: [{ id: 'dpo', value: ahead.dpo, kind: 'days' }] },
          { id: 'saas', value: sum('saas'), kind: 'money', children: [{ id: 'fx', value: Math.round((ds.fx[0]?.usdEgp ?? 0) * 100), kind: 'money' }] },
        ],
      },
    ],
  }

  const asOf = ds.entity.asOf
  const probes: Lever[] = [
    { id: 'price_change', kind: 'price_change', pct: 5 },
    { id: 'dso_shift', kind: 'dso_shift', days: -10 },
    { id: 'dpo_shift', kind: 'dpo_shift', days: 10 },
    { id: 'hire', kind: 'hire', count: 1, monthlyGross: 8_500_000, startDate: addDays(asOf, 18) },
    { id: 'salary_increase', kind: 'salary_increase', pct: 10, fromDate: addDays(asOf, 18) },
    { id: 'fx_shock', kind: 'fx_shock', pct: 10 },
    { id: 'churn', kind: 'churn', clientId: ds.clients[0].id, fromDate: addDays(asOf, 18) },
  ]
  const sensitivities = probes
    .map((lever) => {
      const n = cashNow(ds, [...levers, lever])
      const a = cashAhead(ds, [...levers, lever])
      return { id: lever.id, lever, deltaMin: n.minClosing - now.minClosing, deltaAhead: a.endingCash - ahead.endingCash }
    })
    .sort((a, b) => Math.abs(b.deltaAhead) - Math.abs(a.deltaAhead))
  return { tree, sensitivities }
}
