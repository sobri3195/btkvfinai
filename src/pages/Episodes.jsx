import { useMemo, useState } from 'react';
import { useStore } from '../lib/store.jsx';
import { useDerived } from '../lib/derived.js';
import { PageHeader, Card, Table, StatusBadge, Field, NumberInput, Select, Modal, SimNote, Badge } from '../components/ui.jsx';
import { rpMn, fmtDate, addDays, pct, round } from '../lib/util.js';
import { CHECKLIST, CLAIM_STATUS_LABEL, expectedProcedureCode } from '../lib/claims.js';
import { REF_PATIENT, expectedReimbursement } from '../lib/models.js';
import { exportCSV } from '../lib/export.js';

const STATUS_LABEL = { scheduled: 'Scheduled', icu: 'In ICU', ward: 'On ward', discharged: 'Discharged' };
const PAYERS = ['BPJS', 'Private insurance', 'Self-pay / corporate'];

export default function Episodes({ param }) {
  if (param === 'new') return <NewEpisode />;
  if (param) return <EpisodeDetail id={param} />;
  return <EpisodeList />;
}

function EpisodeList() {
  const { data, session } = useStore();
  const d = useDerived();
  const [status, setStatus] = useState('all');
  const [payer, setPayer] = useState('all');
  const [q, setQ] = useState('');
  const rows = useMemo(
    () =>
      data.episodes
        .filter((e) => status === 'all' || e.status === status)
        .filter((e) => payer === 'all' || e.payer === payer)
        .filter((e) => !q || `${e.id} ${e.mrn} ${e.surgeon}`.toLowerCase().includes(q.toLowerCase()))
        .slice()
        .reverse(),
    [data, status, payer, q],
  );
  const canEdit = ['executive', 'surgeon'].includes(session.role);
  return (
    <>
      <PageHeader
        tag="Patient episode management"
        title="Patient episodes"
        subtitle="Pseudonymised CABG episodes — scheduled, in-house and discharged"
        actions={
          <>
            <button
              type="button"
              className="btn ghost"
              onClick={() =>
                exportCSV('episodes.csv', EP_COLUMNS(d), rows)
              }
            >
              Export CSV
            </button>
            {canEdit && (
              <a className="btn primary" href="#/app/episodes/new">
                + New episode
              </a>
            )}
          </>
        }
      />
      <Card>
        <div className="filters">
          <input className="search" placeholder="Search episode, pseudonym, surgeon…" value={q} onChange={(e) => setQ(e.target.value)} />
          <Select value={status} onChange={setStatus} options={[['all', 'All statuses'], ...Object.entries(STATUS_LABEL)]} />
          <Select value={payer} onChange={setPayer} options={[['all', 'All payers'], ...PAYERS]} />
          <span className="muted small">{rows.length} episodes</span>
        </div>
        <Table
          rows={rows}
          maxRows={60}
          onRowClick={(e) => (window.location.hash = `#/app/episodes/${e.id}`)}
          columns={[
            { key: 'id', label: 'Episode' },
            { key: 'mrn', label: 'Pseudonym' },
            { key: 'surgeryDate', label: 'Surgery', render: (e) => fmtDate(e.surgeryDate) },
            { key: 'status', label: 'Status', render: (e) => <StatusBadge status={e.status} label={STATUS_LABEL[e.status]} /> },
            { key: 'payer', label: 'Payer' },
            { key: 'age', label: 'Age', align: 'right', render: (e) => e.patient.age, sort: (e) => e.patient.age },
            { key: 'euro', label: 'EuroSCORE II', align: 'right', render: (e) => e.patient.euroscore.toFixed(2), sort: (e) => e.patient.euroscore },
            { key: 'pred', label: 'Predicted cost', align: 'right', render: (e) => rpMn(d.ep[e.id].pre.total), sort: (e) => d.ep[e.id].pre.total },
            {
              key: 'act',
              label: 'Actual cost',
              align: 'right',
              render: (e) => (e.status === 'discharged' ? rpMn(e.outcome.actualCost) : <span className="muted">—</span>),
              sort: (e) => e.outcome?.actualCost || 0,
            },
          ]}
        />
      </Card>
    </>
  );
}

