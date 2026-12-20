import { useMemo, useState } from 'react';
import { useStore } from '../lib/store.jsx';
import { PageHeader, Card, Stat, Table, SimNote, Field, NumberInput } from '../components/ui.jsx';
import { BarChart, LineChart, PALETTE } from '../components/charts.jsx';
import { cashFlowForecast } from '../lib/finance.js';
import { rpMn, fmtDate, sum } from '../lib/util.js';
import { exportCSV } from '../lib/export.js';

export default function CashFlow() {
  const { data } = useStore();
  const [opening, setOpening] = useState(data.hospital.openingCash / 1e6);
  const [lagB, setLagB] = useState(45);
  const [lagP, setLagP] = useState(30);
  const [buffer, setBuffer] = useState(1000);
  const ok = [opening, lagB, lagP, buffer].every(Number.isFinite);
  const fc = useMemo(
    () => (ok ? cashFlowForecast(data, { openingCash: opening * 1e6, lag: { BPJS: lagB, 'Private insurance': lagP, 'Self-pay / corporate': 7 } }) : []),
    [data, opening, lagB, lagP, ok],
  );
  const minCash = fc.length ? Math.min(...fc.map((b) => b.closing)) : 0;
  const breach = fc.filter((b) => b.closing < buffer * 1e6);

  return (
    <>
      <PageHeader
        tag="FinTech"
        title="Hospital cash flow forecast"
        subtitle="12-week view of cardiac-surgery claim receipts versus device invoice payments"
        actions={
          <button
            type="button"
            className="btn ghost"
            onClick={() =>
              exportCSV(
                'cashflow.csv',
                [
                  { label: 'week', key: 'week' },
                  { label: 'week_start', key: 'start' },
                  { label: 'inflow', value: (b) => Math.round(b.inflow) },
                  { label: 'outflow', value: (b) => Math.round(b.outflow) },
                  { label: 'net', value: (b) => Math.round(b.net) },
                  { label: 'closing_cash', value: (b) => Math.round(b.closing) },
                ],
                fc,
              )
            }
          >
            Export CSV
          </button>
        }
      />
      <SimNote>Scope is limited to the cardiac-surgery service in the synthetic dataset. Opening cash and payer lags are editable assumptions.</SimNote>
      <div className="grid-1-2">
        <Card title="Assumptions">
          <div className="form-grid one">
            <Field label="Opening cash (IDR million)">
              <NumberInput value={opening} onChange={setOpening} step={100} />
            </Field>
            <Field label="BPJS payment lag (days after submission)">
              <NumberInput value={lagB} onChange={setLagB} min={0} max={180} />
            </Field>
            <Field label="Private insurer lag (days)">
              <NumberInput value={lagP} onChange={setLagP} min={0} max={180} />
            </Field>
            <Field label="Minimum cash buffer (IDR million)">
              <NumberInput value={buffer} onChange={setBuffer} step={100} />
            </Field>
          </div>
        </Card>
        <div className="stack">
          <div className="stats-grid three">
            <Stat label="Expected inflows (12 wk)" value={rpMn(sum(fc, (b) => b.inflow))} tone="green" />
            <Stat label="Invoice outflows (12 wk)" value={rpMn(sum(fc, (b) => b.outflow))} tone="red" />
            <Stat label="Lowest closing cash" value={rpMn(minCash)} tone={breach.length ? 'amber' : 'teal'} sub={breach.length ? `${breach.length} week(s) below buffer` : 'Above buffer'} />
          </div>
          <Card title="Weekly inflow vs outflow (IDR million)">
            <BarChart
              labels={fc.map((b) => `W${b.week}`)}
              series={[
                { name: 'Inflow (claims)', color: PALETTE.emerald, values: fc.map((b) => b.inflow / 1e6) },
                { name: 'Outflow (invoices)', color: PALETTE.red, values: fc.map((b) => b.outflow / 1e6) },
              ]}
              yFormat={(v) => Math.round(v).toLocaleString('en-US')}
            />
          </Card>
        </div>
      </div>
      <div className="grid-2">
        <Card tour="cf-chart" title="Projected closing cash (IDR million)">
          <LineChart
            labels={fc.map((b) => `W${b.week}`)}
            series={[{ name: 'Closing cash', color: PALETTE.navy, values: fc.map((b) => b.closing / 1e6) }]}
            refLines={[{ value: buffer, label: 'Buffer', color: PALETTE.gold }]}
            yFormat={(v) => Math.round(v).toLocaleString('en-US')}
            areaFirst
          />
          {breach.length > 0 && (
            <p className="small">
              Weeks below buffer could be covered by supplier-side early payment (the hospital keeps its original due dates) — see <a href="#/app/supply">supply chain financing</a>.
            </p>
          )}
        </Card>
        <Card title="Weekly detail">
          <Table
            dense
            rowKey="week"
            rows={fc}
            columns={[
              { key: 'week', label: 'Week', nosort: true, render: (b) => `W${b.week} · ${fmtDate(b.start)}` },
              { key: 'inflow', label: 'In', align: 'right', nosort: true, render: (b) => rpMn(b.inflow) },
              { key: 'outflow', label: 'Out', align: 'right', nosort: true, render: (b) => rpMn(b.outflow) },
              { key: 'net', label: 'Net', align: 'right', nosort: true, render: (b) => <span className={b.net < 0 ? 'neg' : 'pos'}>{rpMn(b.net)}</span> },
              { key: 'closing', label: 'Closing', align: 'right', nosort: true, render: (b) => rpMn(b.closing) },
            ]}
          />
        </Card>
      </div>
    </>
  );
}
