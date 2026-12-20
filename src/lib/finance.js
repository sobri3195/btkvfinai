// Supply-chain financing, cash-flow, ICU capacity and 5-year projection logic.
// BTKV-FinAI 360 does NOT lend money. Financing is assessed and approved
// independently by a licensed partner; this module only prepares and tracks data.

import { addDays, diffDays, sum } from './util.js';
import { predictResources } from './models.js';

/** Invoice financing calculation exactly as stated in the proposal (simple interest, 365-day basis). */
export function invoiceFinancing({ invoice, tenorDays, advanceRate, annualRate }) {
  const principal = invoice * advanceRate;
  const cost = (principal * annualRate * tenorDays) / 365;
  return {
    principal,
    cost,
    principalPlusCost: principal + cost,
    unfinanced: invoice - principal,
    effectiveCostOfInvoice: invoice ? cost / invoice : 0,
  };
}

/** Three-way match: purchase order vs goods receipt vs invoice, per line. */
export function threeWayMatch(po, inv, priceTolerance = 0.01) {
  const lines = po.lines.map((l) => {
    const invLine = (inv?.lines || []).find((x) => x.sku === l.sku);
    const received = l.receivedQty ?? 0;
    const qtyOk = invLine ? invLine.qty <= received && received <= l.qty : false;
    const priceOk = invLine ? Math.abs(invLine.unitPrice - l.unitPrice) <= l.unitPrice * priceTolerance : false;
    return { ...l, invoicedQty: invLine?.qty ?? 0, invoicedPrice: invLine?.unitPrice ?? 0, qtyOk, priceOk, ok: qtyOk && priceOk };
  });
  const problems = [];
  lines.forEach((l) => {
    if (!l.qtyOk) problems.push(`${l.name}: invoiced ${l.invoicedQty} vs received ${l.receivedQty ?? 0} (ordered ${l.qty})`);
    if (!l.priceOk) problems.push(`${l.name}: invoice price differs from PO price`);
  });
  return { lines, matched: problems.length === 0 && lines.length > 0, problems };
}

export const invoiceTotal = (inv) => sum(inv.lines, (l) => l.qty * l.unitPrice);
export const poTotal = (po) => sum(po.lines, (l) => l.qty * l.unitPrice);

export const FIN_STATUS = ['requested', 'approved', 'declined', 'disbursed', 'settled'];
export const FIN_STATUS_LABEL = {
  requested: 'Requested — awaiting partner',
  approved: 'Approved by partner',
  declined: 'Declined by partner',
  disbursed: 'Disbursed to supplier',
  settled: 'Settled',
};

// ------------------------------- cash flow -------------------------------
/**
 * Weekly cash-flow forecast.
 * Inflows: submitted claims (expected payment date = submittedDate + payer lag), ready claims (assume submit in 3 days).
 * Outflows: unpaid supplier invoices on their due dates.
 */
export function cashFlowForecast(state, { weeks = 12, openingCash = 2_500_000_000, lag = { BPJS: 45, 'Private insurance': 30, 'Self-pay / corporate': 7 } } = {}) {
  const anchor = state.meta.anchorDate;
  const buckets = Array.from({ length: weeks }, (_, i) => ({
    week: i + 1,
    start: addDays(anchor, i * 7),
    inflow: 0,
    outflow: 0,
    inItems: [],
    outItems: [],
  }));
  const place = (dateISO) => {
    const d = Math.max(0, diffDays(dateISO, anchor));
    const idx = Math.floor(d / 7);
    return idx < weeks ? buckets[idx] : null;
  };
  for (const c of state.claims) {
    if (!['submitted', 'ready'].includes(c.status)) continue;
    const ep = state.episodes.find((e) => e.id === c.episodeId);
    if (!ep) continue;
    const sub = c.status === 'submitted' ? c.submittedDate : addDays(anchor, 3);
    const expected = addDays(sub, lag[ep.payer] ?? 30);
    const b = place(diffDays(expected, anchor) < 0 ? anchor : expected);
    if (b) {
      b.inflow += c.expectedAmount;
      b.inItems.push(c.id);
    }
  }
  for (const inv of state.invoices) {
    if (inv.paidDate) continue;
    const b = place(diffDays(inv.dueDate, anchor) < 0 ? anchor : inv.dueDate);
    if (b) {
      b.outflow += invoiceTotal(inv);
      b.outItems.push(inv.id);
    }
  }
  let cash = openingCash;
  for (const b of buckets) {
    b.net = b.inflow - b.outflow;
    cash += b.net;
    b.closing = cash;
  }
  return buckets;
}

