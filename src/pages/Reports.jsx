import { useMemo, useState } from 'react';
import { useStore } from '../lib/store.jsx';
import { useDerived } from '../lib/derived.js';
import { PageHeader, Card, Stat, Table, SimNote, Select } from '../components/ui.jsx';
import { rpMn, fmtMonth, monthKey, sum, mean, pct, fmtDate } from '../lib/util.js';
import { exportCSV, printPage } from '../lib/export.js';
import { invoiceTotal } from '../lib/finance.js';
import { LogoMark } from '../components/Logo.jsx';

export default function Reports() {
  const { data, act } = useStore();
  const d = useDerived();
  const months = useMemo(() => [...new Set(data.episodes.filter((e) => e.dischargeDate).map((e) => monthKey(e.dischargeDate)))].sort().reverse(), [data]);
  const [month, setMonth] = useState(months[1] || months[0]);

  const r = useMemo(() => {
    const eps = data.episodes.filter((e) => e.dischargeDate && monthKey(e.dischargeDate) === month);
    const claims = data.claims.filter((c) => c.status !== 'void' && eps.some((e) => e.id === c.episodeId));
    const paidInMonth = data.claims.filter((c) => c.paidDate && monthKey(c.paidDate) === month);
    const inv = data.invoices.filter((i) => monthKey(i.date) === month);
    const byPayer = ['BPJS', 'Private insurance', 'Self-pay / corporate'].map((p) => {
      const x = eps.filter((e) => e.payer === p);
      return { id: p, payer: p, n: x.length, cost: sum(x, (e) => d.ep[e.id].cost), reimb: sum(x, (e) => d.ep[e.id].reimbursement) };
    });
    return {
      eps,
      claims,
      paidInMonth,
      inv,
      byPayer,
      cost: sum(eps, (e) => d.ep[e.id].cost),
      reimb: sum(eps, (e) => d.ep[e.id].reimbursement),
      los: mean(eps, (e) => e.outcome.losDays),
      icu: mean(eps, (e) => e.outcome.icuDays),
      pred: sum(eps, (e) => d.ep[e.id].pre.total),
    };
  }, [data, d, month]);

  const datasets = [
    ['Episodes', 'episodes.csv', data.episodes, [
      { label: 'episode_id', key: 'id' }, { label: 'pseudonym', key: 'mrn' }, { label: 'status', key: 'status' }, { label: 'payer', key: 'payer' },
      { label: 'surgery_date', key: 'surgeryDate' }, { label: 'discharge_date', key: 'dischargeDate' },
      { label: 'age', value: (e) => e.patient.age }, { label: 'euroscore_ii', value: (e) => e.patient.euroscore }, { label: 'lvef', value: (e) => e.patient.lvef },
      { label: 'egfr', value: (e) => e.patient.egfr }, { label: 'urgency', value: (e) => e.patient.urgency }, { label: 'grafts', value: (e) => e.patient.grafts },
      { label: 'technique', value: (e) => e.patient.technique }, { label: 'predicted_cost', value: (e) => Math.round(d.ep[e.id].pre.total) }, { label: 'actual_cost', value: (e) => e.outcome?.actualCost ?? '' },
    ]],
    ['Claims', 'claims.csv', data.claims, [
      { label: 'claim_id', key: 'id' }, { label: 'episode_id', key: 'episodeId' }, { label: 'payer', key: 'payer' }, { label: 'status', key: 'status' },
      { label: 'score', value: (c) => d.claim[c.id]?.score }, { label: 'expected', key: 'expectedAmount' }, { label: 'paid', key: 'paidAmount' },
    ]],
    ['Supplier invoices', 'invoices.csv', data.invoices, [
      { label: 'invoice', key: 'id' }, { label: 'po', key: 'poId' }, { label: 'supplier', key: 'supplierId' }, { label: 'date', key: 'date' }, { label: 'due', key: 'dueDate' },
      { label: 'amount', value: invoiceTotal }, { label: 'paid_date', key: 'paidDate' },
    ]],
    ['Financing requests', 'financing.csv', data.financing, [
      { label: 'request', key: 'id' }, { label: 'invoice', key: 'invoiceId' }, { label: 'supplier', key: 'supplierId' }, { label: 'status', key: 'status' },
      { label: 'advance_rate', key: 'advanceRate' }, { label: 'annual_rate', key: 'annualRate' }, { label: 'tenor_days', key: 'tenorDays' },
    ]],
    ['Audit trail', 'audit.csv', data.audit, [
      { label: 'timestamp', key: 'ts' }, { label: 'user', key: 'user' }, { label: 'role', key: 'role' }, { label: 'action', key: 'action' }, { label: 'detail', key: 'detail' },
    ]],
  ];

  return (
    <>
      <PageHeader
        tag="Financial reporting"
        title="Reports & export"
        subtitle="Monthly cardiac-surgery financial report · CSV (opens in Excel) and PDF via print"
        actions={
          <>
            <Select value={month} onChange={setMonth} options={months.map((m) => [m, fmtMonth(m)])} />
            <button
              type="button"
              className="btn primary"
              onClick={() => {
                act('report.print', `Monthly report ${month} exported to PDF`);
                printPage();
              }}
            >
              Export PDF
            </button>
          </>
        }
      />
      <div className="print-only print-head">
        <LogoMark size={28} /> <b>BTKV-FinAI 360 — Monthly financial report {fmtMonth(month)}</b> · {data.hospital.name} · generated {fmtDate(data.meta.anchorDate)} · SYNTHETIC DATA
      </div>
      <SimNote>Report built from the synthetic dataset — for demonstration only.</SimNote>
      <div className="stats-grid">
        <Stat label="Discharged episodes" value={r.eps.length} sub={`Avg LOS ${r.los.toFixed(1)} d · ICU ${r.icu.toFixed(1)} d`} />
        <Stat label="Total cost" value={rpMn(r.cost)} sub={`Predicted pre-op: ${rpMn(r.pred)}`} tone="navy" />
        <Stat label="Expected reimbursement" value={rpMn(r.reimb)} tone="teal" sub={`Coverage ${pct(r.reimb / (r.cost || 1))}`} />
        <Stat label="Gap" value={rpMn(r.reimb - r.cost)} tone={r.reimb - r.cost < 0 ? 'red' : 'green'} />
        <Stat label="Claims for these episodes" value={r.claims.length} sub={`${r.claims.filter((c) => c.status === 'paid').length} paid`} />
        <Stat label="Claim cash received this month" value={rpMn(sum(r.paidInMonth, (c) => c.paidAmount || 0))} sub={`${r.paidInMonth.length} payments`} tone="green" />
        <Stat label="Supplier invoices issued" value={rpMn(sum(r.inv, invoiceTotal))} sub={`${r.inv.length} invoices`} />
        <Stat label="Prediction error (month)" value={pct(Math.abs(r.pred - r.cost) / (r.cost || 1), 1)} sub="|predicted − actual| / actual, aggregate" />
      </div>
      <Card title="By payer">
        <Table
          dense
          rows={r.byPayer}
          columns={[
            { key: 'payer', label: 'Payer', nosort: true },
            { key: 'n', label: 'Episodes', align: 'right', nosort: true },
            { key: 'cost', label: 'Cost', align: 'right', nosort: true, render: (x) => rpMn(x.cost) },
            { key: 'reimb', label: 'Expected reimbursement', align: 'right', nosort: true, render: (x) => rpMn(x.reimb) },
            { key: 'gap', label: 'Gap', align: 'right', nosort: true, render: (x) => <span className={x.reimb - x.cost < 0 ? 'neg' : 'pos'}>{rpMn(x.reimb - x.cost)}</span> },
          ]}
        />
      </Card>
      <Card title="Data export" subtitle="CSV files with UTF-8 BOM (open directly in Microsoft Excel). Each file starts with a synthetic-data banner row." className="no-print">
        <div className="export-grid">
          {datasets.map(([label, file, rows, cols]) => (
            <button
              key={file}
              type="button"
              className="btn ghost"
              onClick={() => {
                act('export.csv', `${file} exported (${rows.length} rows)`);
                exportCSV(file, cols, rows);
              }}
            >
              ⤓ {label} <span className="muted small">({rows.length})</span>
            </button>
          ))}
        </div>
      </Card>
    </>
  );
}
