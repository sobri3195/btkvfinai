// Guided demo script: an ordered walkthrough for judges / demo video.
// Each step can switch role, navigate, highlight an element (data-tour="…")
// and optionally run a scripted action through the normal audited store.

import { predictCost, expectedReimbursement } from './models.js';
import { CHECKLIST, checkClaim, expectedProcedureCode } from './claims.js';
import { threeWayMatch } from './finance.js';
import { addDays, diffDays, laterOf, round } from './util.js';

const pad = (n) => String(n).padStart(4, '0');

function pickHighRisk(data) {
  const s = data.episodes.filter((e) => e.status === 'scheduled');
  return s.sort((a, b) => b.patient.euroscore - a.patient.euroscore)[0]?.id;
}
function pickFlowEpisode(data, avoid) {
  return data.episodes.filter((e) => e.status === 'scheduled' && e.id !== avoid).sort((a, b) => (a.surgeryDate < b.surgeryDate ? -1 : 1))[0]?.id;
}
function pickCodingClaim(data) {
  const withR3 = data.claims.filter((c) => {
    if (!['pending', 'draft'].includes(c.status)) return false;
    const ep = data.episodes.find((e) => e.id === c.episodeId);
    const issues = checkClaim(c, ep, data.claims).issues;
    return issues.some((i) => i.id === 'R3') && !issues.some((i) => i.id === 'R1' || i.id === 'R7');
  });
  return withR3[0]?.id;
}
function pickEligibleInvoice(data, supplierId) {
  return data.invoices.find((inv) => {
    if (inv.supplierId !== supplierId || inv.paidDate) return false;
    if (diffDays(inv.dueDate, data.meta.anchorDate) <= 0) return false;
    const po = data.purchaseOrders.find((p) => p.id === inv.poId);
    if (!threeWayMatch(po, inv).matched) return false;
    return !data.financing.some((f) => f.invoiceId === inv.id && f.status !== 'declined');
  })?.id;
}

