import { useMemo, useState } from 'react';
import { useStore } from '../lib/store.jsx';
import { useDerived } from '../lib/derived.js';
import { PageHeader, Card, Stat, Table, StatusBadge, SimNote, Select, Field, NumberInput, Modal, Badge, ProgressBar } from '../components/ui.jsx';
import { rpMn, fmtDate, pct, sum, mean, diffDays, laterOf } from '../lib/util.js';
import { DOCS, CLAIM_STATUS_LABEL, requiredDocs, expectedProcedureCode } from '../lib/claims.js';
import { exportCSV } from '../lib/export.js';

export default function Claims({ param }) {
  return param ? <ClaimDetail id={param} /> : <ClaimList />;
}

function ClaimList() {
  const { data } = useStore();
  const d = useDerived();
  const [status, setStatus] = useState('all');
  const [payer, setPayer] = useState('all');
  const rows = useMemo(
    () =>
      data.claims
        .filter((c) => status === 'all' || c.status === status)
        .filter((c) => payer === 'all' || c.payer === payer)
        .slice()
        .reverse(),
    [data, status, payer],
  );
  const active = data.claims.filter((c) => c.status !== 'void');
  const receivable = active.filter((c) => ['submitted', 'pending'].includes(c.status));
  const blocked = active.filter((c) => ['draft', 'pending'].includes(c.status) && !d.claim[c.id].ready);
  const paid = active.filter((c) => c.status === 'paid');
  const avgDays = mean(paid, (c) => diffDays(c.paidDate, c.submittedDate));
  const gapTotal = sum(active, (c) => d.ep[c.episodeId].gap);

  return (
    <>
      <PageHeader
        tag="MVP module 2"
        title="CardioClaim AI"
        subtitle="Claim completeness, coding consistency, duplicate detection and reimbursement-gap analysis"
        actions={
          <button
            type="button"
            className="btn ghost"
            onClick={() =>
              exportCSV(
                'claims.csv',
                [
                  { label: 'claim_id', key: 'id' },
                  { label: 'episode_id', key: 'episodeId' },
                  { label: 'payer', key: 'payer' },
                  { label: 'status', key: 'status' },
                  { label: 'icd10', key: 'dxCode' },
                  { label: 'icd9cm', key: 'procCode' },
                  { label: 'completeness_score', value: (c) => d.claim[c.id].score },
                  { label: 'issues', value: (c) => d.claim[c.id].issues.map((i) => `${i.id}:${i.title}`).join(' | ') },
                  { label: 'expected_amount', key: 'expectedAmount' },
                  { label: 'paid_amount', key: 'paidAmount' },
                  { label: 'submitted', key: 'submittedDate' },
                  { label: 'paid', key: 'paidDate' },
                  { label: 'cost', value: (c) => Math.round(d.ep[c.episodeId].cost) },
                ],
                rows,
              )
            }
          >
            Export CSV
          </button>
        }
      />
      <SimNote>Rules are transparent and explainable. Flags are suggestions for human review — the system never rejects a claim or changes clinical facts.</SimNote>
      <div className="stats-grid" data-tour="claims-kpis">
        <Stat label="Active claims" value={active.length} sub={`${active.filter((c) => c.status === 'ready').length} ready to submit`} />
        <Stat label="Blocked by high-severity issue" value={blocked.length} tone={blocked.length ? 'amber' : 'green'} sub="Missing docs, coding, duplicates" />
        <Stat label="Receivable (submitted + returned)" value={rpMn(sum(receivable, (c) => c.expectedAmount))} tone="navy" sub={`${receivable.length} claims`} />
        <Stat label="Avg submit → payment" value={`${avgDays.toFixed(0)} days`} sub={`${paid.length} paid claims`} />
        <Stat label="Average completeness score" value={`${mean(active, (c) => d.claim[c.id].score).toFixed(0)}/100`} tone="teal" />
        <Stat label="Net reimbursement gap" value={rpMn(gapTotal)} tone={gapTotal < 0 ? 'red' : 'green'} sub="Expected reimbursement − cost, all claims" />
      </div>
      <Card>
        <div className="filters">
          <Select value={status} onChange={setStatus} options={[['all', 'All statuses'], ...Object.entries(CLAIM_STATUS_LABEL)]} />
          <Select value={payer} onChange={setPayer} options={[['all', 'All payers'], 'BPJS', 'Private insurance', 'Self-pay / corporate']} />
          <span className="muted small">{rows.length} claims</span>
        </div>
        <Table
          rows={rows}
          maxRows={80}
          onRowClick={(c) => (window.location.hash = `#/app/claims/${c.id}`)}
          columns={[
            { key: 'id', label: 'Claim' },
            { key: 'episodeId', label: 'Episode' },
            { key: 'payer', label: 'Payer' },
            { key: 'status', label: 'Status', render: (c) => <StatusBadge status={c.status} label={CLAIM_STATUS_LABEL[c.status]} /> },
            {
              key: 'score',
              label: 'Score',
              align: 'right',
              render: (c) => <ScorePill score={d.claim[c.id].score} />,
              sort: (c) => d.claim[c.id].score,
            },
            {
              key: 'issues',
              label: 'Issues',
              render: (c) =>
                d.claim[c.id].issues.length ? (
                  <span className="issue-chips">
                    {d.claim[c.id].issues.map((i) => (
                      <Badge key={i.id} tone={i.severity === 'high' ? 'red' : i.severity === 'medium' ? 'amber' : 'muted'} title={i.title}>
                        {i.id}
                      </Badge>
                    ))}
                  </span>
                ) : (
                  <span className="muted">—</span>
                ),
              sort: (c) => d.claim[c.id].issues.length,
            },
            { key: 'expectedAmount', label: 'Expected', align: 'right', render: (c) => rpMn(c.expectedAmount) },
            { key: 'gap', label: 'Gap', align: 'right', render: (c) => <span className={d.ep[c.episodeId].gap < 0 ? 'neg' : 'pos'}>{rpMn(d.ep[c.episodeId].gap)}</span>, sort: (c) => d.ep[c.episodeId].gap },
          ]}
        />
      </Card>
    </>
  );
}