const EP_COLUMNS = (d) => [
  { label: 'episode_id', key: 'id' },
  { label: 'pseudonym', key: 'mrn' },
  { label: 'status', key: 'status' },
  { label: 'payer', key: 'payer' },
  { label: 'surgery_date', key: 'surgeryDate' },
  { label: 'discharge_date', key: 'dischargeDate' },
  { label: 'age', value: (e) => e.patient.age },
  { label: 'sex', value: (e) => e.patient.sex },
  { label: 'euroscore_ii', value: (e) => e.patient.euroscore },
  { label: 'lvef', value: (e) => e.patient.lvef },
  { label: 'egfr', value: (e) => e.patient.egfr },
  { label: 'diabetes', value: (e) => e.patient.diabetes },
  { label: 'urgency', value: (e) => e.patient.urgency },
  { label: 'grafts', value: (e) => e.patient.grafts },
  { label: 'technique', value: (e) => e.patient.technique },
  { label: 'predicted_cost_preop', value: (e) => Math.round(d.ep[e.id].pre.total) },
  { label: 'actual_cost', value: (e) => e.outcome?.actualCost ?? '' },
  { label: 'icu_days_actual', value: (e) => (e.status === 'discharged' ? e.outcome.icuDays : '') },
  { label: 'los_days_actual', value: (e) => (e.status === 'discharged' ? e.outcome.losDays : '') },
];

export function PatientForm({ value, onChange }) {
  const set = (k) => (v) => onChange({ ...value, [k]: v });
  return (
    <div className="form-grid">
      <Field label="Age (years)">
        <NumberInput value={value.age} onChange={set('age')} min={18} max={95} />
      </Field>
      <Field label="Sex">
        <Select value={value.sex} onChange={set('sex')} options={[['M', 'Male'], ['F', 'Female']]} />
      </Field>
      <Field label="BMI" hint="kg/m²">
        <NumberInput value={value.bmi} onChange={set('bmi')} step={0.1} min={14} max={50} />
      </Field>
      <Field label="Diabetes">
        <Select value={value.diabetes ? 'yes' : 'no'} onChange={(v) => set('diabetes')(v === 'yes')} options={[['no', 'No'], ['yes', 'Yes']]} />
      </Field>
      <Field label="eGFR" hint="mL/min/1.73 m²">
        <NumberInput value={value.egfr} onChange={set('egfr')} min={5} max={150} />
      </Field>
      <Field label="LVEF" hint="%">
        <NumberInput value={value.lvef} onChange={set('lvef')} min={10} max={80} />
      </Field>
      <Field label="EuroSCORE II" hint="% — enter value from the official calculator">
        <NumberInput value={value.euroscore} onChange={set('euroscore')} step={0.01} min={0.5} max={90} />
      </Field>
      <Field label="Urgency">
        <Select value={value.urgency} onChange={set('urgency')} options={[['elective', 'Elective'], ['urgent', 'Urgent'], ['emergency', 'Emergency']]} />
      </Field>
      <Field label="Planned grafts">
        <NumberInput value={value.grafts} onChange={set('grafts')} min={1} max={6} />
      </Field>
      <Field label="Technique">
        <Select value={value.technique} onChange={set('technique')} options={[['on-pump', 'On-pump (CPB)'], ['off-pump', 'Off-pump (OPCAB)']]} />
      </Field>
    </div>
  );
}

const validPatient = (p) => [p.age, p.bmi, p.egfr, p.lvef, p.euroscore, p.grafts].every((x) => Number.isFinite(x));

function NewEpisode() {
  const { data, act } = useStore();
  const [p, setP] = useState({ ...REF_PATIENT, hypertension: true });
  const [payer, setPayer] = useState('BPJS');
  const [date, setDate] = useState(addDays(data.meta.anchorDate, 7));
  const save = () => {
    const n = data.episodes.length + 1;
    const id = `EP-${String(n).padStart(4, '0')}`;
    const mrn = `PX-${Math.floor(Math.random() * 65535).toString(16).toUpperCase().padStart(4, '0')}`;
    act('episode.create', `Created ${id} (${payer}, surgery ${date})`, (s) => {
      s.episodes.push({
        id,
        mrn,
        patient: { ...p, grafts: Math.round(p.grafts) },
        payer,
        insurer: payer === 'BPJS' ? 'BPJS Kesehatan' : payer,
        surgeon: 'Surgeon A (demo)',
        admissionDate: addDays(date, -1),
        surgeryDate: date,
        dischargeDate: null,
        status: 'scheduled',
        intra: null,
        outcome: null,
        synthetic: true,
      });
    });
    window.location.hash = `#/app/episodes/${id}`;
  };
  return (
    <>
      <PageHeader tag="Patient episodes" title="New CABG episode" subtitle="Enter pre-operative variables only. Do not enter real identifiers in this demo." />
      <Card title="Pre-operative profile">
        <PatientForm value={p} onChange={setP} />
        <div className="form-grid">
          <Field label="Payer">
            <Select value={payer} onChange={setPayer} options={PAYERS} />
          </Field>
          <Field label="Planned surgery date">
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
        </div>
        <div className="row-end">
          <a className="btn ghost" href="#/app/episodes">
            Cancel
          </a>
          <button type="button" className="btn primary" disabled={!validPatient(p) || !date} onClick={save}>
            Create episode
          </button>
        </div>
      </Card>
    </>
  );
}