export const DEMO_STEPS = [
  {
    id: 'welcome',
    role: 'executive',
    route: () => 'dashboard',
    target: 'dash-kpis',
    title: { id: 'Dashboard eksekutif', en: 'Executive dashboard' },
    body: {
      id: 'Direktur rumah sakit melihat kondisi layanan bedah jantung dalam satu layar: pasien di ICU, gap antara biaya dan reimbursement, piutang klaim, beban ICU 14 hari ke depan, dan invoice supplier yang siap dibiayai. Semua angka dihitung langsung dari data sintetis.',
      en: 'The hospital director sees the cardiac-surgery service on one screen: ICU census, cost-versus-reimbursement gap, claims receivable, ICU load for the next 14 days and supplier invoices ready for financing. Every figure is computed live from synthetic data.',
    },
  },
  {
    id: 'smartcost',
    role: 'surgeon',
    prepare: (data, ctx) => ({ highRisk: ctx.highRisk || pickHighRisk(data) }),
    route: (ctx) => `smartcost/${ctx.highRisk}`,
    target: 'sc-band',
    title: { id: 'CABG SmartCost — prediksi biaya', en: 'CABG SmartCost — cost prediction' },
    body: {
      id: 'Dokter bedah membuka pasien terjadwal dengan EuroSCORE II tertinggi. Model pra-operasi hanya memakai data sebelum operasi, lalu memberi perkiraan biaya, rentang skenario P10–P90 dari 1.500 simulasi, dan peluang biaya melebihi tarif penjamin.',
      en: 'The surgeon opens the scheduled patient with the highest EuroSCORE II. The pre-operative model uses only pre-surgery data and returns an expected cost, a P10–P90 band from 1,500 simulations and the probability that cost exceeds the payer tariff.',
    },
  },
  {
    id: 'explain',
    role: 'surgeon',
    route: (ctx) => `smartcost/${ctx.highRisk}`,
    target: 'sc-explain',
    title: { id: 'Prediksi yang bisa dijelaskan', en: 'Explainable prediction' },
    body: {
      id: 'Setiap prediksi diuraikan: faktor mana yang menaikkan atau menurunkan biaya dibanding pasien referensi. Kontribusinya dijumlahkan tepat sama dengan prediksi — tidak ada "kotak hitam".',
      en: 'Each prediction is decomposed: which factors raise or lower cost versus a reference patient. Contributions add up exactly to the prediction — no black box.',
    },
  },
  {
    id: 'scenarios',
    role: 'surgeon',
    route: (ctx) => `smartcost/${ctx.highRisk}`,
    target: 'sc-scenarios',
    title: { id: 'Analisis skenario', en: 'Scenario analysis' },
    body: {
      id: 'Tabel ini menunjukkan dampak finansial bila satu asumsi berubah (teknik, urgensi, jumlah graft). Ini untuk perencanaan dan konseling biaya — keputusan klinis tetap di tangan dokter, dan biaya tidak pernah dipakai untuk menolak layanan.',
      en: 'This table shows the financial effect of changing one assumption (technique, urgency, grafts). It supports planning and cost counselling — clinical decisions stay with the surgeon, and cost is never used to deny care.',
    },
  },
  {
    id: 'icu',
    role: 'surgeon',
    route: () => 'icu',
    target: 'icu-chart',
    title: { id: 'CardioICU Finance — kapasitas ICU', en: 'CardioICU Finance — ICU capacity' },
    body: {
      id: 'Dari jadwal operasi dan prediksi lama rawat ICU, sistem memproyeksikan kebutuhan tempat tidur dan ventilator 14 hari ke depan. Hari yang melebihi kapasitas ditandai merah, beserta kasus elektif yang perlu ditinjau ulang jadwalnya oleh tim.',
      en: 'From the surgical schedule and predicted ICU stay, the system projects bed and ventilator demand for 14 days. Over-capacity days turn red, with the elective cases the team may want to review.',
    },
  },
  {
    id: 'episode',
    role: 'surgeon',
    prepare: (data, ctx) => ({ flowEp: ctx.flowEp || pickFlowEpisode(data, ctx.highRisk) }),
    route: (ctx) => `episodes/${ctx.flowEp}`,
    target: 'ep-finance',
    title: { id: 'Dari operasi sampai pasien pulang', en: 'From surgery to discharge' },
    body: {
      id: 'Klik tombol emas untuk mensimulasikan: operasi dicatat (durasi CPB, perdarahan), pasien pulang dengan biaya aktual, lalu draf klaim dibuat otomatis. Perhatikan ringkasan finansial dan kartu klaim di bawahnya berubah.',
      en: 'Click the gold button to simulate: surgery is recorded (CPB time, bleeding), the patient is discharged with an actual cost, and a draft claim is created automatically. Watch the financial summary and claim card update.',
    },
    action: {
      label: { id: 'Jalankan: operasi → pulang → klaim', en: 'Run: surgery → discharge → claim' },
      detail: (ctx) => `Demo: ${ctx.flowEp} surgery recorded, discharged, draft claim created`,
      run: (s, ctx) => {
        const e = s.episodes.find((x) => x.id === ctx.flowEp);
        if (!e || e.status === 'discharged') return;
        const onPump = e.patient.technique === 'on-pump';
        e.intra = { cpbMin: onPump ? 104 : 0, xclampMin: onPump ? 68 : 0, bleedingMl: 620 };
        const post = predictCost(e.patient, { phase: 'postop', intra: e.intra, rates: s.rates });
        e.outcome = {
          icuDays: round(post.res.icuDays, 1),
          wardDays: round(post.res.wardDays, 1),
          losDays: round(post.res.icuDays + post.res.wardDays, 1),
          ventHours: Math.round(post.res.ventHours),
          transfusionUnits: Math.round(post.res.transfusionUnits),
          aki: false,
          infection: false,
          reop: false,
          actualCost: Math.round((post.total * 1.04) / 1e5) * 1e5,
        };
        e.status = 'discharged';
        // demo clock is fixed: date the stay so the patient is discharged today
        e.dischargeDate = s.meta.anchorDate;
        e.surgeryDate = addDays(s.meta.anchorDate, -Math.ceil(e.outcome.losDays));
        e.admissionDate = addDays(e.surgeryDate, -1);
        const docs = {};
        (CHECKLIST[e.payer] || []).forEach((k) => (docs[k] = k !== 'echo'));
        s.claims.push({
          id: `CL-${pad(s.claims.length + 1)}`,
          episodeId: e.id,
          mrn: e.mrn,
          surgeryDate: e.surgeryDate,
          payer: e.payer,
          dxCode: 'I25.1',
          procCode: expectedProcedureCode(e.patient.grafts),
          docs,
          expectedAmount: Math.round(expectedReimbursement(e, e.outcome.actualCost, s.tariffs) / 1000) * 1000,
          status: 'draft',
          submittedDate: null,
          paidDate: null,
          paidAmount: null,
          note: '',
          history: [{ ts: new Date().toISOString(), by: 'Guided demo', action: 'Draft claim created at discharge' }],
        });
      },
    },
  },
  {
    id: 'claims',
    role: 'finance',
    route: () => 'claims',
    target: 'claims-kpis',
    title: { id: 'CardioClaim AI — antrean klaim', en: 'CardioClaim AI — claim queue' },
    body: {
      id: 'Petugas klaim melihat semua klaim dengan skor kelengkapan dan kode temuan (R1–R8): dokumen kurang, kode tindakan tidak cocok, dugaan duplikat, LOS ekstrem. Klaim bermasalah ditahan sebelum dikirim — bukan setelah dikembalikan penjamin.',
      en: 'The claims officer sees every claim with a completeness score and finding codes (R1–R8): missing documents, procedure-code mismatch, possible duplicates, LOS outliers. Problem claims are caught before submission, not after the payer returns them.',
    },
  },
  {
    id: 'claimfix',
    role: 'finance',
    prepare: (data, ctx) => ({ codingClaim: ctx.codingClaim || pickCodingClaim(data) }),
    route: (ctx) => (ctx.codingClaim ? `claims/${ctx.codingClaim}` : 'claims'),
    target: 'claim-findings',
    title: { id: 'Temuan yang bisa ditindaklanjuti', en: 'Actionable findings' },
    body: {
      id: 'Klaim ini dikembalikan karena kode ICD-9-CM tidak sesuai jumlah graft di laporan operasi. Sistem menunjukkan kode yang seharusnya; petugas memverifikasi lalu mengirim ulang. Sistem tidak pernah menyarankan up-coding.',
      en: 'This claim was returned because the ICD-9-CM code does not match the number of grafts in the operative report. The system shows the expected code; the officer verifies and resubmits. It never suggests up-coding.',
    },
    action: {
      label: { id: 'Perbaiki kode & kirim ulang', en: 'Correct code & resubmit' },
      detail: (ctx) => `Demo: ${ctx.codingClaim} procedure code corrected and resubmitted`,
      run: (s, ctx) => {
        const c = s.claims.find((x) => x.id === ctx.codingClaim);
        if (!c) return;
        const e = s.episodes.find((x) => x.id === c.episodeId);
        c.procCode = expectedProcedureCode(e.patient.grafts);
        c.status = 'submitted';
        c.submittedDate = laterOf(s.meta.anchorDate, e.dischargeDate);
        c.note = '';
        c.history.push({ ts: new Date().toISOString(), by: 'Guided demo', action: `Procedure code corrected to ${c.procCode}; resubmitted` });
      },
    },
  },
  {
    id: 'cashflow',
    role: 'finance',
    route: () => 'cashflow',
    target: 'cf-chart',
    title: { id: 'Proyeksi arus kas', en: 'Cash flow forecast' },
    body: {
      id: 'Penerimaan klaim (dengan lag pembayaran BPJS/asuransi) dibandingkan dengan jatuh tempo invoice alat kesehatan selama 12 minggu. Asumsi bisa diubah, dan minggu yang jatuh di bawah buffer kas langsung terlihat.',
      en: 'Expected claim receipts (with BPJS/insurer payment lags) versus device-invoice due dates over 12 weeks. Assumptions are editable and weeks below the cash buffer stand out.',
    },
  },
  {
    id: 'supplier',
    role: 'supplier',
    prepare: (data, ctx) => ({ invoiceId: ctx.invoiceId || pickEligibleInvoice(data, 'SUP-G'), finId: ctx.finId || `FIN-${pad(data.financing.length + 1)}` }),
    route: () => 'supply',
    target: 'supply-table',
    title: { id: 'Supplier: verifikasi three-way match', en: 'Supplier: three-way match' },
    body: {
      id: 'Supplier alat kesehatan melihat invoicenya ke rumah sakit. Sistem mencocokkan PO, penerimaan barang, dan invoice secara otomatis — invoice "Exception" tidak bisa dibiayai. Untuk invoice yang cocok, supplier bisa mengajukan pembayaran lebih awal.',
      en: 'The device supplier sees its invoices to the hospital. PO, goods receipt and invoice are matched automatically — "Exception" invoices cannot be financed. For matched invoices the supplier can request early payment.',
    },
    action: {
      label: { id: 'Ajukan early payment (80%)', en: 'Request early payment (80%)' },
      detail: (ctx) => `Demo: early-payment financing requested for ${ctx.invoiceId}`,
      run: (s, ctx) => {
        const inv = s.invoices.find((i) => i.id === ctx.invoiceId);
        if (!inv || s.financing.some((f) => f.id === ctx.finId)) return;
        s.financing.push({
          id: ctx.finId,
          invoiceId: inv.id,
          supplierId: inv.supplierId,
          requestedDate: s.meta.anchorDate,
          advanceRate: 0.8,
          annualRate: null,
          tenorDays: diffDays(inv.dueDate, s.meta.anchorDate),
          status: 'requested',
          decisionDate: null,
          disbursedDate: null,
          settledDate: null,
          partnerNote: '',
        });
      },
    },
  },
  {
    id: 'partner',
    role: 'partner',
    route: () => 'supply',
    target: 'fin-table',
    title: { id: 'Mitra pembiayaan berizin memutuskan', en: 'Licensed partner decides' },
    body: {
      id: 'Mitra pembiayaan menerima permintaan beserta dokumen yang sudah terverifikasi, lalu memutuskan sendiri: menyetujui atau menolak, dan menetapkan bunga serta besaran dana. BTKV-FinAI 360 tidak memberi pinjaman dan tidak memegang dana.',
      en: 'The licensed partner receives the request with verified documents and decides independently: approve or decline, setting the rate and advance. BTKV-FinAI 360 does not lend and never holds funds.',
    },
    action: {
      label: { id: 'Setujui 80% @12% & cairkan', en: 'Approve 80% @12% & disburse' },
      detail: (ctx) => `Demo: ${ctx.finId} approved (80%, 12% p.a.) and disbursed`,
      run: (s, ctx) => {
        const f = s.financing.find((x) => x.id === ctx.finId);
        if (!f || f.status !== 'requested') return;
        f.status = 'disbursed';
        f.annualRate = 0.12;
        f.advanceRate = 0.8;
        f.decisionDate = s.meta.anchorDate;
        f.disbursedDate = s.meta.anchorDate;
        f.partnerNote = 'Recorded during guided demo.';
      },
    },
  },
  {
    id: 'settle',
    role: 'finance',
    route: () => 'supply',
    target: 'supply-table',
    title: { id: 'Settlement', en: 'Settlement' },
    body: {
      id: 'Saat jatuh tempo, rumah sakit membayar invoice seperti biasa. Pembayaran mengalir ke mitra sesuai perjanjian, dan sistem merekonsiliasi status pembiayaan menjadi "settled". Rumah sakit tidak menanggung biaya pembiayaan supplier.',
      en: 'At maturity the hospital pays the invoice as usual. Payment flows to the partner under the agreement and the system reconciles the financing to "settled". The hospital does not bear the supplier’s financing cost.',
    },
    action: {
      label: { id: 'Catat pembayaran RS → settled', en: 'Record hospital payment → settled' },
      detail: (ctx) => `Demo: ${ctx.invoiceId} paid by hospital; ${ctx.finId} settled`,
      run: (s, ctx) => {
        const inv = s.invoices.find((i) => i.id === ctx.invoiceId);
        const f = s.financing.find((x) => x.id === ctx.finId);
        if (!inv || inv.paidDate) return;
        inv.paidDate = s.meta.anchorDate;
        if (f && f.status === 'disbursed') {
          f.status = 'settled';
          f.settledDate = s.meta.anchorDate;
        }
      },
    },
  },
  {
    id: 'projection',
    role: 'executive',
    route: () => 'projections',
    target: 'proj-chart',
    title: { id: 'Model bisnis 5 tahun', en: 'Five-year business model' },
    body: {
      id: 'Pendapatan berasal dari langganan SaaS per rumah sakit dan biaya implementasi. Skenario moderat sama persis dengan tabel di proposal; asumsi dapat diubah dan ada analisis sensitivitas. Ini proyeksi ilustratif, bukan pendapatan aktual.',
      en: 'Revenue comes from per-hospital SaaS subscriptions and implementation fees. The moderate scenario reproduces the proposal table exactly; assumptions are editable with sensitivity analysis. Illustrative, not actual revenue.',
    },
  },
  {
    id: 'audit',
    role: 'executive',
    route: () => 'audit',
    target: 'audit-table',
    title: { id: 'Audit trail', en: 'Audit trail' },
    body: {
      id: 'Semua yang baru saja terjadi dalam demo ini — pergantian peran, operasi, perbaikan klaim, pengajuan dan keputusan pembiayaan, pembayaran — tercatat dengan waktu, pengguna, dan peran.',
      en: 'Everything that just happened in this demo — role switches, surgery, claim correction, financing request and decision, payment — is logged with time, user and role.',
    },
  },
  {
    id: 'close',
    role: 'executive',
    route: () => 'pilot',
    target: 'pilot-kpis',
    title: { id: 'Dari prototipe ke pilot nyata', en: 'From prototype to real pilot' },
    body: {
      id: 'Langkah berikutnya: pilot di 1 rumah sakit (CABG dewasa), 1–2 supplier, dan 1 mitra pembiayaan berizin, dengan target MAPE ≤15%, waktu verifikasi klaim −50%, dan kesalahan administrasi −30%. Semua target masih hipotetis sampai baseline diukur.',
      en: 'Next: a pilot with 1 hospital (adult CABG), 1–2 suppliers and 1 licensed financing partner, targeting MAPE ≤15%, −50% claim verification time and −30% administrative errors. Targets stay hypothetical until a baseline is measured.',
    },
  },
];
