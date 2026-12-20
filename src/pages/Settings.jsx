import { useRef, useState } from 'react';
import { useStore } from '../lib/store.jsx';
import { PageHeader, Card, Field, NumberInput, Modal } from '../components/ui.jsx';
import { RATE_LABELS, DEFAULT_RATES, DEFAULT_TARIFFS } from '../lib/models.js';
import { exportJSON } from '../lib/export.js';
import { fmtDate, todayISO, rpMn } from '../lib/util.js';

export default function Settings() {
  const { data, act, reseed, replaceData } = useStore();
  const [rates, setRates] = useState(() => ({ ...data.rates }));
  const [tariffs, setTariffs] = useState(() => structuredClone(data.tariffs));
  const [confirm, setConfirm] = useState(false);
  const [msg, setMsg] = useState('');
  const fileRef = useRef(null);
  const ratesValid = Object.values(rates).every((v) => Number.isFinite(v) && v >= 0);
  const tariffValid = Object.values(tariffs.bpjs).every(Number.isFinite) && Number.isFinite(tariffs.privateLimit);

  return (
    <>
      <PageHeader tag="Governance" title="Data & settings" subtitle="Everything is stored in this browser. No backend, no server database." />
      <div className="grid-2">
        <Card title="Demo dataset" subtitle={`Demo date ${fmtDate(data.meta.anchorDate)} · ${data.episodes.length} episodes · ${data.claims.length} claims · ${data.invoices.length} invoices`}>
          <p className="small">
            The dataset is synthetic and generated deterministically in the browser. Changes you make (claims, discharges, financing decisions) are saved in <code>localStorage</code> on this device only.
          </p>
          <div className="row-gap">
            <button type="button" className="btn ghost" onClick={() => exportJSON(`btkv-finai-360-backup-${data.meta.anchorDate}.json`, data)}>
              ⤓ Export JSON backup
            </button>
            <button type="button" className="btn ghost" onClick={() => fileRef.current?.click()}>
              ⤒ Import JSON backup
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json"
              hidden
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                try {
                  replaceData(JSON.parse(await f.text()));
                  setMsg('Backup imported.');
                } catch (err) {
                  setMsg(`Import failed: ${err.message}`);
                }
                e.target.value = '';
              }}
            />
            <button type="button" className="btn danger" onClick={() => setConfirm(true)}>
              Reset demo data
            </button>
          </div>
          {msg && <p className="small">{msg}</p>}
        </Card>
        <Card title="Deployment">
          <ul className="bullets small">
            <li>Static single-page app built with Vite + React — deploy on Vercel with zero server configuration.</li>
            <li>No API keys, no database, no environment variables required.</li>
            <li>Hash-based routing (<code>#/app/…</code>) so deep links work on any static host.</li>
            <li>Production path (not in this prototype): FastAPI + PostgreSQL backend, OAuth 2.0 / SSO, HL7 FHIR & SATUSEHAT integration.</li>
          </ul>
        </Card>
      </div>

      <div className="grid-2">
        <Card title="Unit costs (SmartCost & ICU Finance)" subtitle="Illustrative — replace with the hospital’s cost-accounting values">
          <div className="form-grid one">
            {Object.keys(DEFAULT_RATES).map((k) => (
              <Field key={k} label={RATE_LABELS[k]}>
                <NumberInput value={rates[k]} onChange={(v) => setRates({ ...rates, [k]: v })} step={50000} min={0} suffix="Rp" />
              </Field>
            ))}
          </div>
          <div className="row-end">
            <button type="button" className="btn ghost sm" onClick={() => setRates({ ...DEFAULT_RATES })}>
              Defaults
            </button>
            <button
              type="button"
              className="btn primary sm"
              disabled={!ratesValid}
              onClick={() => {
                act('settings.rates', 'Unit cost table updated', (s) => (s.rates = { ...rates }));
                setMsg('Unit costs saved.');
              }}
            >
              Save unit costs
            </button>
          </div>
        </Card>
        <Card title="Reimbursement reference" subtitle="SYNTHETIC package tariffs — not official INA-CBG values">
          <div className="form-grid one">
            {['I', 'II', 'III'].map((lvl) => (
              <Field key={lvl} label={`BPJS package — severity level ${lvl}`} hint={rpMn(tariffs.bpjs[lvl])}>
                <NumberInput value={tariffs.bpjs[lvl]} onChange={(v) => setTariffs({ ...tariffs, bpjs: { ...tariffs.bpjs, [lvl]: v } })} step={1000000} suffix="Rp" />
              </Field>
            ))}
            <Field label="Private insurance — annual limit" hint={rpMn(tariffs.privateLimit)}>
              <NumberInput value={tariffs.privateLimit} onChange={(v) => setTariffs({ ...tariffs, privateLimit: v })} step={1000000} suffix="Rp" />
            </Field>
          </div>
          <p className="tiny muted">Severity: III if complication or LOS &gt; 14 d; II if diabetes or eGFR &lt; 60; else I. Applies to new calculations; existing claim amounts are kept.</p>
          <div className="row-end">
            <button type="button" className="btn ghost sm" onClick={() => setTariffs(structuredClone(DEFAULT_TARIFFS))}>
              Defaults
            </button>
            <button
              type="button"
              className="btn primary sm"
              disabled={!tariffValid}
              onClick={() => {
                act('settings.tariffs', 'Reimbursement reference updated', (s) => (s.tariffs = structuredClone(tariffs)));
                setMsg('Tariffs saved.');
              }}
            >
              Save tariffs
            </button>
          </div>
        </Card>
      </div>

      {confirm && (
        <Modal title="Reset demo data?" onClose={() => setConfirm(false)}>
          <p>This regenerates the synthetic dataset with today’s date ({fmtDate(todayISO())}) as the demo date. All changes made in this browser will be lost. This cannot be undone (export a backup first if needed).</p>
          <div className="row-end">
            <button type="button" className="btn ghost" onClick={() => setConfirm(false)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn danger"
              onClick={() => {
                reseed();
                setRates({ ...DEFAULT_RATES });
                setTariffs(structuredClone(DEFAULT_TARIFFS));
                setConfirm(false);
                setMsg('Demo data reset.');
              }}
            >
              Reset
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