function EpisodeDetail({ id }) {
  const { data, act, session } = useStore();
  const d = useDerived();
  const ep = data.episodes.find((e) => e.id === id);
  const [modal, setModal] = useState(null);
  if (!ep) return <Card>Episode not found.</Card>;
  const x = d.ep[ep.id];
  const claim = data.claims.find((c) => c.episodeId === ep.id && c.status !== 'void');
  const canEdit = ['executive', 'surgeon'].includes(session.role);
  const p = ep.patient;

  return (
    <>
      <PageHeader
        tag={<a href="#/app/episodes">← Patient episodes</a>}
        title={`${ep.id} · ${ep.mrn}`}
        subtitle={`${p.age} y ${p.sex} · ${ep.payer} · ${ep.surgeon}`}
        actions={
          <>
            <a className="btn ghost" href={`#/app/smartcost/${ep.id}`}>
              Open in SmartCost
            </a>
            {canEdit && ep.status === 'scheduled' && (
              <button type="button" className="btn primary" onClick={() => setModal('surgery')}>
                Record surgery
              </button>
            )}
            {canEdit && ep.status === 'icu' && (
              <button type="button" className="btn primary" onClick={() => act('episode.transfer', `${ep.id} transferred ICU → ward`, (s) => (s.episodes.find((e) => e.id === ep.id).status = 'ward'))}>
                Transfer to ward
              </button>
            )}
            {canEdit && ep.status === 'ward' && (
              <button type="button" className="btn primary" onClick={() => setModal('discharge')}>
                Discharge
              </button>
            )}
          </>
        }
      />
      {ep.synthetic && <SimNote>Synthetic episode. Pseudonym only — no real patient data.</SimNote>}
      <div className="grid-3">
        <Card title="Status">
          <StatusBadge status={ep.status} label={STATUS_LABEL[ep.status]} />
          <dl className="dl">
            <dt>Admission</dt>
            <dd>{fmtDate(ep.admissionDate)}</dd>
            <dt>Surgery</dt>
            <dd>{fmtDate(ep.surgeryDate)}</dd>
            <dt>Discharge</dt>
            <dd>{fmtDate(ep.dischargeDate)}</dd>
          </dl>
        </Card>
        <Card title="Pre-operative profile">
          <dl className="dl">
            <dt>EuroSCORE II</dt>
            <dd>{p.euroscore.toFixed(2)}%</dd>
            <dt>LVEF / eGFR</dt>
            <dd>
              {p.lvef}% / {p.egfr}
            </dd>
            <dt>BMI · diabetes</dt>
            <dd>
              {p.bmi} · {p.diabetes ? 'yes' : 'no'}
            </dd>
            <dt>Urgency</dt>
            <dd>{p.urgency}</dd>
            <dt>Plan</dt>
            <dd>
              {p.grafts} graft(s), {p.technique}
            </dd>
          </dl>
        </Card>
        <Card tour="ep-finance" title="Financial summary">
          <dl className="dl">
            <dt>Predicted (pre-op)</dt>
            <dd>{rpMn(x.pre.total)}</dd>
            {x.post && (
              <>
                <dt>Updated (post-op model)</dt>
                <dd>{rpMn(x.post.total)}</dd>
              </>
            )}
            <dt>{x.costIsActual ? 'Actual cost' : 'Working estimate'}</dt>
            <dd>{rpMn(x.cost)}</dd>
            <dt>Expected reimbursement</dt>
            <dd>{rpMn(x.reimbursement)}</dd>
            <dt>Gap</dt>
            <dd className={x.gap < 0 ? 'neg' : 'pos'}>{rpMn(x.gap)}</dd>
          </dl>
        </Card>
      </div>

      <div className="grid-2">
        <Card title="Predicted resource use (pre-op model)">
          <dl className="dl two">
            <dt>ICU</dt>
            <dd>{x.pre.res.icuDays.toFixed(1)} d</dd>
            <dt>Ward</dt>
            <dd>{x.pre.res.wardDays.toFixed(1)} d</dd>
            <dt>Ventilation</dt>
            <dd>{x.pre.res.ventHours.toFixed(0)} h</dd>
            <dt>Transfusion</dt>
            <dd>{x.pre.res.transfusionUnits.toFixed(1)} units</dd>
            <dt>P(AKI)</dt>
            <dd>{pct(x.pre.res.pAki, 1)}</dd>
            <dt>P(infection)</dt>
            <dd>{pct(x.pre.res.pInfection, 1)}</dd>
          </dl>
          <p className="tiny muted">Resource planning only. Never used to deny or delay necessary care.</p>
        </Card>
        <Card title="Observed (intra- / post-operative)">
          {ep.intra ? (
            <dl className="dl two">
              <dt>CPB / cross-clamp</dt>
              <dd>{ep.intra.cpbMin ? `${ep.intra.cpbMin} / ${ep.intra.xclampMin} min` : 'off-pump'}</dd>
              <dt>Bleeding (12 h)</dt>
              <dd>{ep.intra.bleedingMl} mL</dd>
              {ep.status === 'discharged' && (
                <>
                  <dt>ICU / LOS</dt>
                  <dd>
                    {ep.outcome.icuDays} / {ep.outcome.losDays} d
                  </dd>
                  <dt>Ventilation</dt>
                  <dd>{ep.outcome.ventHours} h</dd>
                  <dt>Transfusion</dt>
                  <dd>{ep.outcome.transfusionUnits} units</dd>
                  <dt>Complications</dt>
                  <dd>{[ep.outcome.aki && 'AKI', ep.outcome.infection && 'infection', ep.outcome.reop && 're-exploration'].filter(Boolean).join(', ') || 'none recorded'}</dd>
                </>
              )}
            </dl>
          ) : (
            <p className="muted">Not yet operated.</p>
          )}
        </Card>
      </div>

      <Card title="Claim" right={claim && <a className="btn sm ghost" href={`#/app/claims/${claim.id}`}>Open claim →</a>}>
        {claim ? (
          <div className="row-gap">
            <b>{claim.id}</b>
            <StatusBadge status={claim.status} label={CLAIM_STATUS_LABEL[claim.status]} />
            <span>Completeness score {d.claim[claim.id]?.score}/100</span>
            <span className="muted">Expected {rpMn(claim.expectedAmount)}</span>
          </div>
        ) : (
          <p className="muted">A draft claim is created automatically at discharge.</p>
        )}
      </Card>

      {modal === 'surgery' && <SurgeryModal ep={ep} onClose={() => setModal(null)} />}
      {modal === 'discharge' && <DischargeModal ep={ep} onClose={() => setModal(null)} />}
    </>
  );
}

