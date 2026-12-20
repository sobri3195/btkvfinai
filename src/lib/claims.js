// CardioClaim AI — rule-based claim completeness & consistency checks.
// Rules are transparent and explainable; every flag goes to HUMAN REVIEW.
// The engine never rejects a claim or a patient on its own.

import { diffDays } from './util.js';

export const DOCS = {
  sep: 'Eligibility letter (SEP)',
  referral: 'Referral letter',
  gl: 'Guarantee letter (insurer)',
  claimForm: 'Insurer claim form',
  consent: 'Informed consent',
  resume: 'Medical resume / discharge summary',
  opReport: 'Operative report',
  angio: 'Coronary angiography report',
  echo: 'Echocardiography report',
  lab: 'Laboratory results',
  icuChart: 'ICU monitoring chart',
  implant: 'Implant & consumable usage record',
  bloodBank: 'Blood bank issue record',
  billing: 'Itemised billing',
};

const CLINICAL = ['consent', 'resume', 'opReport', 'angio', 'echo', 'lab', 'icuChart', 'implant', 'billing'];
export const CHECKLIST = {
  BPJS: ['sep', 'referral', ...CLINICAL],
  'Private insurance': ['gl', 'claimForm', ...CLINICAL],
  'Self-pay / corporate': ['consent', 'resume', 'opReport', 'billing'],
};

/** ICD-9-CM procedure code expected for the number of coronary grafts. */
export function expectedProcedureCode(grafts) {
  if (grafts <= 1) return '36.11';
  if (grafts === 2) return '36.12';
  if (grafts === 3) return '36.13';
  return '36.14';
}
const VALID_DX_PREFIX = ['I25', 'I21', 'I22', 'I20'];

export const SEVERITY_WEIGHT = { high: 25, medium: 10, low: 3 };

export function requiredDocs(claim, episode) {
  const base = CHECKLIST[episode.payer] || CHECKLIST.BPJS;
  const extra = episode.outcome && episode.outcome.transfusionUnits > 6 ? ['bloodBank'] : [];
  return [...base, ...extra];
}

/**
 * @returns {{issues: Array<{id,severity,title,detail}>, score:number, ready:boolean, missing:string[]}}
 */
export function checkClaim(claim, episode, allClaims = [], ctx = {}) {
  const issues = [];
  const req = requiredDocs(claim, episode);
  const missing = req.filter((d) => !claim.docs[d]);
  if (missing.length) {
    issues.push({
      id: 'R1',
      severity: missing.some((d) => ['sep', 'gl', 'opReport', 'resume', 'billing'].includes(d)) ? 'high' : 'medium',
      title: `${missing.length} required document(s) missing`,
      detail: missing.map((d) => DOCS[d]).join(', '),
    });
  }

  const dx = (claim.dxCode || '').toUpperCase();
  if (!VALID_DX_PREFIX.some((p) => dx.startsWith(p))) {
    issues.push({ id: 'R2', severity: 'high', title: 'Diagnosis code not consistent with CABG', detail: `ICD-10 "${claim.dxCode || '—'}" — expected I20–I25 (ischaemic heart disease).` });
  }
  const expected = expectedProcedureCode(episode.patient.grafts);
  if (claim.procCode !== expected) {
    issues.push({
      id: 'R3',
      severity: 'high',
      title: 'Procedure code does not match operative report',
      detail: `ICD-9-CM ${claim.procCode || '—'} recorded; operative report shows ${episode.patient.grafts} graft(s) → expected ${expected}.`,
    });
  }

  if (episode.admissionDate && episode.surgeryDate && episode.dischargeDate) {
    if (diffDays(episode.surgeryDate, episode.admissionDate) < 0 || diffDays(episode.dischargeDate, episode.surgeryDate) < 0) {
      issues.push({ id: 'R4', severity: 'high', title: 'Date sequence inconsistent', detail: 'Admission → surgery → discharge dates are out of order.' });
    }
  }

  if (ctx.predictedLos && episode.outcome && episode.outcome.losDays > ctx.predictedLos * 1.8) {
    issues.push({
      id: 'R5',
      severity: 'medium',
      title: 'Length of stay outlier — attach clinical justification',
      detail: `LOS ${episode.outcome.losDays.toFixed(1)} d vs predicted ${ctx.predictedLos.toFixed(1)} d.`,
    });
  }

  if (episode.outcome && episode.outcome.transfusionUnits > 6 && !claim.docs.bloodBank) {
    issues.push({ id: 'R6', severity: 'medium', title: 'High transfusion without blood-bank record', detail: `${episode.outcome.transfusionUnits} units recorded.` });
  }

  const dup = allClaims.find(
    (c) => c.id !== claim.id && c.mrn === claim.mrn && c.surgeryDate === claim.surgeryDate && c.status !== 'void',
  );
  if (dup) {
    issues.push({
      id: 'R7',
      severity: 'high',
      title: 'Possible duplicate claim (CardioFraud-lite)',
      detail: `Same pseudonymised patient & surgery date as ${dup.id}. Human review required — not an accusation.`,
    });
  }

  if (ctx.cost && ctx.reimbursement && ctx.reimbursement < ctx.cost * 0.7) {
    issues.push({
      id: 'R8',
      severity: 'low',
      title: 'Large reimbursement gap',
      detail: 'Expected reimbursement covers <70% of cost. Review coding completeness (secondary diagnoses) — never alter clinical facts.',
    });
  }

  const score = Math.max(0, 100 - issues.reduce((s, i) => s + SEVERITY_WEIGHT[i.severity], 0));
  const ready = !issues.some((i) => i.severity === 'high');
  return { issues, score, ready, missing };
}

export const CLAIM_STATUSES = ['draft', 'ready', 'submitted', 'pending', 'paid', 'rejected', 'void'];
export const CLAIM_STATUS_LABEL = {
  draft: 'Draft',
  ready: 'Ready to submit',
  submitted: 'Submitted',
  pending: 'Returned / pending',
  paid: 'Paid',
  rejected: 'Rejected',
  void: 'Voided',
};
