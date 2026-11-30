import type { Action, ConnectorKind, Dataset, DomainEvent, DomainState, Lever, Persona, PersonaRole } from '../domain/types.ts'
import { addDays } from '../engine/calendar.ts'

/** Committed levers = levers of actions that have been executed (or verified). */
export function committedLevers(s: DomainState): Lever[] {
  return s.actions.filter((a) => a.status === 'executed' || a.status === 'verified').map((a) => a.lever)
}

export function initialState(dataset: Dataset): DomainState {
  return { dataset, scenarios: [], decisions: [], actions: [], outcomes: [], lessons: [] }
}

const patchAction = (s: DomainState, id: string, f: (a: Action) => Action): DomainState => ({
  ...s,
  actions: s.actions.map((a) => (a.id === id ? f(a) : a)),
})

/** Pure reducer: (state, event) -> state. Replay folds this over the audit log. */
export function reduce(s: DomainState, e: DomainEvent): DomainState {
  switch (e.type) {
    case 'scenario.saved':
      return { ...s, scenarios: [...s.scenarios.filter((x) => x.id !== e.scenario.id), e.scenario] }
    case 'scenario.deleted':
      return { ...s, scenarios: s.scenarios.filter((x) => x.id !== e.id) }
    case 'decision.created':
      return { ...s, decisions: [...s.decisions, e.decision] }
    case 'decision.chosen':
      return {
        ...s,
        decisions: s.decisions.map((d) => {
          if (d.id !== e.id) return d
          const opt = d.options.find((o) => o.id === e.optionId)
          return { ...d, chosenOptionId: e.optionId, status: 'decided', expectedMinCashDelta: opt?.expectedMinCashDelta ?? d.expectedMinCashDelta }
        }),
      }
    case 'decision.rejected':
      return { ...s, decisions: s.decisions.map((d) => (d.id === e.id ? { ...d, status: 'rejected' } : d)) }
    case 'action.created':
      return {
        ...s,
        actions: [...s.actions, e.action],
        decisions: s.decisions.map((d) => (d.id === e.action.decisionId && d.status === 'decided' ? { ...d, status: 'in_action' } : d)),
      }
    case 'action.submitted':
      return patchAction(s, e.id, (a) => ({ ...a, status: a.requiredRoles.length === 0 && a.approvals.length > 0 ? 'approved' : 'pending_approval' }))
    case 'action.approved':
      return patchAction(s, e.id, (a) => {
        const approvals = [...a.approvals, e.approval]
        return { ...a, approvals, status: isFullyApproved({ ...a, approvals }) ? 'approved' : 'pending_approval' }
      })
    case 'action.dry_run':
      return patchAction(s, e.id, (a) => ({ ...a, dryRun: { ok: e.ok, preview: e.preview }, status: e.ok ? 'dry_run_ok' : a.status }))
    case 'action.executed':
      return patchAction(s, e.id, (a) => ({ ...a, status: 'executed', execution: { ref: e.ref, at: e.at, attempts: (a.execution?.attempts ?? 0) + 1 } }))
    case 'action.failed':
      return patchAction(s, e.id, (a) => ({ ...a, status: 'failed', execution: { ref: '', at: e.at, attempts: (a.execution?.attempts ?? 0) + 1, error: e.error } }))
    case 'action.retry':
      return patchAction(s, e.id, (a) => ({ ...a, status: 'dry_run_ok' }))
    case 'action.rolled_back':
      return patchAction(s, e.id, (a) => ({ ...a, status: 'rolled_back' }))
    case 'outcome.verified': {
      const next = patchAction(s, e.outcome.actionId, (a) => ({ ...a, status: 'verified' }))
      const action = s.actions.find((a) => a.id === e.outcome.actionId)
      const decisionDone = action && next.actions.filter((a) => a.decisionId === action.decisionId).every((a) => a.status === 'verified' || a.status === 'rolled_back')
      return {
        ...next,
        outcomes: [...next.outcomes, e.outcome],
        lessons: [...next.lessons, e.lesson],
        decisions: next.decisions.map((d) => (action && d.id === action.decisionId && decisionDone ? { ...d, status: 'verified' } : d)),
      }
    }
    case 'policy.updated':
      return { ...s, dataset: { ...s.dataset, policy: { ...s.dataset.policy, minCash: e.minCash } } }
    case 'client.updated':
      return { ...s, dataset: { ...s.dataset, clients: s.dataset.clients.map((c) => (c.id === e.id ? { ...c, avgDaysLate: e.avgDaysLate } : c)) } }
    case 'data.imported': {
      const ids = new Set(s.dataset.invoices.map((i) => i.id))
      return { ...s, dataset: { ...s.dataset, invoices: [...s.dataset.invoices, ...e.invoices.filter((i) => !ids.has(i.id))] } }
    }
  }
}

// ---------------------------------------------------------------------------
// Approval policy

export function requiredRolesFor(amount: number, ds: Dataset): PersonaRole[] {
  const rule = ds.policy.approvalRules.find((r) => r.maxAmount === null || Math.abs(amount) < r.maxAmount)
  return rule ? rule.roles : ['cfo', 'ceo']
}

export function isFullyApproved(a: Action): boolean {
  if (a.requiredRoles.length === 0) return a.approvals.length >= 1
  return a.requiredRoles.every((r) => a.approvals.some((ap) => ap.role === r))
}

export type ApprovalCheck = { ok: true } | { ok: false; reason: 'sod' | 'role' | 'already' | 'status' }

/** Segregation of duties: the creator can never approve their own action. */
export function canApprove(a: Action, p: Persona): ApprovalCheck {
  if (a.status !== 'pending_approval') return { ok: false, reason: 'status' }
  if (a.createdBy === p.id) return { ok: false, reason: 'sod' }
  if (a.approvals.some((x) => x.personaId === p.id)) return { ok: false, reason: 'already' }
  if (a.requiredRoles.length && !a.requiredRoles.includes(p.role)) return { ok: false, reason: 'role' }
  if (a.requiredRoles.length && a.approvals.some((x) => x.role === p.role)) return { ok: false, reason: 'already' }
  return { ok: true }
}

export function connectorFor(l: Lever): ConnectorKind {
  switch (l.kind) {
    case 'credit_line':
    case 'factoring':
    case 'fx_hedge':
      return 'bank'
    case 'collect_early':
    case 'dso_shift':
    case 'new_client':
      return 'payments'
    default:
      return 'erp'
  }
}

export function expectedDateFor(l: Lever, ds: Dataset): string {
  switch (l.kind) {
    case 'collect_early':
    case 'factoring':
      return l.date
    case 'credit_line':
      return l.drawDate
    default:
      return addDays(ds.entity.asOf, 21)
  }
}
