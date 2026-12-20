import { useMemo } from 'react';
import { useStore } from '../lib/store.jsx';
import { useDerived } from '../lib/derived.js';
import { PageHeader, Card, Stat, StatusBadge, Table, SimNote } from '../components/ui.jsx';
import { BarChart, Donut, PALETTE } from '../components/charts.jsx';
import { rpMn, pct, monthKey, fmtMonth, fmtDate, diffDays, sum, mean } from '../lib/util.js';
import { CLAIM_STATUS_LABEL } from '../lib/claims.js';
import { icuForecast, invoiceTotal, threeWayMatch } from '../lib/finance.js';

export default function Dashboard() {
  const { data } = useStore();
  const d = useDerived();
  const anchor = data.meta.anchorDate;

  const m = useMemo(() => {
    const months = [];
    for (let i = 5; i >= 0; i -= 1) {
      const dt = new Date(Date.UTC(+anchor.slice(0, 4), +anchor.slice(5, 7) - 1 - i, 1));
      months.push(dt.toISOString().slice(0, 7));
    }
    const discharged = data.episodes.filter((e) => e.status === 'discharged');
    const byMonth = months.map((k) => {
      const eps = discharged.filter((e) => monthKey(e.dischargeDate) === k);
      return { k, n: eps.length, cost: sum(eps, (e) => d.ep[e.id].cost), reimb: sum(eps, (e) => d.ep[e.id].reimbursement) };
    });
    const inHouse = data.episodes.filter((e) => e.status === 'icu' || e.status === 'ward');
    const scheduled = data.episodes.filter((e) => e.status === 'scheduled');
    const statusCount = {};
    data.claims.forEach((c) => (statusCount[c.status] = (statusCount[c.status] || 0) + 1));
    const outstanding = data.claims.filter((c) => ['submitted', 'pending'].includes(c.status));
    const actionClaims = data.claims.filter((c) => ['draft', 'pending'].includes(c.status) && d.claim[c.id] && !d.claim[c.id].ready);
    const icu = icuForecast(data);
    const unpaidInv = data.invoices.filter((i) => !i.paidDate);
    const eligible = unpaidInv.filter((inv) => {
      const po = data.purchaseOrders.find((p) => p.id === inv.poId);
      return threeWayMatch(po, inv).matched && !data.financing.some((f) => f.invoiceId === inv.id && f.status !== 'declined');
    });
    const payer = {};
    data.episodes.forEach((e) => (payer[e.payer] = (payer[e.payer] || 0) + 1));
    return { byMonth, inHouse, scheduled, statusCount, outstanding, actionClaims, icu, unpaidInv, eligible, payer, discharged };
  }, [data, d, anchor]);

  const gap6 = sum(m.byMonth, (x) => x.reimb - x.cost);
  const peakIcu = Math.max(...m.icu.map((x) => x.beds));
  const overDays = m.icu.filter((x) => x.over);

  const statusColors = { draft: PALETTE.slate, ready: PALETTE.teal, submitted: PALETTE.navy, pending: PALETTE.gold, paid: PALETTE.emerald, rejected: PALETTE.red, void: '#CBD5E1' };

  return (
    <>
      <PageHeader tag="Overview" title="Executive dashboard" subtitle={`${data.hospital.name} · adult cardiac surgery (CABG) service`} />
      <SimNote>All figures are computed live from the synthetic demonstration dataset. They are not real hospital results.</SimNote>

      <div className="stats-grid" data-tour="dash-kpis">
        <Stat label="In-house now (ICU / ward)" value={`${m.inHouse.filter((e) => e.status === 'icu').length} / ${m.inHouse.filter((e) => e.status === 'ward').length}`} sub={`${m.scheduled.length} CABG scheduled · next 14 days`} />
        <Stat
          label="Avg predicted cost · scheduled cases"
          value={rpMn(mean(m.scheduled, (e) => d.ep[e.id].pre.total))}
          sub="CABG SmartCost, pre-operative model"
          tone="teal"
        />
        <Stat label="Reimbursement gap · last 6 months" value={rpMn(gap6)} sub="Expected reimbursement − cost, discharged episodes" tone={gap6 < 0 ? 'red' : 'green'} />
        <Stat
          label="Claims receivable"
          value={rpMn(sum(m.outstanding, (c) => c.expectedAmount))}
          sub={`${m.outstanding.length} submitted / returned claims`}
          tone="navy"
        />
        <Stat label="Claims needing action" value={m.actionClaims.length} sub="High-severity issues · human review" tone={m.actionClaims.length ? 'amber' : 'green'} />
        <Stat label="ICU peak next 14 days" value={`${peakIcu} / ${data.hospital.icuBeds} beds`} sub={overDays.length ? `${overDays.length} day(s) over capacity` : 'Within capacity'} tone={overDays.length ? 'red' : 'green'} />
        <Stat label="Supplier invoices unpaid" value={rpMn(sum(m.unpaidInv, invoiceTotal))} sub={`${m.unpaidInv.length} invoices`} />
        <Stat label="Eligible for partner financing" value={rpMn(sum(m.eligible, invoiceTotal))} sub={`${m.eligible.length} three-way matched invoices`} tone="gold" />
      </div>

      <div className="grid-2-1">
        <Card title="Cost vs expected reimbursement" subtitle="Discharged CABG episodes by discharge month (IDR million)">
          <BarChart
            labels={m.byMonth.map((x) => fmtMonth(x.k))}
            series={[
              { name: 'Cost', color: PALETTE.navy, values: m.byMonth.map((x) => x.cost / 1e6) },
              { name: 'Expected reimbursement', color: PALETTE.teal, values: m.byMonth.map((x) => x.reimb / 1e6) },
            ]}
            yFormat={(v) => Math.round(v).toLocaleString('en-US')}
          />
        </Card>
        <Card title="Claim pipeline" subtitle={`${data.claims.length} claims`}>
          <Donut
            data={Object.entries(m.statusCount).map(([k, v]) => ({ label: CLAIM_STATUS_LABEL[k], value: v, color: statusColors[k] }))}
            center={[String(m.statusCount.paid || 0), 'paid']}
          />
        </Card>
      </div>

      <div className="grid-2">
        <Card title="Claims needing action" subtitle="Highest-severity issues first — open CardioClaim AI to resolve" right={<a href="#/app/claims" className="btn sm ghost">Open claims →</a>}>
          <Table
            dense
            maxRows={6}
            rows={m.actionClaims}
            columns={[
              { key: 'id', label: 'Claim' },
              { key: 'payer', label: 'Payer' },
              { key: 'status', label: 'Status', render: (c) => <StatusBadge status={c.status} label={CLAIM_STATUS_LABEL[c.status]} /> },
              { key: 'issue', label: 'Top issue', nosort: true, render: (c) => d.claim[c.id].issues[0]?.title },
            ]}
            onRowClick={(c) => (window.location.hash = `#/app/claims/${c.id}`)}
            empty="No blocking issues."
          />
        </Card>
        <Card title="Upcoming surgery & ICU load" subtitle="Scheduled CABG, predicted ICU days (pre-op model)" right={<a href="#/app/icu" className="btn sm ghost">ICU planning →</a>}>
          <Table
            dense
            maxRows={6}
            rows={m.scheduled}
            columns={[
              { key: 'surgeryDate', label: 'Date', render: (e) => `${fmtDate(e.surgeryDate)} (+${diffDays(e.surgeryDate, anchor)}d)` },
              { key: 'id', label: 'Episode' },
              { key: 'euro', label: 'EuroSCORE II', align: 'right', render: (e) => e.patient.euroscore.toFixed(2), sort: (e) => e.patient.euroscore },
              { key: 'icu', label: 'ICU days', align: 'right', render: (e) => d.ep[e.id].pre.res.icuDays.toFixed(1), sort: (e) => d.ep[e.id].pre.res.icuDays },
              { key: 'cost', label: 'Predicted cost', align: 'right', render: (e) => rpMn(d.ep[e.id].pre.total), sort: (e) => d.ep[e.id].pre.total },
            ]}
            onRowClick={(e) => (window.location.hash = `#/app/episodes/${e.id}`)}
          />
        </Card>
      </div>

      <Card title="Payer mix" subtitle="All episodes in dataset">
        <div className="payer-bars">
          {Object.entries(m.payer).map(([k, v]) => (
            <div key={k} className="payer-row">
              <span>{k}</span>
              <div className="progress">
                <div className="progress-fill tone-teal" style={{ width: pct(v / data.episodes.length) }} />
              </div>
              <b>{pct(v / data.episodes.length)}</b>
            </div>
          ))}
        </div>
      </Card>
    </>
  );
}
