import { useMemo, useState } from 'react';
import { useStore } from '../lib/store.jsx';
import { PageHeader, Card, Stat, Table, SimNote, Segmented, Field, NumberInput } from '../components/ui.jsx';
import { BarChart, PALETTE } from '../components/charts.jsx';
import { projection, SCENARIOS, DEFAULT_PROJECTION } from '../lib/finance.js';
import { num } from '../lib/util.js';
import { exportCSV } from '../lib/export.js';

const m = (v) => `Rp${num(v)} mn`;

export default function Projections() {
  const { data, act } = useStore();
  const [draft, setDraft] = useState(() => structuredClone(data.projection));
  const [sc, setSc] = useState('moderate');
  const valid = Number.isFinite(draft.subscription) && Number.isFinite(draft.implementation) && draft.years.every((y) => Number.isFinite(y.hospitals) && Number.isFinite(y.costs));
  const rows = useMemo(() => (valid ? projection(draft, sc) : []), [draft, sc, valid]);
  const dirty = JSON.stringify(draft) !== JSON.stringify(data.projection);
  const be = rows.find((r) => r.surplus >= 0);
  const beCum = rows.find((r) => r.cumulative >= 0);
  const last = rows.at(-1);

  const sens = useMemo(() => {
    if (!valid) return [];
    const variants = [
      ['Base', draft],
      ['Subscription −20%', { ...draft, subscription: draft.subscription * 0.8 }],
      ['Subscription +20%', { ...draft, subscription: draft.subscription * 1.2 }],
      ['Hospitals −20%', { ...draft, years: draft.years.map((y) => ({ ...y, hospitals: Math.round(y.hospitals * 0.8) })) }],
      ['Costs +20%', { ...draft, years: draft.years.map((y) => ({ ...y, costs: y.costs * 1.2 })) }],
    ];
    return variants.map(([label, a]) => {
      const p = projection(a, sc);
      return { id: label, label, revenue: p.at(-1).revenue, cumulative: p.at(-1).cumulative, be: p.find((r) => r.surplus >= 0)?.year || '> 2031' };
    });
  }, [draft, sc, valid]);

  const setYear = (i, k) => (v) => setDraft((d) => ({ ...d, years: d.years.map((y, j) => (j === i ? { ...y, [k]: v } : y)) }));

  return (
    <>
      <PageHeader
        tag="Business model"
        title="Five-year financial projection"
        subtitle="Revenue = active hospitals × annual subscription + new hospitals × implementation fee (IDR million)"
        actions={
          <button
            type="button"
            className="btn ghost"
            onClick={() =>
              exportCSV(
                `projection-${sc}.csv`,
                [
                  { label: 'year', key: 'year' },
                  { label: 'active_hospitals', key: 'hospitals' },
                  { label: 'new_hospitals', key: 'newHospitals' },
                  { label: 'revenue_idr_mn', key: 'revenue' },
                  { label: 'costs_idr_mn', key: 'costs' },
                  { label: 'surplus_idr_mn', key: 'surplus' },
                  { label: 'cumulative_idr_mn', key: 'cumulative' },
                  { label: 'arr_idr_mn', key: 'arr' },
                ],
                rows,
              )
            }
          >
            Export CSV
          </button>
        }
      />
      <SimNote>Illustrative assumptions: no churn, full-year subscription recognition. Surplus = revenue − cost (simplified, not audited profit). Projections are not actual revenue.</SimNote>
      <div className="mb">
        <Segmented value={sc} onChange={setSc} options={Object.entries(SCENARIOS).map(([k, v]) => [k, v.label])} />
      </div>
      {last && (
        <div className="stats-grid">
          <Stat label={`Revenue ${last.year}`} value={m(last.revenue)} tone="teal" sub={`${last.hospitals} active hospitals`} />
          <Stat label={`ARR ${last.year}`} value={m(last.arr)} tone="navy" />
          <Stat label="First year with annual surplus" value={be ? be.year : '> 2031'} tone={be ? 'green' : 'red'} />
          <Stat label="Cumulative break-even" value={beCum ? beCum.year : '> 2031'} sub={`Cumulative ${last.year}: ${m(last.cumulative)}`} tone="gold" />
        </div>
      )}
      <div className="grid-2-1">
        <Card tour="proj-chart" title="Revenue, cost and cumulative surplus">
          <BarChart
            labels={rows.map((r) => String(r.year))}
            series={[
              { name: 'Revenue', color: PALETTE.teal, values: rows.map((r) => r.revenue) },
              { name: 'Costs', color: PALETTE.navy, values: rows.map((r) => r.costs) },
            ]}
            lineSeries={[{ name: 'Cumulative surplus', color: PALETTE.gold, values: rows.map((r) => r.cumulative) }]}
            yFormat={(v) => num(v)}
          />
        </Card>
        <Card title="Assumptions" subtitle="Edit, then save to keep them">
          <div className="form-grid">
            <Field label="Subscription / hospital / year">
              <NumberInput value={draft.subscription} onChange={(v) => setDraft({ ...draft, subscription: v })} suffix="mn" />
            </Field>
            <Field label="Implementation / new hospital">
              <NumberInput value={draft.implementation} onChange={(v) => setDraft({ ...draft, implementation: v })} suffix="mn" />
            </Field>
          </div>
          <table className="table dense">
            <thead>
              <tr>
                <th>Year</th>
                <th>Hospitals</th>
                <th>Costs (mn)</th>
              </tr>
            </thead>
            <tbody>
              {draft.years.map((y, i) => (
                <tr key={y.year}>
                  <td>{y.year}</td>
                  <td>
                    <NumberInput value={y.hospitals} onChange={setYear(i, 'hospitals')} min={0} />
                  </td>
                  <td>
                    <NumberInput value={y.costs} onChange={setYear(i, 'costs')} min={0} step={50} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="row-end">
            <button type="button" className="btn ghost sm" onClick={() => setDraft(structuredClone(DEFAULT_PROJECTION))}>
              Proposal defaults
            </button>
            <button type="button" className="btn primary sm" disabled={!dirty || !valid} onClick={() => act('projection.update', 'Projection assumptions updated', (s) => (s.projection = structuredClone(draft)))}>
              Save
            </button>
          </div>
        </Card>
      </div>
      <div className="grid-2">
        <Card title={`Projection table — ${SCENARIOS[sc].label}`}>
          <Table
            dense
            rowKey="year"
            rows={rows}
            columns={[
              { key: 'year', label: 'Year', nosort: true },
              { key: 'hospitals', label: 'Hospitals', align: 'right', nosort: true },
              { key: 'revenue', label: 'Revenue', align: 'right', nosort: true, render: (r) => num(r.revenue) },
              { key: 'costs', label: 'Costs', align: 'right', nosort: true, render: (r) => num(r.costs) },
              { key: 'surplus', label: 'Surplus', align: 'right', nosort: true, render: (r) => <span className={r.surplus < 0 ? 'neg' : 'pos'}>{num(r.surplus)}</span> },
              { key: 'cumulative', label: 'Cumulative', align: 'right', nosort: true, render: (r) => <span className={r.cumulative < 0 ? 'neg' : 'pos'}>{num(r.cumulative)}</span> },
            ]}
          />
        </Card>
        <Card title="Sensitivity analysis" subtitle={`Effect on ${last?.year ?? ''} figures (IDR million)`}>
          <Table
            dense
            rows={sens}
            columns={[
              { key: 'label', label: 'Case', nosort: true },
              { key: 'revenue', label: 'Revenue', align: 'right', nosort: true, render: (r) => num(r.revenue) },
              { key: 'cumulative', label: 'Cumulative surplus', align: 'right', nosort: true, render: (r) => <span className={r.cumulative < 0 ? 'neg' : 'pos'}>{num(r.cumulative)}</span> },
              { key: 'be', label: 'First surplus year', align: 'right', nosort: true },
            ]}
          />
        </Card>
      </div>
    </>
  );
}
