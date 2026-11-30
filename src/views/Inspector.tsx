import { ChevronRight, Link2, ListTree, X } from 'lucide-react'
import { useMemo } from 'react'
import { computePath } from '../core/cashPath.ts'
import type { CashEvent } from '../core/types.ts'
import { toggleScenario } from '../state/ops'
import { useL, useT } from '../i18n'
import { statusOf, useActiveWorld, useTwin } from '../state/derived'
import { useApp } from '../state/store'
import { DISTRICTS, PLACES, districtOfEvent, type DistrictId, type PlaceId } from '../world/model'
import { egp, egpSigned, shortDate } from '../ui/format'
import { Mono, Notice, StateBadge, StatusPill } from '../ui/primitives'

const INTERVENTION_OF: Partial<Record<string, string>> = { 'AR-A-49': 'A', 'SUP-40': 'B', 'SPEND-40': 'C' }

function EventRow({ e, onClick }: { e: CashEvent; onClick: () => void }) {
  const { lang } = useT()
  return (
    <button type="button" onClick={onClick} className="w-full flex items-center gap-2 py-1.5 px-2 rounded-md hover:bg-surface text-start">
      <span className="num text-[11px] text-dim w-9 shrink-0">D{e.day}</span>
      <span className="text-[12.5px] truncate flex-1">{e.economicEventId ?? e.label}</span>
      <StateBadge state={e.state} />
      <span className={`num text-[12px] w-[92px] text-end shrink-0 ${e.amountMinor >= 0 ? 'text-safe' : 'text-pressure'}`}>{egpSigned(e.amountMinor, lang)}</span>
    </button>
  )
}

function EntityList() {
  const { t } = useT()
  const s = useApp()
  const w = useActiveWorld()
  const near = w.path.events.filter((e) => e.origin !== 'reversal' && Math.abs(e.day - s.day) <= 3).sort((a, b) => a.day - b.day)
  const places: PlaceId[] = ['core', ...DISTRICTS, 'vault', 'depot', 'hq']
  return (
    <div className="space-y-3">
      <div>
        <div className="eyebrow mb-1.5 flex items-center gap-1.5">
          <ListTree size={12} /> {t('entities')}
        </div>
        <div className="grid grid-cols-2 gap-1">
          {places.map((p) => (
            <button key={p} type="button" className="text-start text-[12.5px] px-2 py-1.5 rounded-md border border-line hover:border-cyan/60 hover:bg-surface truncate" onClick={() => (p === 'hq' ? s.set({ view: 'hq' }) : s.set({ selected: p, flags: p === 'core' && s.day === 40 ? { ...s.flags, investigated: true } : s.flags }))}>
              {t(PLACES[p].label)}
            </button>
          ))}
        </div>
      </div>
      <div>
        <div className="eyebrow mb-1">D{Math.max(1, s.day - 3)}–D{Math.min(91, s.day + 3)}</div>
        {near.length === 0 && <div className="text-[12px] text-dim">—</div>}
        {near.map((e) => (
          <EventRow key={e.id} e={e} onClick={() => s.set({ selected: e.id })} />
        ))}
      </div>
    </div>
  )
}

