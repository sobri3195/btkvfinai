import { useMemo, useState } from 'react';
import { useStore } from '../lib/store.jsx';
import { PageHeader, Card, Stat, SimNote, Segmented, Field, NumberInput, Select, Table } from '../components/ui.jsx';
import { BarChart, ContributionBars, PALETTE } from '../components/charts.jsx';
import { PatientForm } from './Episodes.jsx';
import { predictCost, explainCost, simulateCost, histogram, mape, REF_PATIENT, REF_INTRA, expectedReimbursement } from '../lib/models.js';
import { rpMn, pct, mean } from '../lib/util.js';
import { printPage } from '../lib/export.js';

export default function SmartCost({ param }) {
  const { data, act } = useStore();
  const source = param ? data.episodes.find((e) => e.id === param) : null;
  const [p, setP] = useState(() => (source ? { ...source.patient } : { ...REF_PATIENT }));
  const [phase, setPhase] = useState('preop');
  const [intra, setIntra] = useState(() => (source?.intra ? { ...source.intra } : { ...REF_INTRA }));
  const [payer, setPayer] = useState(source?.payer || 'BPJS');

  const valid = [p.age, p.bmi, p.egfr, p.lvef, p.euroscore, p.grafts].every(Number.isFinite) && (phase === 'preop' || [intra.cpbMin, intra.bleedingMl].every(Number.isFinite));

  const r = useMemo(() => {
    if (!valid) return null;
    const opts = { phase, intra, rates: data.rates };
    const pred = predictCost(p, opts);
    const ex = explainCost(p, opts);
    const sim = simulateCost(p, { ...opts, n: 1500 });
    const fakeEp = { payer, patient: p, outcome: null };
    const tariff = expectedReimbursement(fakeEp, pred.total, data.tariffs);
    const hist = histogram(sim.totals, 22);
    const variants = [
      ['As entered', p],
      ['Off-pump instead', { ...p, technique: 'off-pump' }],
      ['On-pump instead', { ...p, technique: 'on-pump' }],
      ['If urgent', { ...p, urgency: 'urgent' }],
      ['If emergency', { ...p, urgency: 'emergency' }],
      ['One graft fewer', { ...p, grafts: Math.max(1, p.grafts - 1) }],
    ]
      .filter(([l, v], i, arr) => i === 0 || JSON.stringify(v) !== JSON.stringify(arr[0][1]))
      .map(([label, v]) => {
        const c = predictCost(v, opts);
        return { id: label, label, total: c.total, icu: c.res.icuDays, los: c.res.losDays, delta: c.total - pred.total };
      });
    return { pred, ex, sim, tariff, hist, variants, pExceed: sim.probAbove(tariff) };
  }, [p, phase, intra, payer, data.rates, data.tariffs, valid]);

  const perf = useMemo(() => {
    const dis = data.episodes.filter((e) => e.status === 'discharged');
    const pre = dis.map((e) => ({ actual: e.outcome.actualCost, predicted: predictCost(e.patient, { rates: data.rates }).total }));
    const post = dis.map((e) => ({ actual: e.outcome.actualCost, predicted: predictCost(e.patient, { phase: 'postop', intra: e.intra, rates: data.rates }).total }));
    return { n: dis.length, mapePre: mape(pre), mapePost: mape(post), bias: mean(pre, (x) => (x.predicted - x.actual) / x.actual) };
  }, [data]);

  return (
    <>
      <PageHeader
        tag="MVP module 1"
        title="CABG SmartCost"
        subtitle={source ? `Loaded from ${source.id} (${source.mrn}) — edit any value to run what-if scenarios` : 'Scenario-based cost prediction for coronary artery bypass grafting'}
        actions={
          <>
            <button
              type="button"
              className="btn ghost"
              onClick={() => {
                act('smartcost.print', `Printed SmartCost estimate${source ? ` for ${source.id}` : ''}`);
                printPage();
              }}
            >
              Export PDF
            </button>
          </>
        }
      />
      <SimNote>Coefficients are illustrative assumptions, not a trained model. Unit costs are editable in Data &amp; settings. For planning and counselling only — never to deny care.</SimNote>

      <div className="grid-1-2">
        <div className="stack">
          <Card title="Inputs">
            <Segmented
              value={phase}
              onChange={setPhase}
              options={[
                ['preop', 'Pre-operative model'],
                ['postop', 'Post-operative update'],
              ]}
            />
            <p className="tiny muted mt-sm">
              {phase === 'preop'
                ? 'Uses only variables known before surgery (no leakage from intra-operative data).'
                : 'Adds intra/post-operative observations. Use only after surgery — never to compare with pre-op performance.'}
            </p>
            <PatientForm value={p} onChange={setP} />
            {phase === 'postop' && (
              <div className="form-grid">
                <Field label="CPB duration (min)">
                  <NumberInput value={intra.cpbMin} onChange={(v) => setIntra({ ...intra, cpbMin: v })} min={0} />
                </Field>
                <Field label="Bleeding 12 h (mL)">
                  <NumberInput value={intra.bleedingMl} onChange={(v) => setIntra({ ...intra, bleedingMl: v })} min={0} />
                </Field>
              </div>
            )}
            <div className="form-grid">
              <Field label="Payer (for reimbursement comparison)">
                <Select value={payer} onChange={setPayer} options={['BPJS', 'Private insurance', 'Self-pay / corporate']} />
              </Field>
            </div>
          </Card>
        </div>

        <div className="stack">
          {!r ? (
            <Card>Complete all inputs to see the prediction.</Card>
          ) : (
            <>
              <div className="stats-grid three" data-tour="sc-band">
                <Stat label="Predicted cost (expected value)" value={rpMn(r.pred.total)} sub={`LOS ${r.pred.res.losDays.toFixed(1)} d · ICU ${r.pred.res.icuDays.toFixed(1)} d`} tone="teal" />
                <Stat label="Scenario band P10 – P90" value={`${rpMn(r.sim.p10, 0)} – ${rpMn(r.sim.p90, 0)}`} sub={`Median ${rpMn(r.sim.p50)} · 1,500 simulations`} tone="navy" />
                <Stat
                  label={payer === 'BPJS' ? 'Synthetic package tariff' : 'Expected reimbursement'}
                  value={rpMn(r.tariff)}
                  sub={`P(cost > reimbursement) = ${pct(r.pExceed)}`}
                  tone={r.pExceed > 0.5 ? 'red' : 'green'}
                />
              </div>
              <Card title="Cost distribution" subtitle="Monte-Carlo simulation of ICU/ward/ventilation variability and complication events (IDR million)">
                <BarChart
                  height={200}
                  labels={r.hist.map((h) => ((h.x0 + h.x1) / 2e6).toFixed(0))}
                  series={[
                    {
                      name: 'Simulations',
                      color: PALETTE.teal,
                      colors: r.hist.map((h) => ((h.x0 + h.x1) / 2 > r.tariff ? PALETTE.gold : PALETTE.teal)),
                      values: r.hist.map((h) => h.count),
                    },
                  ]}
                  yFormat={(v) => Math.round(v)}
                />
                <p className="tiny muted">Gold bars: simulated outcomes above the reimbursement reference.</p>
              </Card>
              <div className="grid-2">
                <Card tour="sc-explain" title="Explainable prediction" subtitle={`How this patient differs from the reference patient (${rpMn(r.ex.base)})`}>
                  <ContributionBars
                    format={(v) => rpMn(v)}
                    items={[
                      ...r.ex.contributions
                        .filter((c) => Math.abs(c.value) > 1000)
                        .map((c) => ({ label: c.label, value: c.value, sub: typeof c.patientValue === 'boolean' ? (c.patientValue ? 'yes' : 'no') : c.patientValue })),
                      ...(Math.abs(r.ex.interaction) > 50000 ? [{ label: 'Interactions', value: r.ex.interaction }] : []),
                    ]}
                  />
                  <p className="tiny muted">
                    Additive attribution (SHAP-style for this transparent model): contributions sum exactly to {rpMn(r.ex.total)}. Reference: 60 y, EuroSCORE II 1.5, LVEF 55%, eGFR 85, elective,
                    3 grafts, on-pump.
                  </p>
                </Card>
                <Card title="Cost breakdown">
                  <Table
                    dense
                    rowKey="key"
                    rows={r.pred.items}
                    columns={[
                      { key: 'label', label: 'Item', nosort: true },
                      { key: 'value', label: 'Amount', align: 'right', render: (i) => rpMn(i.value), nosort: true },
                      { key: 'share', label: 'Share', align: 'right', render: (i) => pct(i.value / r.pred.total), nosort: true },
                    ]}
                  />
                </Card>
              </div>
              <Card tour="sc-scenarios" title="Scenario comparison" subtitle="Same patient, one assumption changed">
                <Table
                  dense
                  rows={r.variants}
                  columns={[
                    { key: 'label', label: 'Scenario' },
                    { key: 'total', label: 'Predicted cost', align: 'right', render: (v) => rpMn(v.total) },
                    { key: 'delta', label: 'Δ vs entered', align: 'right', render: (v) => (Math.abs(v.delta) < 1 ? '—' : <span className={v.delta > 0 ? 'neg' : 'pos'}>{(v.delta > 0 ? '+' : '−') + rpMn(Math.abs(v.delta))}</span>) },
                    { key: 'icu', label: 'ICU d', align: 'right', render: (v) => v.icu.toFixed(1) },
                    { key: 'los', label: 'LOS d', align: 'right', render: (v) => v.los.toFixed(1) },
                  ]}
                />
                <p className="tiny muted">Technique and urgency are clinical decisions. This table only shows the financial implication of each scenario.</p>
              </Card>
            </>
          )}
          <Card title="Model check on the synthetic dataset" subtitle={`${perf.n} discharged synthetic episodes`}>
            <div className="stats-grid three">
              <Stat label="MAPE — pre-op model" value={pct(perf.mapePre, 1)} sub="Pilot target ≤ 15% on real data" />
              <Stat label="MAPE — post-op update" value={pct(perf.mapePost, 1)} />
              <Stat label="Mean bias (pre-op)" value={pct(perf.bias, 1)} />
            </div>
            <p className="tiny muted">
              Demonstrates the evaluation mechanism only. The synthetic “actuals” are generated from the same rules, so these numbers are NOT evidence of accuracy. Real validation requires
              lawfully obtained retrospective hospital data, a hold-out set, calibration and external validation.
            </p>
          </Card>
        </div>
      </div>
    </>
  );
}
