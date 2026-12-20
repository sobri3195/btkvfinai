// CABG SmartCost + CardioICU Finance prediction engine.
//
// IMPORTANT: every coefficient below is an ILLUSTRATIVE assumption chosen to
// make the prototype behave plausibly. It is NOT a trained or validated model.
// In the pilot, these hand-set rules are replaced by models fitted and
// validated on lawfully obtained hospital data (see /pilot in the app).
//
// Two model phases are kept separate to avoid data leakage:
//   - 'preop'  : uses only variables known before surgery
//   - 'postop' : additionally uses intra/post-operative observations
//                (CPB time, cross-clamp time, chest-drain bleeding)

import { sigmoid, clamp, lognormal, poisson, quantile, mulberry32, mean } from './util.js';

export const DEFAULT_RATES = {
  orBase: 38_000_000, // operating room, anaesthesia, surgical team (per case)
  cpbSet: 22_000_000, // on-pump perfusion consumables
  offPumpSet: 15_000_000, // off-pump stabiliser & consumables
  perGraft: 4_500_000, // conduits, clips, sutures per distal anastomosis
  icuPerDay: 7_500_000,
  wardPerDay: 1_800_000,
  ventPerHour: 150_000,
  bloodUnit: 650_000,
  ancillaryPerDay: 1_100_000, // drugs, lab, imaging per inpatient day
  akiCost: 18_000_000, // expected incremental cost of an AKI episode
  infectionCost: 25_000_000,
  reopCost: 30_000_000, // re-exploration for bleeding
};

export const RATE_LABELS = {
  orBase: 'OR, anaesthesia & surgical team (per case)',
  cpbSet: 'On-pump perfusion consumables (per case)',
  offPumpSet: 'Off-pump stabiliser & consumables (per case)',
  perGraft: 'Conduits, clips & sutures (per graft)',
  icuPerDay: 'ICU (per day)',
  wardPerDay: 'Ward (per day)',
  ventPerHour: 'Mechanical ventilation (per hour)',
  bloodUnit: 'Blood product (per unit)',
  ancillaryPerDay: 'Drugs, lab & imaging (per inpatient day)',
  akiCost: 'Acute kidney injury (incremental, per event)',
  infectionCost: 'Post-operative infection (incremental, per event)',
  reopCost: 'Re-exploration for bleeding (per event)',
};

/** Reference patient used as the baseline for the explanation (attribution). */
export const REF_PATIENT = {
  age: 60,
  sex: 'M',
  bmi: 25,
  diabetes: false,
  egfr: 85,
  lvef: 55,
  euroscore: 1.5,
  urgency: 'elective',
  grafts: 3,
  technique: 'on-pump',
};
export const REF_INTRA = { cpbMin: 90, xclampMin: 60, bleedingMl: 500 };

export const FEATURE_LABELS = {
  age: 'Age',
  bmi: 'BMI',
  diabetes: 'Diabetes',
  egfr: 'Renal function (eGFR)',
  lvef: 'LV ejection fraction',
  euroscore: 'EuroSCORE II',
  urgency: 'Urgency',
  grafts: 'Number of grafts',
  technique: 'Technique (on/off-pump)',
  cpbMin: 'CPB duration',
  bleedingMl: 'Chest-drain bleeding (12 h)',
};