function CoreDetail() {
  const { t, lang } = useT()
  const L = useL()
  const s = useApp()
  const twin = useTwin()
  const w = useActiveWorld()
  const row = w.path.days[s.day - 1]
  const evs = w.path.events.filter((e) => e.day === s.day)
  const priorNet = row.opening - w.path.opening
  const ok = row.opening + row.inflow - row.outflow === row.closing
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <div className="eyebrow">{t('district_core')} · D{s.day} · {shortDate(row.date, lang)}</div>
          <div className="num text-[22px] font-semibold">{egp(row.closing, lang)}</div>
        </div>
        <StatusPill status={statusOf(row.closing, w.path.reserve)} />
      </div>
      <div className="rounded-lg border border-line p-2.5 text-[12.5px] num space-y-1">
        <div className="flex justify-between"><span className="text-muted">{t('opening')}</span><span>{egp(row.opening, lang)}</span></div>
        <div className="flex justify-between"><span className="text-muted">+ {t('inflows')}</span><span className="text-safe">{egp(row.inflow, lang)}</span></div>
        <div className="flex justify-between"><span className="text-muted">− {t('outflows')}</span><span className="text-pressure">{egp(row.outflow, lang)}</span></div>
        <div className="flex justify-between border-t border-line pt-1 font-semibold"><span>= {t('closing')}</span><span>{egp(row.closing, lang)}</span></div>
        <div className={`text-[11px] ${ok ? 'text-safe' : 'text-critical'}`}>{ok ? '✓ reconciles' : '✗ does not reconcile'} · {L('reserve headroom', 'هامش الاحتياطي')} {egpSigned(row.closing - w.path.reserve, lang)}</div>
      </div>
      <div>
        <div className="eyebrow mb-1 flex items-center gap-1.5"><Link2 size={12} /> {t('why')}</div>
        <ol className="text-[12.5px] space-y-1.5 border-s border-line ps-3">
          <li><span className="text-muted">{L('Result', 'النتيجة')}:</span> {L('closing', 'الإقفال')} <b className="num">{egp(row.closing, lang)}</b></li>
          <li><span className="text-muted">{L('Drivers', 'المحركات')}:</span> {L('opening', 'الافتتاح')} {egp(w.path.opening, lang)} {priorNet <= 0 ? '−' : '+'} {L('net D1–D', 'صافي ي1–ي')}{s.day - 1} {egp(Math.abs(priorNet), lang)} {L('then this day', 'ثم هذا اليوم')} {egpSigned(row.inflow - row.outflow, lang)}</li>
          <li><span className="text-muted">{L('Events', 'الأحداث')}:</span></li>
        </ol>
        {evs.length === 0 && <div className="text-[12px] text-dim ps-3">—</div>}
        {evs.map((e) => <EventRow key={e.id} e={e} onClick={() => s.set({ selected: e.id })} />)}
        <div className="text-[11.5px] text-muted mt-2 space-y-0.5">
          <div>• {L('Evidence', 'الأدلة')}: {twin.fixture.id} synthetic_confirmed · {L('source records in Evidence Vault', 'سجلات المصدر في خزنة الأدلة')}</div>
          <div>• {twin.ingest.reviewQueue.length ? L(`${twin.ingest.reviewQueue.length} record(s) awaiting identity review — excluded until resolved`, `${twin.ingest.reviewQueue.length} سجل بانتظار المراجعة — مستبعد حتى الحسم`) : L('No missing or conflicting records', 'لا سجلات مفقودة أو متعارضة')}</div>
          <div>• {t('same_day')}</div>
          <div>• {L('Accounting attribution, not causal proof.', 'إسناد محاسبي وليس إثباتًا سببيًا.')}</div>
        </div>
      </div>
    </div>
  )
}