// ------------------------------- ICU capacity -------------------------------
/** 14-day ICU bed & ventilator forecast from in-house and scheduled episodes (uses PRE-OP predictions only). */
export function icuForecast(state, { days = 14 } = {}) {
  const anchor = state.meta.anchorDate;
  const cap = state.hospital.icuBeds;
  const out = Array.from({ length: days }, (_, i) => ({ date: addDays(anchor, i), beds: 0, vents: 0, cost: 0, patients: [] }));
  for (const ep of state.episodes) {
    if (!['scheduled', 'icu'].includes(ep.status)) continue;
    const r = predictResources(ep.patient, 'preop');
    const start = ep.surgeryDate;
    const icuEnd = r.icuDays; // fractional days from surgery
    const ventDays = r.ventHours / 24;
    for (let i = 0; i < days; i += 1) {
      const t = diffDays(out[i].date, start); // days since surgery
      if (t < 0) continue;
      if (t < Math.ceil(icuEnd)) {
        out[i].beds += 1;
        out[i].cost += state.rates.icuPerDay;
        out[i].patients.push(ep.id);
        if (t < Math.ceil(ventDays)) out[i].vents += 1;
      } else if (ep.status === 'icu' && t >= Math.ceil(icuEnd) && i === 0) {
        // already past predicted ICU stay but still in ICU — count today, flag as overstay
        out[i].beds += 1;
        out[i].cost += state.rates.icuPerDay;
        out[i].patients.push(ep.id);
      }
    }
  }
  out.forEach((d) => {
    d.capacity = cap;
    d.over = d.beds > cap;
    d.occupancy = d.beds / cap;
  });
  return out;
}

// ------------------------------- 5-year projection -------------------------------
export const DEFAULT_PROJECTION = {
  subscription: 120, // IDR million per active hospital per year
  implementation: 50, // IDR million per new hospital
  years: [
    { year: 2027, hospitals: 3, costs: 1000 },
    { year: 2028, hospitals: 10, costs: 1400 },
    { year: 2029, hospitals: 20, costs: 2200 },
    { year: 2030, hospitals: 40, costs: 3500 },
    { year: 2031, hospitals: 65, costs: 5000 },
  ],
};
export const SCENARIOS = {
  conservative: { label: 'Conservative', hospitalFactor: 0.6, costFactor: 0.9 },
  moderate: { label: 'Moderate (proposal)', hospitalFactor: 1, costFactor: 1 },
  optimistic: { label: 'Optimistic', hospitalFactor: 1.3, costFactor: 1.1 },
};

/** Revenue = active hospitals × subscription + new hospitals × implementation (no churn, full-year recognition). */
export function projection(assump, scenarioKey = 'moderate') {
  const sc = SCENARIOS[scenarioKey];
  let prev = 0;
  let cumulative = 0;
  return assump.years.map((y) => {
    const hospitals = Math.max(prev, Math.round(y.hospitals * sc.hospitalFactor));
    const newH = hospitals - prev;
    const revenue = hospitals * assump.subscription + newH * assump.implementation;
    const costs = Math.round(y.costs * sc.costFactor);
    const surplus = revenue - costs;
    cumulative += surplus;
    prev = hospitals;
    return { year: y.year, hospitals, newHospitals: newH, revenue, costs, surplus, cumulative, arr: hospitals * assump.subscription };
  });
}
