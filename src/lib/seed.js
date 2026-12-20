// Generates the SYNTHETIC demonstration dataset. No real patients, hospitals,
// suppliers, insurers or financing partners are represented.

import { mulberry32, randn, pickWeighted, clamp, round, addDays, diffDays } from './util.js';
import { DEFAULT_RATES, DEFAULT_TARIFFS, drawOutcome, expectedReimbursement } from './models.js';
import { CHECKLIST, expectedProcedureCode, checkClaim } from './claims.js';
import { DEFAULT_PROJECTION } from './finance.js';

export const DATA_VERSION = 3;

const SURGEONS = ['Surgeon A (demo)', 'Surgeon B (demo)', 'Surgeon C (demo)'];

function makePatient(rand) {
  const urgency = pickWeighted(rand, [
    ['elective', 75],
    ['urgent', 18],
    ['emergency', 7],
  ]);
  const age = Math.round(clamp(60 + randn(rand) * 9, 38, 84));
  const egfr = Math.round(clamp(78 + randn(rand) * 20, 15, 120));
  const lvef = Math.round(clamp(50 + randn(rand) * 11, 20, 70));
  const diabetes = rand() < 0.4;
  const bmi = round(clamp(25.5 + randn(rand) * 3.5, 17, 38), 1);
  const euro =
    0.8 +
    0.045 * Math.max(0, age - 50) +
    (lvef < 35 ? 2 : lvef < 50 ? 0.6 : 0) +
    (egfr < 50 ? 1.2 : 0) +
    (urgency === 'emergency' ? 3 : urgency === 'urgent' ? 0.8 : 0) +
    (diabetes ? 0.3 : 0);
  const euroscore = round(clamp(euro * Math.exp(randn(rand) * 0.25), 0.5, 25), 2);
  return {
    age,
    sex: rand() < 0.8 ? 'M' : 'F',
    bmi,
    diabetes,
    hypertension: rand() < 0.7,
    egfr,
    lvef,
    euroscore,
    urgency,
    grafts: pickWeighted(rand, [
      [1, 5],
      [2, 20],
      [3, 45],
      [4, 25],
      [5, 5],
    ]),
    technique: rand() < 0.8 ? 'on-pump' : 'off-pump',
  };
}

const hex = (rand, n = 4) =>
  Array.from({ length: n }, () => '0123456789ABCDEF'[Math.floor(rand() * 16)]).join('');