function EventDetail({ id }: { id: string }) {
  const { t, lang } = useT()
  const L = useL()
  const s = useApp()
  const twin = useTwin()
  const w = useActiveWorld()
  const e = w.path.events.find((x) => x.id === id)
  const chain = useMemo(() => {
    if (!e) return null
    const without = computePath(w.path.opening, w.path.reserve, twin.fixture.start_date, 91, w.path.events.filter((x) => x.id !== e.id))
    return without
  }, [e, w, twin])
  if (!e || !chain) return <div className="text-[12.5px] text-dim">{L('This event is not on the current path (moved or not visible in this mode).', 'هذا الحدث غير موجود على المسار الحالي.')}</div>
  const econ = twin.ingest.economicEvents.find((x) => x.id === e.economicEventId)
  const recs = econ ? twin.ingest.records.filter((r) => econ.sourceRecordIds.includes(r.id)) : []
  const iv = econ ? INTERVENTION_OF[econ.id] : e.interventionId
  const elig = iv ? s.eligibility[iv] : undefined
  return (
    <div className="space-y-3">
      <div>
        <div className="eyebrow">{t(PLACES[districtOfEvent(e.economicEventId, e.interventionId)].label)} · {e.origin}</div>
        <div className="flex items-baseline justify-between gap-2">
          <div className="text-[16px] font-semibold">{e.economicEventId ?? e.label}</div>
          <div className={`num text-[17px] font-semibold ${e.amountMinor >= 0 ? 'text-safe' : 'text-pressure'}`}>{egpSigned(e.amountMinor, lang)}</div>
        </div>
        <div className="flex flex-wrap gap-1.5 mt-1.5 items-center">
          <StateBadge state={e.state} />
          <span className="num text-[12px] text-muted">D{e.day} · {shortDate(w.path.days[e.day - 1].date, lang)}</span>
          {econ && <span className={`chip ${econ.mandatory ? 'text-critical' : 'text-cyan'}`}>{econ.mandatory ? t('mandatory') : t('movable')}</span>}
        </div>
      </div>
      <div className="rounded-lg border border-line p-2.5 text-[12.5px] space-y-1">
        <div className="eyebrow">{L('Financial chain reaction', 'سلسلة التفاعل المالي')}</div>
        <div>{L(`Shifts every closing from D${e.day} to D91 by`, `يغيّر كل إقفال من اليوم ${e.day} حتى 91 بمقدار`)} <b className="num">{egpSigned(e.amountMinor, lang)}</b>.</div>
        <div>{L('Without this event the low would be', 'بدون هذا الحدث يصبح الأدنى')} <b className="num">{egp(chain.low, lang)}</b> (D{chain.lowDay}) {L('vs', 'مقابل')} <b className="num">{egp(w.path.low, lang)}</b>.</div>
        <div className="text-[11px] text-dim">{L('Exact model delta; not a causal claim.', 'فرق دقيق في النموذج؛ ليس ادعاءً سببيًا.')}</div>
      </div>
      {econ && (
        <div>
          <div className="eyebrow mb-1">{t('evidence')} → {t('source')}</div>
          <div className="text-[12px] text-muted mb-1">{L('Economic event', 'الحدث الاقتصادي')} <Mono>{econ.id}</Mono> · {econ.counterparty} · {econ.evidence} · v{econ.matchVersion}</div>
          {recs.map((r) => (
            <div key={r.id} className="rounded-md bg-ink/60 border border-line px-2 py-1.5 mb-1">
              <div className="flex justify-between gap-2"><Mono className="text-text">{r.id}</Mono><span className="text-[11px] text-dim">{r.system}</span></div>
              <div className="text-[11px] text-dim truncate">{r.provenance} · sha256 {r.rawHash.slice(0, 12)}…</div>
            </div>
          ))}
          {recs.length > 1 && <div className="text-[11.5px] text-safe">{L(`${recs.length} representations → one economic event (counted once)`, `${recs.length} تمثيلات ← حدث اقتصادي واحد (يُحتسب مرة واحدة)`)}</div>}
        </div>
      )}
      {iv && (
        <div className="rounded-lg border border-line p-2.5">
          <div className="eyebrow">{L('Relevant intervention', 'التدخل ذو الصلة')} · {iv}</div>
          <div className="text-[12.5px] mt-1">{twin.interventions.find((x) => x.id === iv)?.name} — {L('requires', 'يتطلب')}: <i>{twin.interventions.find((x) => x.id === iv)?.requires}</i></div>
          <div className="flex gap-2 mt-2">
            <button className="btn !py-1 !text-[12px]" disabled={elig !== 'eligible'} onClick={() => toggleScenario(iv)}>
              {s.scenario.includes(iv) ? L('Remove from scenario', 'أزل من السيناريو') : L('Simulate in private scenario', 'حاكِ في سيناريو خاص')}
            </button>
            <button className="btn !py-1 !text-[12px]" onClick={() => s.set({ view: 'lab' })}>{t('open_lab')}</button>
          </div>
          {elig !== 'eligible' && <div className="text-[11.5px] text-watch mt-1">{t(elig === 'unavailable' ? 'unavailable' : 'disabled')}</div>}
        </div>
      )}
    </div>
  )
}

