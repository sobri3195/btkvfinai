// Run with: npm test   (uses Node's built-in test runner, no extra dependencies)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { invoiceFinancing, projection, DEFAULT_PROJECTION, threeWayMatch, icuForecast, cashFlowForecast } from '../src/lib/finance.js';
import { predictCost, explainCost, simulateCost, mape, REF_PATIENT } from '../src/lib/models.js';
import { checkClaim, expectedProcedureCode, CHECKLIST } from '../src/lib/claims.js';
import { createSeed } from '../src/lib/seed.js';
import { rpMn } from '../src/lib/util.js';

test('invoice financing reproduces the proposal example', () => {
  const r = invoiceFinancing({ invoice: 500e6, tenorDays: 120, advanceRate: 0.8, annualRate: 0.12 });
  assert.equal(r.principal, 400e6);
  assert.equal(Math.round(r.cost / 1e4) / 100, 15.78); // Rp15.78 million
  assert.equal(Math.round(r.principalPlusCost / 1e4) / 100, 415.78);
  assert.equal(r.unfinanced, 100e6);
});

test('5-year projection (moderate) matches proposal table', () => {
  const rows = projection(DEFAULT_PROJECTION, 'moderate');
  assert.deepEqual(rows.map((r) => r.revenue), [510, 1550, 2900, 5800, 9050]);
  assert.deepEqual(rows.map((r) => r.surplus), [-490, 150, 700, 2300, 4050]);
});

test('explanation contributions sum exactly to the prediction', () => {
  const p = { ...REF_PATIENT, age: 78, euroscore: 6.2, lvef: 32, egfr: 45, diabetes: true, urgency: 'urgent', grafts: 4 };
  for (const phase of ['preop', 'postop']) {
    const intra = { cpbMin: 140, bleedingMl: 900 };
    const ex = explainCost(p, { phase, intra });
    const sum = ex.base + ex.contributions.reduce((s, c) => s + c.value, 0) + ex.interaction;
    assert.ok(Math.abs(sum - predictCost(p, { phase, intra }).total) < 1);
  }
});

test('higher risk patients have higher predicted cost; simulation is ordered', () => {
  const low = predictCost(REF_PATIENT).total;
  const high = predictCost({ ...REF_PATIENT, euroscore: 10, lvef: 25, egfr: 25, urgency: 'emergency' }).total;
  assert.ok(high > low);
  const sim = simulateCost(REF_PATIENT, { n: 500 });
  assert.ok(sim.p10 < sim.p50 && sim.p50 < sim.p90);
});

test('claim rules flag missing docs, wrong procedure code and duplicates', () => {
  const ep = { id: 'E1', payer: 'BPJS', patient: { ...REF_PATIENT, grafts: 3 }, outcome: { losDays: 8, transfusionUnits: 2 }, admissionDate: '2026-01-01', surgeryDate: '2026-01-02', dischargeDate: '2026-01-09' };
  const docs = Object.fromEntries(CHECKLIST.BPJS.map((d) => [d, true]));
  const ok = { id: 'C1', mrn: 'PX-1', surgeryDate: ep.surgeryDate, dxCode: 'I25.1', procCode: expectedProcedureCode(3), docs };
  assert.equal(checkClaim(ok, ep, [ok]).ready, true);
  assert.equal(checkClaim(ok, ep, [ok]).score, 100);
  const bad = { ...ok, id: 'C2', procCode: '36.12', docs: { ...docs, sep: false } };
  const r = checkClaim(bad, ep, [ok, bad]);
  assert.equal(r.ready, false);
  assert.deepEqual(r.issues.map((i) => i.id).sort(), ['R1', 'R3', 'R7']);
});

test('three-way match detects quantity and price exceptions', () => {
  const po = { lines: [{ sku: 'A', name: 'A', qty: 3, receivedQty: 2, unitPrice: 100 }] };
  assert.equal(threeWayMatch(po, { lines: [{ sku: 'A', qty: 2, unitPrice: 100 }] }).matched, true);
  assert.equal(threeWayMatch(po, { lines: [{ sku: 'A', qty: 3, unitPrice: 100 }] }).matched, false);
  assert.equal(threeWayMatch(po, { lines: [{ sku: 'A', qty: 2, unitPrice: 110 }] }).matched, false);
});

test('synthetic seed is deterministic and internally consistent', () => {
  const a = createSeed('2026-12-20');
  const b = createSeed('2026-12-20');
  assert.deepEqual(a.episodes.map((e) => e.patient), b.episodes.map((e) => e.patient));
  assert.ok(a.episodes.every((e) => e.status !== 'discharged' || e.dischargeDate >= e.surgeryDate));
  assert.ok(a.invoices.every((i) => i.date <= '2026-12-20'));
  assert.ok(a.claims.every((c) => a.episodes.some((e) => e.id === c.episodeId)));
  const m = mape(a.episodes.filter((e) => e.status === 'discharged').map((e) => ({ actual: e.outcome.actualCost, predicted: predictCost(e.patient).total })));
  assert.ok(m > 0 && m < 1);
  assert.equal(icuForecast(a).length, 14);
  assert.equal(cashFlowForecast(a).length, 12);
});

test('currency formatting puts the sign before Rp', () => {
  assert.equal(rpMn(-14e6), '−Rp14.0 mn');
  assert.equal(rpMn(415.78e6, 2), 'Rp415.78 mn');
});