export function createSeed(anchorDate) {
  const rand = mulberry32(36027);
  const rates = { ...DEFAULT_RATES };
  const tariffs = JSON.parse(JSON.stringify(DEFAULT_TARIFFS));

  // ---------------- episodes ----------------
  const episodes = [];
  const pastN = 120;
  for (let i = 0; i < pastN; i += 1) {
    const offset = -Math.round(4 + rand() * 176); // 4..180 days ago
    episodes.push({ surgeryDate: addDays(anchorDate, offset) });
  }
  // dense upcoming schedule (next 14 days) to exercise ICU capacity planning
  const upcoming = [1, 1, 2, 2, 3, 3, 3, 5, 6, 7, 8, 8, 9, 10, 12, 13];
  upcoming.forEach((d) => episodes.push({ surgeryDate: addDays(anchorDate, d) }));
  // a few very recent surgeries so ICU/ward census is non-empty today
  [0, -1, -1, -2, -3].forEach((d) => episodes.push({ surgeryDate: addDays(anchorDate, d) }));

  episodes.sort((a, b) => (a.surgeryDate < b.surgeryDate ? -1 : 1));

  episodes.forEach((ep, idx) => {
    const patient = makePatient(rand);
    ep.id = `EP-${String(idx + 1).padStart(4, '0')}`;
    ep.mrn = `PX-${hex(rand)}`;
    ep.patient = patient;
    ep.payer = pickWeighted(rand, [
      ['BPJS', 78],
      ['Private insurance', 15],
      ['Self-pay / corporate', 7],
    ]);
    ep.insurer = ep.payer === 'Private insurance' ? (rand() < 0.5 ? 'Insurer A (demo)' : 'Insurer B (demo)') : ep.payer === 'BPJS' ? 'BPJS Kesehatan' : 'Self / corporate';
    ep.surgeon = SURGEONS[Math.floor(rand() * SURGEONS.length)];
    ep.admissionDate = addDays(ep.surgeryDate, -(patient.urgency === 'elective' ? 1 + Math.floor(rand() * 2) : Math.floor(rand() * 4)));
    ep.synthetic = true;

    const daysSince = diffDays(anchorDate, ep.surgeryDate);
    if (daysSince < 0) {
      ep.status = 'scheduled';
      ep.intra = null;
      ep.outcome = null;
      ep.dischargeDate = null;
      return;
    }
    const onPump = patient.technique === 'on-pump';
    const cpbMin = onPump ? Math.round(clamp(95 + randn(rand) * 25, 50, 220)) : 0;
    ep.intra = {
      cpbMin,
      xclampMin: onPump ? Math.round(cpbMin * (0.6 + rand() * 0.1)) : 0,
      bleedingMl: Math.round(clamp(550 + randn(rand) * 250, 150, 2000)),
    };
    const o = drawOutcome(patient, rand, { phase: 'postop', intra: ep.intra, rates });
    ep.outcome = {
      icuDays: round(o.icuDays, 1),
      wardDays: round(o.wardDays, 1),
      losDays: round(o.icuDays + o.wardDays, 1),
      ventHours: Math.round(o.ventHours),
      transfusionUnits: o.transfusionUnits,
      aki: o.aki,
      infection: o.infection,
      reop: o.reop,
      actualCost: Math.round(o.total / 1000) * 1000,
    };
    if (daysSince < ep.outcome.icuDays) ep.status = 'icu';
    else if (daysSince < ep.outcome.losDays) ep.status = 'ward';
    else ep.status = 'discharged';
    ep.dischargeDate = ep.status === 'discharged' ? addDays(ep.surgeryDate, Math.ceil(ep.outcome.losDays)) : null;
  });

  // ---------------- claims ----------------
  const claims = [];
  const lagRange = { BPJS: [30, 55], 'Private insurance': [18, 40], 'Self-pay / corporate': [3, 8] };
  episodes
    .filter((e) => e.status === 'discharged')
    .forEach((ep, i) => {
      const dsd = diffDays(anchorDate, ep.dischargeDate);
      const required = CHECKLIST[ep.payer];
      const docs = {};
      required.forEach((d) => (docs[d] = true));
      if (ep.outcome.transfusionUnits > 6) docs.bloodBank = rand() < 0.6;
      // recent claims are still being assembled
      if (dsd < 12 && rand() < 0.55) {
        const n = 1 + Math.floor(rand() * 2);
        for (let k = 0; k < n; k += 1) docs[required[Math.floor(rand() * required.length)]] = false;
      }
      let procCode = expectedProcedureCode(ep.patient.grafts);
      if (rand() < 0.05) {
        const g = ep.patient.grafts;
        procCode = g >= 4 ? '36.13' : g === 1 ? '36.12' : expectedProcedureCode(g - 1); // injected coding error
      }
      const dxCode = ep.patient.urgency === 'elective' ? 'I25.1' : rand() < 0.5 ? 'I21.4' : 'I25.1';
      const expectedAmount = Math.round(expectedReimbursement(ep, ep.outcome.actualCost, tariffs) / 1000) * 1000;
      const claim = {
        id: `CL-${String(i + 1).padStart(4, '0')}`,
        episodeId: ep.id,
        mrn: ep.mrn,
        surgeryDate: ep.surgeryDate,
        payer: ep.payer,
        dxCode,
        procCode,
        docs,
        expectedAmount,
        status: 'draft',
        submittedDate: null,
        paidDate: null,
        paidAmount: null,
        note: '',
        history: [],
      };
      claims.push(claim);
    });

  // inject one duplicate claim for the anomaly-detection demo
  const dupSource = claims[Math.floor(claims.length * 0.6)];
  if (dupSource) {
    claims.push({ ...JSON.parse(JSON.stringify(dupSource)), id: `CL-${String(claims.length + 1).padStart(4, '0')}`, status: 'draft', history: [] });
  }

  // derive statuses from the rule engine + time since discharge
  claims.forEach((c) => {
    const ep = episodes.find((e) => e.id === c.episodeId);
    const dsd = diffDays(anchorDate, ep.dischargeDate);
    const chk = checkClaim(c, ep, claims);
    const [lo, hi] = lagRange[ep.payer];
    if (c === claims[claims.length - 1]) {
      c.status = 'draft';
      return;
    }
    if (dsd < 4) c.status = 'draft';
    else if (dsd < 12) c.status = chk.ready ? 'ready' : 'draft';
    else {
      c.submittedDate = addDays(ep.dischargeDate, 6 + Math.floor(rand() * 6));
      if (!chk.ready) {
        c.status = 'pending';
        c.note = 'Returned by payer for correction (synthetic).';
      } else {
        const lag = lo + Math.floor(rand() * (hi - lo));
        const payDate = addDays(c.submittedDate, lag);
        if (diffDays(anchorDate, payDate) >= 0) {
          if (rand() < 0.03) {
            c.status = 'rejected';
            c.note = 'Rejected by payer (synthetic) — appeal possible.';
          } else {
            c.status = 'paid';
            c.paidDate = payDate;
            c.paidAmount = ep.payer === 'BPJS' ? c.expectedAmount : Math.round((c.expectedAmount * (0.96 + rand() * 0.04)) / 1000) * 1000;
          }
        } else c.status = 'submitted';
      }
    }
  });

  // ---------------- supply chain ----------------
  const suppliers = [
    { id: 'SUP-A', name: 'Demo Supplier Alpha', category: 'Cardiac surgery consumables', terms: 120 },
    { id: 'SUP-B', name: 'Demo Supplier Beta', category: 'Heart valve prostheses', terms: 90 },
    { id: 'SUP-G', name: 'Demo Supplier Gamma', category: 'Endovascular & vascular devices', terms: 120 },
  ];
  const catalog = [
    { sku: 'CPB-OXY', name: 'CPB oxygenator & tubing set', supplierId: 'SUP-A', unitPrice: 18_500_000 },
    { sku: 'CPL-SET', name: 'Cardioplegia delivery set', supplierId: 'SUP-A', unitPrice: 3_200_000 },
    { sku: 'OPCAB-ST', name: 'Off-pump coronary stabiliser', supplierId: 'SUP-A', unitPrice: 14_000_000 },
    { sku: 'CLIP-SUT', name: 'Haemoclips & suture pack', supplierId: 'SUP-A', unitPrice: 2_400_000 },
    { sku: 'MHV', name: 'Mechanical heart valve', supplierId: 'SUP-B', unitPrice: 38_000_000 },
    { sku: 'BHV', name: 'Bioprosthetic heart valve', supplierId: 'SUP-B', unitPrice: 55_000_000 },
    { sku: 'TEVAR-SG', name: 'Thoracic stent graft (TEVAR)', supplierId: 'SUP-G', unitPrice: 185_000_000 },
    { sku: 'EVAR-SG', name: 'Abdominal stent graft (EVAR)', supplierId: 'SUP-G', unitPrice: 160_000_000 },
    { sku: 'VG-DAC', name: 'Vascular graft (polyester)', supplierId: 'SUP-G', unitPrice: 9_500_000 },
  ];

  const poPlan = [
    // [daysAgo, supplier, [[sku, qty], ...]]
    [150, 'SUP-A', [['CPB-OXY', 20], ['CPL-SET', 20], ['CLIP-SUT', 30]]],
    [140, 'SUP-B', [['MHV', 4], ['BHV', 4]]],
    [128, 'SUP-G', [['EVAR-SG', 2], ['VG-DAC', 4]]],
    [118, 'SUP-A', [['OPCAB-ST', 6], ['CLIP-SUT', 20]]],
    [104, 'SUP-G', [['TEVAR-SG', 2]]],
    [96, 'SUP-A', [['CPB-OXY', 20], ['CPL-SET', 20]]],
    [88, 'SUP-B', [['BHV', 5]]],
    [75, 'SUP-G', [['EVAR-SG', 3], ['VG-DAC', 2]]],
    [66, 'SUP-A', [['CPB-OXY', 18], ['CLIP-SUT', 25]]],
    [54, 'SUP-G', [['TEVAR-SG', 2], ['VG-DAC', 6]]],
    [45, 'SUP-B', [['MHV', 5], ['BHV', 3]]],
    [36, 'SUP-A', [['OPCAB-ST', 5], ['CPL-SET', 15]]],
    [28, 'SUP-G', [['EVAR-SG', 3]]],
    [20, 'SUP-A', [['CPB-OXY', 22], ['CLIP-SUT', 30]]],
    [12, 'SUP-G', [['TEVAR-SG', 3]]],
    [6, 'SUP-B', [['BHV', 4]]],
  ];
  const purchaseOrders = [];
  const invoices = [];
  poPlan.forEach(([ago, sup, lines], i) => {
    const date = addDays(anchorDate, -ago);
    const po = {
      id: `PO-${String(i + 1).padStart(4, '0')}`,
      supplierId: sup,
      date,
      grDate: addDays(date, 3 + (i % 4)),
      lines: lines.map(([sku, qty]) => {
        const c = catalog.find((x) => x.sku === sku);
        return { sku, name: c.name, qty, unitPrice: c.unitPrice, receivedQty: qty };
      }),
    };
    if (i === 12) po.lines[0].receivedQty = 2; // partial goods receipt
    if (ago < 4) po.grDate = null;
    purchaseOrders.push(po);
    if (!po.grDate) return;
    const terms = suppliers.find((s) => s.id === sup).terms;
    const invDate = addDays(po.grDate, 1 + (i % 3));
    if (diffDays(invDate, anchorDate) > 0) return; // not invoiced yet
    const inv = {
      id: `INV-${String(i + 1).padStart(4, '0')}`,
      poId: po.id,
      supplierId: sup,
      date: invDate,
      dueDate: addDays(invDate, terms),
      lines: po.lines.map((l) => ({ sku: l.sku, qty: l.qty, unitPrice: l.unitPrice })),
      paidDate: null,
    };
    if (i === 10) inv.lines[1].unitPrice = Math.round(inv.lines[1].unitPrice * 1.04); // price mismatch
    if (diffDays(anchorDate, inv.dueDate) >= 0 && i !== 1) inv.paidDate = addDays(inv.dueDate, -(i % 5));
    invoices.push(inv);
  });

  const financing = [];
  const finPlan = [
    ['INV-0003', 'settled'],
    ['INV-0005', 'disbursed'],
    ['INV-0010', 'approved'],
    ['INV-0015', 'requested'],
  ];
  finPlan.forEach(([invId, status], i) => {
    const inv = invoices.find((x) => x.id === invId);
    if (!inv) return;
    const requestedDate = addDays(inv.date, 2);
    const f = {
      id: `FIN-${String(i + 1).padStart(4, '0')}`,
      invoiceId: inv.id,
      supplierId: inv.supplierId,
      requestedDate,
      advanceRate: 0.8,
      annualRate: status === 'requested' ? null : 0.12,
      tenorDays: diffDays(inv.dueDate, requestedDate),
      status,
      decisionDate: status === 'requested' ? null : addDays(requestedDate, 3),
      disbursedDate: ['disbursed', 'settled'].includes(status) ? addDays(requestedDate, 5) : null,
      settledDate: status === 'settled' ? inv.paidDate : null,
      partnerNote: status === 'requested' ? '' : 'Terms recorded from partner decision (synthetic).',
    };
    financing.push(f);
  });

  return {
    meta: { version: DATA_VERSION, anchorDate, seededAt: new Date().toISOString(), synthetic: true },
    hospital: { name: 'Demo Heart Hospital (synthetic)', icuBeds: 4, ventilators: 4, openingCash: 2_500_000_000 },
    rates,
    tariffs,
    episodes,
    claims,
    suppliers,
    catalog,
    purchaseOrders,
    invoices,
    financing,
    projection: JSON.parse(JSON.stringify(DEFAULT_PROJECTION)),
    audit: [
      {
        ts: new Date().toISOString(),
        user: 'System',
        role: 'system',
        action: 'dataset.seed',
        detail: `Synthetic dataset generated (${episodes.length} episodes, ${claims.length} claims, ${invoices.length} invoices). Demo date ${anchorDate}.`,
      },
    ],
  };
}