function ScorePill({ score }) {
  const tone = score >= 90 ? 'green' : score >= 70 ? 'amber' : 'red';
  return <Badge tone={tone}>{score}</Badge>;
}

function ClaimDetail({ id }) {
  const { data, act, session } = useStore();
  const d = useDerived();
  const claim = data.claims.find((c) => c.id === id);
  const [modal, setModal] = useState(null);
  if (!claim) return <Card>Claim not found.</Card>;
  const ep = data.episodes.find((e) => e.id === claim.episodeId);
  const chk = d.claim[claim.id];
  const x = d.ep[ep.id];
  const req = requiredDocs(claim, ep);
  const editable = ['draft', 'ready', 'pending'].includes(claim.status) && ['executive', 'finance'].includes(session.role);

  const mutate = (action, detail, fn) =>
    act(action, detail, (s) => {
      const c = s.claims.find((y) => y.id === claim.id);
      fn(c, s);
      c.history.push({ ts: new Date().toISOString(), by: session.name, action: detail });
    });

  const toggleDoc = (k) => mutate('claim.document', `${claim.id}: ${DOCS[k]} marked ${claim.docs[k] ? 'missing' : 'received'}`, (c) => (c.docs[k] = !c.docs[k]));

  return (
    <>
      <PageHeader
        tag={<a href="#/app/claims">← CardioClaim AI</a>}
        title={`Claim ${claim.id}`}
        subtitle={`${ep.id} · ${ep.mrn} · ${claim.payer} · surgery ${fmtDate(ep.surgeryDate)} · discharge ${fmtDate(ep.dischargeDate)}`}
        actions={
          editable && (
            <>
              {chk.issues.some((i) => i.id === 'R7') && (
                <button type="button" className="btn ghost" onClick={() => mutate('claim.void', `${claim.id} voided as duplicate after human review`, (c) => (c.status = 'void'))}>
                  Void as duplicate
                </button>
              )}
              <button
                type="button"
                className="btn primary"
                disabled={!chk.ready}
                title={chk.ready ? '' : 'Resolve high-severity issues first'}
                onClick={() =>
                  mutate('claim.submit', `${claim.id} submitted to ${claim.payer}`, (c, s) => {
                    c.status = 'submitted';
                    c.submittedDate = laterOf(s.meta.anchorDate, ep.dischargeDate);
                    c.note = '';
                  })
                }
              >
                {claim.status === 'pending' ? 'Resubmit' : 'Mark as submitted'}
              </button>
            </>
          )
        }
      />
      <div className="grid-1-2">
        <div className="stack">
          <Card title="Readiness">
            <div className="score-big">
              <span>{chk.score}</span>/100
            </div>
            <ProgressBar value={chk.score / 100} tone={chk.score >= 90 ? 'green' : chk.score >= 70 ? 'amber' : 'red'} />
            <p className="mt-sm">
              <StatusBadge status={claim.status} label={CLAIM_STATUS_LABEL[claim.status]} /> {chk.ready ? <Badge tone="green">No blocking issues</Badge> : <Badge tone="red">Blocked</Badge>}
            </p>
            {claim.note && <p className="small muted">{claim.note}</p>}
          </Card>
          <Card title="Reimbursement gap calculator">
            <dl className="dl">
              <dt>{x.costIsActual ? 'Actual cost' : 'Estimated cost'}</dt>
              <dd>{rpMn(x.cost)}</dd>
              <dt>Expected reimbursement</dt>
              <dd>{rpMn(claim.expectedAmount)}</dd>
              <dt>Gap (expected − cost)</dt>
              <dd className={claim.expectedAmount - x.cost < 0 ? 'neg' : 'pos'}>{rpMn(claim.expectedAmount - x.cost)}</dd>
              <dt>Coverage ratio</dt>
              <dd>{pct(claim.expectedAmount / x.cost)}</dd>
              {claim.paidAmount != null && (
                <>
                  <dt>Paid</dt>
                  <dd>
                    {rpMn(claim.paidAmount)} on {fmtDate(claim.paidDate)}
                  </dd>
                  <dt>Short-payment</dt>
                  <dd>{rpMn(claim.expectedAmount - claim.paidAmount)}</dd>
                </>
              )}
            </dl>
            <p className="tiny muted">{claim.payer === 'BPJS' ? 'BPJS amounts use a SYNTHETIC package tariff — replace with the official INA-CBG tariff in the pilot.' : 'Private / self-pay amounts derive from billed charges (synthetic markup).'}</p>
          </Card>
          {['submitted', 'pending'].includes(claim.status) && ['executive', 'finance'].includes(session.role) && (
            <Card title="Payer response">
              <p className="small muted">Record the response received from the payer (manual entry — no live payer integration in this prototype).</p>
              <div className="row-gap">
                <button type="button" className="btn primary sm" onClick={() => setModal('paid')}>
                  Record payment
                </button>
                <button type="button" className="btn ghost sm" onClick={() => mutate('claim.returned', `${claim.id} returned by payer for correction`, (c) => ((c.status = 'pending'), (c.note = 'Returned by payer for correction.')))}>
                  Returned
                </button>
                <button type="button" className="btn ghost sm" onClick={() => mutate('claim.rejected', `${claim.id} rejected by payer`, (c) => ((c.status = 'rejected'), (c.note = 'Rejected by payer — appeal possible.')))}>
                  Rejected
                </button>
              </div>
            </Card>
          )}
        </div>

        <div className="stack">
          <Card tour="claim-findings" title="Findings" subtitle="Explainable rules R1–R8 · every finding needs human confirmation">
            {chk.issues.length ? (
              <ul className="issues">
                {chk.issues.map((i) => (
                  <li key={i.id} className={`issue sev-${i.severity}`}>
                    <div>
                      <Badge tone={i.severity === 'high' ? 'red' : i.severity === 'medium' ? 'amber' : 'muted'}>
                        {i.id} · {i.severity}
                      </Badge>{' '}
                      <b>{i.title}</b>
                    </div>
                    <div className="small muted">{i.detail}</div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="pos">✓ All checks passed.</p>
            )}
          </Card>
          <div className="grid-2">
            <Card title="Document checklist" subtitle={`${req.length - chk.missing.length}/${req.length} received`}>
              <ul className="checklist">
                {req.map((k) => (
                  <li key={k}>
                    <label className={`check ${claim.docs[k] ? 'done' : ''}`}>
                      <input type="checkbox" checked={!!claim.docs[k]} disabled={!editable} onChange={() => toggleDoc(k)} />
                      {DOCS[k]}
                    </label>
                  </li>
                ))}
              </ul>
              <p className="tiny muted">Demo: tick to mark a document as received & verified. Production: documents are pulled from the EMR / SATUSEHAT-compatible sources.</p>
            </Card>
            <Card title="Coding">
              <Field label="Primary diagnosis (ICD-10)">
                <input
                  key={claim.dxCode}
                  defaultValue={claim.dxCode}
                  disabled={!editable}
                  onBlur={(e) => {
                    const v = e.target.value.trim().toUpperCase();
                    if (v !== claim.dxCode) act('claim.coding', `${claim.id}: ICD-10 set to ${v}`, (s) => (s.claims.find((c) => c.id === claim.id).dxCode = v));
                  }}
                />
              </Field>
              <Field label="Procedure (ICD-9-CM)" hint={`Operative report: ${ep.patient.grafts} graft(s) → ${expectedProcedureCode(ep.patient.grafts)}`}>
                <select
                  value={claim.procCode}
                  disabled={!editable}
                  onChange={(e) => act('claim.coding', `${claim.id}: ICD-9-CM set to ${e.target.value}`, (s) => (s.claims.find((c) => c.id === claim.id).procCode = e.target.value))}
                >
                  {['36.10', '36.11', '36.12', '36.13', '36.14'].map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </Field>
              <p className="tiny muted">Coding must reflect the clinical record. The tool checks consistency; it never suggests up-coding.</p>
            </Card>
          </div>
          <Card title="Claim history">
            {claim.history.length ? (
              <ul className="timeline">
                {claim.history
                  .slice()
                  .reverse()
                  .map((h, i) => (
                    <li key={i}>
                      <span className="tiny muted">{new Date(h.ts).toLocaleString('en-GB')}</span> · {h.by} — {h.action}
                    </li>
                  ))}
              </ul>
            ) : (
              <p className="muted small">
                No actions in this browser yet. {claim.submittedDate && `Submitted ${fmtDate(claim.submittedDate)}.`} {claim.paidDate && `Paid ${fmtDate(claim.paidDate)}.`}
              </p>
            )}
          </Card>
        </div>
      </div>
      {modal === 'paid' && <PaymentModal claim={claim} onClose={() => setModal(null)} onSave={(amt) => mutate('claim.paid', `${claim.id} payment recorded: ${rpMn(amt)}`, (c, s) => ((c.status = 'paid'), (c.paidAmount = amt), (c.paidDate = laterOf(s.meta.anchorDate, c.submittedDate)), (c.note = '')))} />}
    </>
  );
}

function PaymentModal({ claim, onClose, onSave }) {
  const [amt, setAmt] = useState(claim.expectedAmount);
  return (
    <Modal title={`Record payment — ${claim.id}`} onClose={onClose}>
      <Field label="Amount received (Rp)">
        <NumberInput value={amt} onChange={setAmt} step={100000} min={0} />
      </Field>
      <div className="row-end">
        <button type="button" className="btn ghost" onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className="btn primary"
          disabled={!Number.isFinite(amt) || amt <= 0}
          onClick={() => {
            onSave(amt);
            onClose();
          }}
        >
          Save
        </button>
      </div>
    </Modal>
  );
}