function SurgeryModal({ ep, onClose }) {
  const { data, act } = useStore();
  const onPump = ep.patient.technique === 'on-pump';
  const [v, setV] = useState({ cpbMin: onPump ? 95 : 0, xclampMin: onPump ? 60 : 0, bleedingMl: 500, grafts: ep.patient.grafts });
  const ok = [v.cpbMin, v.xclampMin, v.bleedingMl, v.grafts].every(Number.isFinite);
  return (
    <Modal title={`Record surgery — ${ep.id}`} onClose={onClose}>
      <div className="form-grid">
        {onPump && (
          <>
            <Field label="CPB duration (min)">
              <NumberInput value={v.cpbMin} onChange={(x) => setV({ ...v, cpbMin: x })} min={0} />
            </Field>
            <Field label="Aortic cross-clamp (min)">
              <NumberInput value={v.xclampMin} onChange={(x) => setV({ ...v, xclampMin: x })} min={0} />
            </Field>
          </>
        )}
        <Field label="Chest-drain bleeding, first 12 h (mL)">
          <NumberInput value={v.bleedingMl} onChange={(x) => setV({ ...v, bleedingMl: x })} min={0} />
        </Field>
        <Field label="Grafts performed">
          <NumberInput value={v.grafts} onChange={(x) => setV({ ...v, grafts: x })} min={1} max={6} />
        </Field>
      </div>
      <p className="small muted">Saving moves the episode to ICU (demo date {fmtDate(data.meta.anchorDate)}) and enables the post-operative cost update.</p>
      <div className="row-end">
        <button type="button" className="btn ghost" onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className="btn primary"
          disabled={!ok}
          onClick={() => {
            act('episode.surgery', `${ep.id} surgery recorded (CPB ${v.cpbMin} min, bleeding ${v.bleedingMl} mL)`, (s) => {
              const e = s.episodes.find((x) => x.id === ep.id);
              e.intra = { cpbMin: v.cpbMin, xclampMin: v.xclampMin, bleedingMl: v.bleedingMl };
              e.patient.grafts = Math.round(v.grafts);
              e.surgeryDate = s.meta.anchorDate;
              e.status = 'icu';
            });
            onClose();
          }}
        >
          Save
        </button>
      </div>
    </Modal>
  );
}

