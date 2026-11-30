import { useL, useT } from '../i18n'
import { statusOf, useActiveWorld, useTwin } from '../state/derived'
import { useApp } from '../state/store'
import { egp, shortDate } from '../ui/format'
import { StateBadge } from '../ui/primitives'

/** 2D/table fallback: the same canonical path as the 3D world, fully keyboard and screen-reader accessible. */
export function TableView() {
  const { t, lang } = useT()
  const L = useL()
  const twin = useTwin()
  const w = useActiveWorld()
  const s = useApp()
  return (
    <div className="pt-28 md:pt-24 px-3 md:px-4 max-w-[1100px] mx-auto space-y-4">
      <p className="text-[12.5px] text-muted">{t('fallback_note')} {t('same_day')}</p>
      <section className="panel-solid overflow-hidden">
        <h2 className="px-4 pt-3 pb-2 text-[14px] font-semibold">{t('econ_events')} ({twin.ingest.economicEvents.length})</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-[12.5px]">
            <thead className="text-muted text-start">
              <tr className="border-b border-line">
                <th className="text-start px-4 py-2 font-medium">ID</th>
                <th className="text-start px-2 py-2 font-medium">{t('day')}</th>
                <th className="text-start px-2 py-2 font-medium">{t('kind')}</th>
                <th className="text-end px-2 py-2 font-medium">{t('amount')}</th>
                <th className="text-start px-2 py-2 font-medium">{t('status')}</th>
                <th className="text-start px-4 py-2 font-medium">{t('source')}</th>
              </tr>
            </thead>
            <tbody>
              {twin.ingest.economicEvents.map((e) => (
                <tr key={e.id} className="border-b border-line/50">
                  <td className="px-4 py-1.5 font-mono">{e.id}</td>
                  <td className="px-2 py-1.5 num">D{e.scheduledDay} · {shortDate(e.scheduledDate, lang)}</td>
                  <td className="px-2 py-1.5">{e.kind}{e.mandatory ? ` · ${t('mandatory')}` : ''}</td>
                  <td className={`px-2 py-1.5 num text-end ${e.amountMinor < 0 ? 'text-pressure' : 'text-safe'}`}>{egp(e.amountMinor, lang)}</td>
                  <td className="px-2 py-1.5"><StateBadge state={e.state} /></td>
                  <td className="px-4 py-1.5 text-muted">{e.sourceRecordIds.length}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className="panel-solid overflow-hidden">
        <h2 className="px-4 pt-3 pb-2 text-[14px] font-semibold">{L('Daily cash path', 'مسار النقد اليومي')} · {w.mode === 'scenario' ? t('scenario') : w.mode === 'replay' ? t('mode_replay') : t('mode_expected')}</h2>
        <div className="overflow-x-auto max-h-[60vh] overflow-y-auto scroll-thin">
          <table className="w-full text-[12.5px]">
            <caption className="sr-only">{L('Daily closing cash, 91 days', 'الإقفال اليومي، 91 يومًا')}</caption>
            <thead className="text-muted sticky top-0 bg-ink-2">
              <tr className="border-b border-line">
                <th className="text-start px-4 py-2 font-medium">{t('day')}</th>
                <th className="text-start px-2 py-2 font-medium">{t('date')}</th>
                <th className="text-end px-2 py-2 font-medium">{t('inflows')}</th>
                <th className="text-end px-2 py-2 font-medium">{t('outflows')}</th>
                <th className="text-end px-2 py-2 font-medium">{t('closing')}</th>
                {w.ghost && <th className="text-end px-2 py-2 font-medium">{t('baseline')}</th>}
                <th className="text-start px-4 py-2 font-medium">{t('status')}</th>
              </tr>
            </thead>
            <tbody>
              {w.path.days.map((d) => {
                const st = statusOf(d.closing, w.path.reserve)
                return (
                  <tr key={d.day} className={`border-b border-line/40 ${d.day === s.day ? 'bg-surface' : ''}`} onClick={() => s.set({ day: d.day })}>
                    <td className="px-4 py-1 num">D{d.day} · W{d.week}</td>
                    <td className="px-2 py-1 num">{d.date}</td>
                    <td className="px-2 py-1 num text-end text-safe">{d.inflow ? egp(d.inflow, lang) : ''}</td>
                    <td className="px-2 py-1 num text-end text-pressure">{d.outflow ? egp(d.outflow, lang) : ''}</td>
                    <td className="px-2 py-1 num text-end font-semibold">{egp(d.closing, lang)}</td>
                    {w.ghost && <td className="px-2 py-1 num text-end text-muted">{egp(w.ghost.days[d.day - 1].closing, lang)}</td>}
                    <td className="px-4 py-1">{st !== 'safe' ? t(st) : ''}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
