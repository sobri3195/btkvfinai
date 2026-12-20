import { useMemo } from 'react';
import { useStore } from '../lib/store.jsx';
import { useDerived } from '../lib/derived.js';
import { PageHeader, Card, Stat, Table, SimNote, Field, NumberInput, Badge } from '../components/ui.jsx';
import { BarChart, LineChart, PALETTE } from '../components/charts.jsx';
import { icuForecast } from '../lib/finance.js';
import { rpMn, fmtDate, sum, mean, monthKey, fmtMonth, addDays } from '../lib/util.js';

export default function IcuFinance() {
  const { data, act, session } = useStore();
  const d = useDerived();
  const fc = useMemo(() => icuForecast(data), [data]);
  const over = fc.filter((x) => x.over);
  const totalCost = sum(fc, (x) => x.cost);

  const affected = useMemo(() => {
    const overDates = new Set(over.map((o) => o.date));
    return data.episodes
      .filter((e) => e.status === 'scheduled' && e.patient.urgency === 'elective')
      .filter((e) => {
        const icu = Math.ceil(d.ep[e.id].pre.res.icuDays);
        for (let i = 0; i < icu; i += 1) {
          if (overDates.has(addDays(e.surgeryDate, i))) return true;
        }
        return false;
      });
  }, [data, d, over]);

  const hist = useMemo(() => {
    const dis = data.episodes.filter((e) => e.status === 'discharged');
    const months = [...new Set(dis.map((e) => monthKey(e.surgeryDate)))].sort().slice(-6);
    return months.map((k) => {
      const eps = dis.filter((e) => monthKey(e.surgeryDate) === k);
      return {
        k,
        pred: mean(eps, (e) => d.ep[e.id].pre.res.icuDays),
        act: mean(eps, (e) => e.outcome.icuDays),
        icuCost: sum(eps, (e) => e.outcome.icuDays * data.rates.icuPerDay),
      };
    });
  }, [data, d]);

  return (
    <>
      <PageHeader tag="MVP module 3" title="CardioICU Finance" subtitle="ICU bed & ventilator demand forecast from the surgical schedule, with ICU cost projection" />
      <SimNote>Forecast uses pre-operative predictions only. Alerts support planning — rescheduling is a clinical and managerial decision made by people.</SimNote>
      <div className="stats-grid">
        <Stat label="ICU beds allocated (cardiac surgery)" value={data.hospital.icuBeds} sub={`${data.hospital.ventilators} ventilators`} />
        <Stat label="Occupied today" value={`${fc[0].beds} / ${data.hospital.icuBeds}`} tone={fc[0].over ? 'red' : 'green'} sub={`${fc[0].vents} on ventilator (predicted)`} />
        <Stat label="Days over capacity (14 d)" value={over.length} tone={over.length ? 'red' : 'green'} sub={over.length ? `Peak ${Math.max(...fc.map((x) => x.beds))} beds on ${fmtDate([...over].sort((a, b) => b.beds - a.beds)[0].date)}` : 'No conflict'} />
        <Stat label="Projected ICU cost (14 d)" value={rpMn(totalCost)} tone="teal" sub={`@ ${rpMn(data.rates.icuPerDay)} / bed-day`} />
      </div>

      <div className="grid-2-1">
        <Card tour="icu-chart" title="ICU bed demand — next 14 days" subtitle="Bars: predicted occupied beds · dashed: capacity">
          <BarChart
            labels={fc.map((x) => fmtDate(x.date).slice(0, 6))}
            series={[{ name: 'Beds needed', color: PALETTE.teal, colors: fc.map((x) => (x.over ? PALETTE.red : PALETTE.teal)), values: fc.map((x) => x.beds) }]}
            lineSeries={[{ name: 'Ventilators needed', color: PALETTE.gold, values: fc.map((x) => x.vents) }]}
            refLines={[{ value: data.hospital.icuBeds, label: `Capacity ${data.hospital.icuBeds}`, color: PALETTE.red }]}
            yFormat={(v) => Math.round(v * 10) / 10}
          />
        </Card>
        <Card title="Capacity settings">
          <Field label="ICU beds for cardiac surgery">
            <NumberInput
              value={data.hospital.icuBeds}
              min={1}
              max={40}
              disabled={session.role !== 'executive'}
              onChange={(v) => Number.isFinite(v) && v > 0 && act('icu.capacity', `ICU beds set to ${v}`, (s) => (s.hospital.icuBeds = Math.round(v)))}
            />
          </Field>
          <Field label="Ventilators">
            <NumberInput
              value={data.hospital.ventilators}
              min={1}
              max={40}
              disabled={session.role !== 'executive'}
              onChange={(v) => Number.isFinite(v) && v > 0 && act('icu.capacity', `Ventilators set to ${v}`, (s) => (s.hospital.ventilators = Math.round(v)))}
            />
          </Field>
          <p className="tiny muted">Executive role can edit. Changes are written to the audit trail.</p>
        </Card>
      </div>

      <div className="grid-2">
        <Card title="Elective cases overlapping over-capacity days" subtitle="Candidates for scheduling review (human decision)">
          <Table
            dense
            rows={affected}
            empty="No elective case overlaps an over-capacity day."
            onRowClick={(e) => (window.location.hash = `#/app/episodes/${e.id}`)}
            columns={[
              { key: 'id', label: 'Episode' },
              { key: 'surgeryDate', label: 'Surgery', render: (e) => fmtDate(e.surgeryDate) },
              { key: 'icu', label: 'Pred. ICU d', align: 'right', render: (e) => d.ep[e.id].pre.res.icuDays.toFixed(1) },
              { key: 'euro', label: 'EuroSCORE II', align: 'right', render: (e) => e.patient.euroscore.toFixed(2) },
            ]}
          />
          <p className="tiny muted">Urgent and emergency cases are never listed. Low predicted cost or risk is not a reason to delay care.</p>
        </Card>
        <Card title="Daily plan">
          <Table
            dense
            rowKey="date"
            rows={fc}
            columns={[
              { key: 'date', label: 'Date', render: (x) => fmtDate(x.date), nosort: true },
              { key: 'beds', label: 'Beds', align: 'right', render: (x) => (x.over ? <Badge tone="red">{x.beds}</Badge> : x.beds), nosort: true },
              { key: 'vents', label: 'Vent.', align: 'right', nosort: true },
              { key: 'cost', label: 'ICU cost', align: 'right', render: (x) => rpMn(x.cost), nosort: true },
              { key: 'patients', label: 'Episodes', render: (x) => x.patients.join(', '), nosort: true },
            ]}
          />
        </Card>
      </div>

      <div className="grid-2">
        <Card title="Predicted vs observed ICU length of stay" subtitle="Discharged synthetic episodes by surgery month (mean days)">
          <LineChart
            labels={hist.map((h) => fmtMonth(h.k))}
            series={[
              { name: 'Predicted (pre-op)', color: PALETTE.teal, values: hist.map((h) => h.pred) },
              { name: 'Observed', color: PALETTE.navy, values: hist.map((h) => h.act) },
            ]}
            yFormat={(v) => v.toFixed(1)}
            yMin={0}
          />
          <p className="tiny muted">A persistent gap signals mis-calibration or drift — monitored and re-calibrated as part of model governance in the pilot.</p>
        </Card>
        <Card title="ICU cost by surgery month" subtitle="Observed ICU bed-days × ICU day rate (IDR million)">
          <BarChart
            labels={hist.map((h) => fmtMonth(h.k))}
            series={[{ name: 'ICU cost', color: PALETTE.navy, values: hist.map((h) => h.icuCost / 1e6) }]}
            yFormat={(v) => Math.round(v).toLocaleString('en-US')}
          />
        </Card>
      </div>
    </>
  );
}
