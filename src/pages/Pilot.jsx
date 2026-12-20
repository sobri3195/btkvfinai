import { useMemo } from 'react';
import { useStore } from '../lib/store.jsx';
import { useDerived } from '../lib/derived.js';
import { PageHeader, Card, Table, SimNote, Badge } from '../components/ui.jsx';
import { mape, predictCost } from '../lib/models.js';
import { pct, mean } from '../lib/util.js';

const PHASES = [
  // label, start month index (0 = Dec 2026), duration months
  ['Problem validation & product design', 0, 2],
  ['MVP development & partner outreach', 1, 3],
  ['Synthetic testing', 2, 2],
  ['Competition entry & pilot preparation', 4, 1],
  ['Pilot preparation & proposed demonstration', 5, 2],
];
const MONTHS = ['Dec 26', 'Jan 27', 'Feb 27', 'Mar 27', 'Apr 27', 'May 27', 'Jun 27'];

export default function Pilot() {
  const { data } = useStore();
  const d = useDerived();
  const demo = useMemo(() => {
    const dis = data.episodes.filter((e) => e.status === 'discharged');
    const mp = mape(dis.map((e) => ({ actual: e.outcome.actualCost, predicted: predictCost(e.patient, { rates: data.rates }).total })));
    const active = data.claims.filter((c) => c.status !== 'void');
    const firstPass = active.filter((c) => d.claim[c.id].ready).length / active.length;
    return { mp, firstPass, avgScore: mean(active, (c) => d.claim[c.id].score) };
  }, [data, d]);

  const kpis = [
    { id: 'k1', kpi: 'Hospitals in pilot', target: '1 (adult cardiac surgery, CABG)', baseline: '—', method: 'Signed pilot agreement', demo: '1 synthetic hospital' },
    { id: 'k2', kpi: 'Suppliers onboarded', target: '1–2', baseline: '—', method: 'Onboarding records', demo: `${data.suppliers.length} synthetic suppliers` },
    { id: 'k3', kpi: 'Licensed financing partner', target: '1', baseline: '—', method: 'Partnership agreement [TO BE CONFIRMED]', demo: 'Simulated partner role' },
    { id: 'k4', kpi: 'Cost prediction MAPE (pre-op)', target: '≤ 15%', baseline: '[TO BE CONFIRMED]', method: 'Retrospective hold-out on ≥ 500 lawfully obtained episodes; calibration plot', demo: `${pct(demo.mp, 1)} (synthetic — not evidence)` },
    { id: 'k5', kpi: 'Claim verification time', target: '−50% vs baseline', baseline: '[TO BE CONFIRMED] min/claim (time-motion study)', method: 'Before/after time-motion measurement', demo: 'Mechanism: automated checklist & rules' },
    { id: 'k6', kpi: 'Administrative claim errors', target: '−30% vs baseline', baseline: '[TO BE CONFIRMED] % returned claims', method: 'Payer return/rejection rate, 3-month windows', demo: `First-pass ready rate ${pct(demo.firstPass)} · avg score ${demo.avgScore.toFixed(0)}` },
    { id: 'k7', kpi: 'Financial process efficiency', target: '+25%', baseline: '[TO BE CONFIRMED]', method: 'Days from discharge to claim submission; invoice verification cycle time', demo: 'Measured from audit trail timestamps' },
  ];

  return (
    <>
      <PageHeader tag="Pilot to impact" title="Pilot plan & KPIs" subtitle="Targets are hypothetical until a baseline is measured in a real pilot" />
      <SimNote>Establish baseline, evaluation period, data permissions and independent validation before reporting any result. No funding, clinical results or partnerships are claimed.</SimNote>
      <Card tour="pilot-kpis" title="Key performance indicators">
        <Table
          rows={kpis}
          columns={[
            { key: 'kpi', label: 'Indicator', nosort: true },
            { key: 'target', label: 'Proposed target', nosort: true, render: (k) => <b>{k.target}</b> },
            { key: 'baseline', label: 'Baseline', nosort: true },
            { key: 'method', label: 'Measurement method', nosort: true },
            { key: 'demo', label: 'In this prototype', nosort: true, render: (k) => <span className="muted">{k.demo}</span> },
          ]}
        />
      </Card>
      <Card title="Proposed roadmap" subtitle="Schedule is proposed, not confirmed by the organisers. Submission deadline (poster): 30 April 2027, 23:59 WIB.">
        <div className="gantt">
          <div className="gantt-row gantt-head">
            <span />
            {MONTHS.map((mo) => (
              <span key={mo}>{mo}</span>
            ))}
          </div>
          {PHASES.map(([label, start, dur]) => (
            <div className="gantt-row" key={label}>
              <span className="gantt-label">{label}</span>
              {MONTHS.map((mo, i) => (
                <span key={mo} className={i >= start && i < start + dur ? 'gantt-on' : ''} />
              ))}
            </div>
          ))}
        </div>
      </Card>
      <div className="grid-2">
        <Card title="Safeguards">
          <ul className="bullets">
            <li>Clinical risk or financial status is never used to deny necessary care.</li>
            <li>Financing decisions remain with licensed partners; the platform does not lend, insure or process payments.</li>
            <li>Human oversight for every claim flag and every anomaly (no automated rejection).</li>
            <li>Pseudonymisation and data minimisation; consent and data-sharing agreements under Indonesia’s Personal Data Protection Law (UU PDP).</li>
            <li>Separate pre-operative and post-operative models to avoid data leakage; calibration and drift monitoring.</li>
            <li>Role-based access control and an append-only audit trail (demonstrated in this prototype).</li>
          </ul>
        </Card>
        <Card title="Impact alignment">
          <div className="sdgs">
            {[
              ['SDG 3', 'Good health & well-being'],
              ['SDG 8', 'Decent work & economic growth'],
              ['SDG 9', 'Industry, innovation & infrastructure'],
              ['SDG 10', 'Reduced inequalities'],
              ['SDG 17', 'Partnerships for the goals'],
            ].map(([a, b]) => (
              <div key={a} className="sdg">
                <Badge tone="teal">{a}</Badge> {b}
              </div>
            ))}
          </div>
        </Card>
      </div>
    </>
  );
}
