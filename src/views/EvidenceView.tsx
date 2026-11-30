import { Database } from 'lucide-react'
import { injectDuplicates } from '../state/ops'
import { useL, useT } from '../i18n'
import { useTwin } from '../state/derived'
import { useApp } from '../state/store'
import { egp } from '../ui/format'
import { Mono, Notice, Section, Stat } from '../ui/primitives'

export default function EvidenceView() {
  const { t, lang } = useT()
  const L = useL()
  const twin = useTwin()
  const s = useApp()
  const ing = twin.ingest
  const merged = ing.decisions.filter((d) => d.outcome === 'merged')
  return (
    <div className="max-w-[1240px] mx-auto p-3 md:p-5 space-y-4 pb-10">
      <header className="flex items-center gap-3">
        <Database className="text-cyan" />
        <div>
          <h1 className="text-[20px] font-semibold">{t('evidence_vault')}</h1>
          <p className="text-[12.5px] text-muted">{L('Source → raw immutable record → normalize → identity resolution → economic event → cash event. Duplicates are never summed.', 'المصدر ← سجل خام ثابت ← توحيد ← مطابقة الهوية ← حدث اقتصادي ← حدث نقدي. لا تُجمع التكرارات أبدًا.')}</p>
        </div>
      </header>
      <Section eyebrow={t('data_health')} right={<button className="btn !py-1 !text-[12px]" onClick={() => injectDuplicates()}>{L('Inject duplicate test records (T07)', 'حقن سجلات مكررة للاختبار (T07)')}</button>}>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          <Stat label={t('records')} value={ing.records.length} />
          <Stat label={t('econ_events')} value={ing.economicEvents.length} />
          <Stat label={L('Merged', 'مدموجة')} value={merged.length} color="#35CDA2" />
          <Stat label={t('review_queue')} value={ing.reviewQueue.length} color={ing.reviewQueue.length ? '#E8B75A' : undefined} />
          <Stat label={L('Stale', 'قديمة')} value={ing.records.filter((r) => r.freshness === 'stale').length} />
        </div>
        {ing.reviewQueue.length > 0 && (
          <div className="mt-3">
            <Notice tone="warn">
              {ing.reviewQueue.map((r) => (
                <div key={r.id}>
                  <b className="font-mono">{r.id}</b> · {r.counterparty} · {egp(r.amountMinor, lang)} · {r.eventDate} — {L('ambiguous match; excluded from the forecast until reviewed. Decision impact if distinct: up to', 'مطابقة غامضة؛ مستبعد من التوقع حتى المراجعة. الأثر إن كان مختلفًا: حتى')} {egp(r.amountMinor, lang)}.
                </div>
              ))}
            </Notice>
          </div>
        )}
      </Section>
      <Section eyebrow={L('Identity resolution decisions', 'قرارات مطابقة الهوية')}>
        <div className="overflow-x-auto">
          <table className="w-full text-[12px]">
            <thead className="text-muted">
              <tr className="border-b border-line">
                <th className="text-start py-1.5 font-medium">{t('source')}</th>
                <th className="text-start py-1.5 font-medium">{L('System', 'النظام')}</th>
                <th className="text-start py-1.5 font-medium">{L('Outcome', 'النتيجة')}</th>
                <th className="text-start py-1.5 font-medium">{L('Economic event', 'الحدث الاقتصادي')}</th>
                <th className="text-start py-1.5 font-medium">{L('Rule', 'القاعدة')}</th>
                <th className="text-start py-1.5 font-medium">sha256</th>
              </tr>
            </thead>
            <tbody>
              {ing.decisions.map((d, i) => {
                const r = ing.records.find((x) => x.id === d.sourceRecordId)!
                return (
                  <tr key={i} className="border-b border-line/50">
                    <td className="py-1 font-mono">{d.sourceRecordId}</td>
                    <td className="py-1 text-muted">{r.system}</td>
                    <td className="py-1" style={{ color: d.outcome === 'review' ? '#E8B75A' : d.outcome === 'merged' ? '#35CDA2' : '#65DDE6' }}>{d.outcome}</td>
                    <td className="py-1 font-mono">{d.economicEventId ?? '—'}</td>
                    <td className="py-1 text-dim">{d.rule}</td>
                    <td className="py-1"><Mono>{r.rawHash.slice(0, 10)}</Mono></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </Section>
      <Section eyebrow={L('Connections & privacy (status)', 'الاتصالات والخصوصية (الحالة)')}>
        <ul className="text-[12.5px] space-y-1">
          <li>• {L('Fixture ledger (TV-PYC-91-v1): connected, synthetic, read-only.', 'دفتر الاختبار: متصل، اصطناعي، للقراءة فقط.')}</li>
          <li>• {L('Synthetic CRM record: connected (one duplicate representation, merged).', 'سجل CRM اصطناعي: متصل (تمثيل مكرر مدموج).')}</li>
          <li>• {L('Synthetic bank feed: judge-entered receipts only. No real bank access or keys.', 'تغذية بنكية اصطناعية: إيصالات يدخلها المحكّم فقط. لا وصول بنكي حقيقي.')}</li>
          <li className="text-dim">• {L('Accounting/CRM/payment connectors, provider-access separation and retention controls: planned (pilot).', 'موصلات المحاسبة/CRM/الدفع وفصل الوصول والاحتفاظ: مخطط (تجريبي).')}</li>
          <li className="text-dim">• {L('Connected ≠ Shared ≠ Discoverable. Records carry access scope:', 'متصل ≠ مُشارك ≠ قابل للاكتشاف. تحمل السجلات نطاق الوصول:')} {[...new Set(ing.records.map((r) => r.accessScope))].join(', ')}.</li>
        </ul>
      </Section>
      {s.records.length > 0 && null}
    </div>
  )
}