/** Resource-use prediction (ICU days, ward days, ventilation, transfusion, complication risk). */
export function predictResources(p, phase = 'preop', intra = {}) {
  const onPump = p.technique !== 'off-pump';
  const emergency = p.urgency === 'emergency';
  const urgent = p.urgency === 'urgent';

  let icu = 1.8;
  icu += 0.22 * Math.max(0, p.euroscore - 1.5);
  icu += p.lvef < 35 ? 1.0 : p.lvef < 50 ? 0.4 : 0;
  icu += p.egfr < 30 ? 1.2 : p.egfr < 60 ? 0.5 : 0;
  icu += emergency ? 1.5 : urgent ? 0.6 : 0;
  icu += p.age >= 75 ? 0.5 : p.age >= 65 ? 0.2 : 0;
  icu += p.diabetes ? 0.2 : 0;
  icu -= onPump ? 0 : 0.2;

  let transf = 1.5;
  transf += p.age >= 75 ? 0.8 : 0;
  transf += p.egfr < 60 ? 0.8 : 0;
  transf += emergency ? 2 : urgent ? 0.6 : 0;
  transf += onPump ? 0.8 : 0;
  transf += p.bmi < 20 ? 0.5 : 0;

  let zAki = -3.3 + 0.12 * p.euroscore + (p.egfr < 60 ? 0.9 : 0) + (p.diabetes ? 0.3 : 0) + (onPump ? 0.3 : 0) + (emergency ? 0.6 : 0);
  const zInf = -3.7 + (p.diabetes ? 0.7 : 0) + (p.bmi >= 30 ? 0.5 : 0) + 0.05 * p.euroscore;
  let zReop = -3.8 + (emergency ? 0.8 : 0);

  if (phase === 'postop') {
    const cpb = onPump ? intra.cpbMin ?? REF_INTRA.cpbMin : 0;
    const bleed = intra.bleedingMl ?? REF_INTRA.bleedingMl;
    if (onPump) {
      icu += 0.008 * Math.max(0, cpb - 90);
      zAki += 0.006 * Math.max(0, cpb - 90);
    }
    icu += 0.0008 * Math.max(0, bleed - 500);
    transf += Math.max(0, bleed - 500) / 350;
    zReop += bleed > 1000 ? 1.4 : 0;
  }

  icu = clamp(icu, 1, 30);
  const ward = clamp(5 + 0.35 * (icu - 1.8) + (p.age >= 75 ? 1 : 0) + (p.diabetes ? 0.4 : 0), 3, 40);
  const vent = clamp(7 + 4 * (icu - 1.8), 4, 400);

  return {
    icuDays: icu,
    wardDays: ward,
    losDays: icu + ward,
    ventHours: vent,
    transfusionUnits: transf,
    pAki: sigmoid(zAki),
    pInfection: sigmoid(zInf),
    pReop: sigmoid(zReop),
  };
}

/** Itemised expected cost for a resource profile. */
export function costItems(p, res, rates = DEFAULT_RATES) {
  const onPump = p.technique !== 'off-pump';
  const items = [
    { key: 'or', label: 'Operating room, anaesthesia & team', value: rates.orBase },
    { key: 'perf', label: onPump ? 'Perfusion consumables (on-pump)' : 'Off-pump stabiliser & consumables', value: onPump ? rates.cpbSet : rates.offPumpSet },
    { key: 'graft', label: `Grafts, clips & sutures (${p.grafts}×)`, value: rates.perGraft * p.grafts },
    { key: 'icu', label: `ICU stay (${res.icuDays.toFixed(1)} d)`, value: res.icuDays * rates.icuPerDay },
    { key: 'ward', label: `Ward stay (${res.wardDays.toFixed(1)} d)`, value: res.wardDays * rates.wardPerDay },
    { key: 'vent', label: `Ventilation (${res.ventHours.toFixed(0)} h)`, value: res.ventHours * rates.ventPerHour },
    { key: 'blood', label: `Blood products (${res.transfusionUnits.toFixed(1)} u)`, value: res.transfusionUnits * rates.bloodUnit },
    { key: 'anc', label: 'Drugs, lab & imaging', value: res.losDays * rates.ancillaryPerDay },
    {
      key: 'comp',
      label: 'Expected complication cost',
      value: res.pAki * rates.akiCost + res.pInfection * rates.infectionCost + res.pReop * rates.reopCost,
    },
  ];
  return items;
}

export function predictCost(p, { phase = 'preop', intra = {}, rates = DEFAULT_RATES } = {}) {
  const res = predictResources(p, phase, intra);
  const items = costItems(p, res, rates);
  const total = items.reduce((s, i) => s + i.value, 0);
  return { res, items, total };
}

/**
 * Additive attribution against the reference patient: each feature's
 * contribution = cost(reference with that one feature set to the patient's
 * value) − cost(reference). The remainder is reported as an interaction term,
 * so the contributions always sum exactly to the prediction.
 */
export function explainCost(p, { phase = 'preop', intra = {}, rates = DEFAULT_RATES } = {}) {
  const refIntra = { ...REF_INTRA };
  const base = predictCost(REF_PATIENT, { phase, intra: refIntra, rates }).total;
  const total = predictCost(p, { phase, intra, rates }).total;
  const feats = ['age', 'bmi', 'diabetes', 'egfr', 'lvef', 'euroscore', 'urgency', 'grafts', 'technique'];
  const contributions = feats.map((f) => {
    const v = predictCost({ ...REF_PATIENT, [f]: p[f] }, { phase, intra: refIntra, rates }).total - base;
    return { feature: f, label: FEATURE_LABELS[f], value: v, patientValue: p[f] };
  });
  if (phase === 'postop') {
    for (const f of ['cpbMin', 'bleedingMl']) {
      const v =
        predictCost({ ...REF_PATIENT, technique: p.technique }, { phase, intra: { ...refIntra, [f]: intra[f] ?? refIntra[f] }, rates }).total -
        predictCost({ ...REF_PATIENT, technique: p.technique }, { phase, intra: refIntra, rates }).total;
      contributions.push({ feature: f, label: FEATURE_LABELS[f], value: v, patientValue: intra[f] ?? refIntra[f] });
    }
  }
  const explained = contributions.reduce((s, c) => s + c.value, 0);
  const interaction = total - base - explained;
  contributions.sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
  return { base, total, contributions, interaction };
}