function DischargeModal({ ep, onClose }) {
  const { data, act } = useStore();
  const d = useDerived();
  const est = d.ep[ep.id].post || d.ep[ep.id].pre;
  const [v, setV] = useState({
    icuDays: round(est.res.icuDays, 1),
    wardDays: round(est.res.wardDays, 1),
    ventHours: Math.round(est.res.ventHours),
    transfusionUnits: Math.round(est.res.transfusionUnits),
    aki: false,
    infection: false,
    reop: false,
    actualCost: Math.round(est.total / 1e5) * 1e5,
  });
  const num = (k) => (x) => setV({ ...v, [k]: x });
  const ok = ['icuDays', 'wardDays', 'ventHours', 'transfusionUnits', 'actualCost'].every((k) => Number.isFinite(v[k]));
  return (
    <Modal title={`Discharge — ${ep.id}`} onClose={onClose} wide>
      <p className="small muted">Enter the observed values from the hospital information system. Fields are pre-filled with the model estimate only for convenience — replace them with actual data.</p>
      <div className="form-grid">
        <Field label="ICU days">
          <NumberInput value={v.icuDays} onChange={num('icuDays')} step={0.1} min={0} />
        </Field>
        <Field label="Ward days">
          <NumberInput value={v.wardDays} onChange={num('wardDays')} step={0.1} min={0} />
        </Field>
        <Field label="Ventilation (h)">
          <NumberInput value={v.ventHours} onChange={num('ventHours')} min={0} />
        </Field>
        <Field label="Blood units">
          <NumberInput value={v.transfusionUnits} onChange={num('transfusionUnits')} min={0} />
        </Field>
        <Field label="Actual total cost (Rp)" hint="From cost accounting / billing">
          <NumberInput value={v.actualCost} onChange={num('actualCost')} step={100000} min={0} />
        </Field>
        <Field label="Complications">
          <div className="checks">
            {[
              ['aki', 'AKI'],
              ['infection', 'Infection'],
              ['reop', 'Re-exploration'],
            ].map(([k, l]) => (
              <label key={k} className="check">
                <input type="checkbox" checked={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.checked })} /> {l}
              </label>
            ))}
          </div>
        </Field>
      </div>
      <div className="row-end">
        <button type="button" className="btn ghost" onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className="btn primary"
          disabled={!ok}
          onClick={() => {
            act('episode.discharge', `${ep.id} discharged; draft claim created`, (s) => {
              const e = s.episodes.find((x) => x.id === ep.id);
              e.status = 'discharged';
              e.outcome = { ...v, losDays: round(v.icuDays + v.wardDays, 1) };
              // demo clock does not advance, so discharge is dated surgery + observed LOS
              e.dischargeDate = addDays(e.surgeryDate, Math.max(1, Math.ceil(e.outcome.losDays)));
              const docs = {};
              (CHECKLIST[e.payer] || []).forEach((k) => (docs[k] = false));
              const cid = `CL-${String(s.claims.length + 1).padStart(4, '0')}`;
              s.claims.push({
                id: cid,
                episodeId: e.id,
                mrn: e.mrn,
                surgeryDate: e.surgeryDate,
                payer: e.payer,
                dxCode: 'I25.1',
                procCode: expectedProcedureCode(e.patient.grafts),
                docs,
                expectedAmount: Math.round(expectedReimbursement(e, v.actualCost, s.tariffs) / 1000) * 1000,
                status: 'draft',
                submittedDate: null,
                paidDate: null,
                paidAmount: null,
                note: '',
                history: [],
              });
            });
            onClose();
          }}
        >
          Discharge & create claim
        </button>
      </div>
      <p className="tiny muted">
        Status: <Badge tone="muted">{ep.status}</Badge> → discharged (dated surgery + observed length of stay)
      </p>
    </Modal>
  );
}