function DistrictDetail({ id }: { id: DistrictId }) {
  const { t, lang } = useT()
  const L = useL()
  const s = useApp()
  const w = useActiveWorld()
  const evs = w.path.events.filter((e) => e.origin !== 'reversal' && districtOfEvent(e.economicEventId, e.interventionId) === id).sort((a, b) => a.day - b.day)
  const moved = w.path.events.filter((e) => e.origin === 'reversal' && districtOfEvent(e.economicEventId, e.interventionId) === id)
  const net = evs.reduce((a, e) => a + e.amountMinor, 0) + moved.reduce((a, e) => a + e.amountMinor, 0)
  return (
    <div className="space-y-3">
      <div>
        <div className="eyebrow">{L('District', 'الحي')}</div>
        <div className="text-[18px] font-semibold">{t(PLACES[id].label)}</div>
        <div className="num text-[12.5px] text-muted">{L('Net over 91 days', 'الصافي خلال 91 يومًا')}: {egpSigned(net, lang)}</div>
      </div>
      {id === 'funding' && s.eligibility.F !== 'eligible' && <Notice tone="info">{L('Financing F is disabled by default. Enable it only as a separately labeled scenario in the Decision Lab (requires a verified facility).', 'التمويل F معطّل افتراضيًا. فعّله فقط كسيناريو منفصل في مختبر القرار (يتطلب تسهيلًا موثقًا).')}</Notice>}
      <div>
        {evs.map((e) => <EventRow key={e.id} e={e} onClick={() => s.set({ selected: e.id })} />)}
        {moved.map((e) => (
          <div key={e.id} className="text-[11.5px] text-scenario px-2 py-1">↺ {e.label} ({L('reversed, reinserted later', 'معكوس وأعيد إدراجه لاحقًا')})</div>
        ))}
      </div>
    </div>
  )
}

export function Inspector() {
  const { t } = useT()
  const s = useApp()
  const sel = s.selected
  const body = !sel ? <EntityList /> : sel === 'core' ? <CoreDetail /> : (DISTRICTS as string[]).includes(sel) ? <DistrictDetail id={sel as DistrictId} /> : sel === 'vault' ? <Jump to="evidence" /> : sel === 'depot' ? <Jump to="ops" /> : <EventDetail id={sel} />
  return (
    <>
      {/* desktop side inspector */}
      <aside aria-label={t('inspector')} className="pointer-events-auto hidden md:flex flex-col absolute top-0 end-3 bottom-0 w-[360px] panel overflow-hidden">
        <header className="flex items-center justify-between px-3.5 py-2.5 border-b border-line">
          <div className="eyebrow">02 · {t('inspector')}</div>
          {sel && (
            <button type="button" className="text-muted hover:text-text" onClick={() => s.set({ selected: null })} aria-label={t('close')}>
              <X size={16} />
            </button>
          )}
        </header>
        <div className="flex-1 overflow-y-auto scroll-thin p-3.5">{body}</div>
      </aside>
      {/* mobile sheet */}
      <div className="md:hidden">
        {!s.sheet && (
          <button type="button" className="pointer-events-auto absolute bottom-2 end-2 btn !py-1.5 !text-[12px]" onClick={() => s.set({ sheet: true })}>
            <ListTree size={14} /> {t('inspector')}
          </button>
        )}
        {s.sheet && (
          <aside aria-label={t('inspector')} className="pointer-events-auto absolute inset-x-2 bottom-0 max-h-[62%] flex flex-col panel overflow-hidden">
            <header className="flex items-center justify-between px-3 py-2 border-b border-line">
              <div className="eyebrow">{t('inspector')}</div>
              <button type="button" className="text-muted" onClick={() => s.set({ sheet: false, selected: null })} aria-label={t('close')}>
                <X size={16} />
              </button>
            </header>
            <div className="flex-1 overflow-y-auto scroll-thin p-3">{body}</div>
          </aside>
        )}
      </div>
    </>
  )
}

function Jump({ to }: { to: 'evidence' | 'ops' }) {
  const { t } = useT()
  const set = useApp((s) => s.set)
  return (
    <button type="button" className="btn btn-primary w-full justify-between" onClick={() => set({ view: to, selected: null })}>
      {t(to === 'evidence' ? 'nav_evidence' : 'nav_ops')} <ChevronRight size={15} className="rtl:rotate-180" />
    </button>
  )
}