/** One stochastic draw of realised cost (used for scenario bands and synthetic "actuals"). */
export function drawOutcome(p, rand, { phase = 'preop', intra = {}, rates = DEFAULT_RATES } = {}) {
  const r = predictResources(p, phase, intra);
  const aki = rand() < r.pAki;
  const infection = rand() < r.pInfection;
  const reop = rand() < r.pReop;
  const icuDays = Math.max(1, r.icuDays * lognormal(rand, 0.3) + (aki ? 1.5 : 0) + (reop ? 1 : 0));
  const wardDays = Math.max(3, r.wardDays * lognormal(rand, 0.25) + (infection ? 4 : 0));
  const ventHours = Math.max(3, r.ventHours * lognormal(rand, 0.35));
  const transfusionUnits = poisson(rand, r.transfusionUnits + (reop ? 3 : 0));
  const realised = { icuDays, wardDays, losDays: icuDays + wardDays, ventHours, transfusionUnits, pAki: aki ? 1 : 0, pInfection: infection ? 1 : 0, pReop: reop ? 1 : 0 };
  const total = costItems(p, realised, rates).reduce((s, i) => s + i.value, 0);
  return { ...realised, aki, infection, reop, total };
}

/** Monte-Carlo scenario band (P10 / P50 / P90) around the point prediction. */
export function simulateCost(p, { phase = 'preop', intra = {}, rates = DEFAULT_RATES, n = 1000, seed = 360 } = {}) {
  const rand = mulberry32(seed);
  const totals = [];
  for (let i = 0; i < n; i += 1) totals.push(drawOutcome(p, rand, { phase, intra, rates }).total);
  totals.sort((a, b) => a - b);
  return {
    p10: quantile(totals, 0.1),
    p50: quantile(totals, 0.5),
    p90: quantile(totals, 0.9),
    mean: mean(totals),
    probAbove: (threshold) => totals.filter((t) => t > threshold).length / totals.length,
    totals,
  };
}

/** Histogram bins for a sorted sample. */
export function histogram(sorted, bins = 24) {
  if (!sorted.length) return [];
  const lo = sorted[0];
  const hi = sorted[sorted.length - 1];
  const w = (hi - lo) / bins || 1;
  const out = Array.from({ length: bins }, (_, i) => ({ x0: lo + i * w, x1: lo + (i + 1) * w, count: 0 }));
  for (const v of sorted) out[Math.min(bins - 1, Math.floor((v - lo) / w))].count += 1;
  return out;
}

/** Mean absolute percentage error. */
export function mape(pairs) {
  const valid = pairs.filter((x) => x.actual > 0);
  if (!valid.length) return null;
  return mean(valid, (x) => Math.abs(x.actual - x.predicted) / x.actual);
}

// --------------------------- tariffs / reimbursement ---------------------------
// SYNTHETIC package tariffs for the demo. They are NOT official INA-CBG values.
// Replace with the hospital's official tariff table (class, region) in the pilot.
export const DEFAULT_TARIFFS = {
  bpjs: { I: 104_000_000, II: 118_000_000, III: 152_000_000 },
  privateLimit: 300_000_000,
  privateCoverage: 0.95,
  billingMarkup: 1.15, // billed charges relative to cost for private / self-pay
};

export function severityLevel(ep) {
  const o = ep.outcome;
  if (o && (o.aki || o.infection || o.reop || o.losDays > 14)) return 'III';
  if (ep.patient.diabetes || ep.patient.egfr < 60) return 'II';
  return 'I';
}

export function expectedReimbursement(ep, cost, tariffs = DEFAULT_TARIFFS) {
  if (ep.payer === 'BPJS') return tariffs.bpjs[severityLevel(ep)];
  const billed = cost * tariffs.billingMarkup;
  if (ep.payer === 'Private insurance') return Math.min(billed, tariffs.privateLimit) * tariffs.privateCoverage;
  return billed; // self-pay / corporate
}
