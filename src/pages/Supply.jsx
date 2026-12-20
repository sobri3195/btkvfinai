import { useMemo, useState } from 'react';
import { useStore } from '../lib/store.jsx';
import { PageHeader, Card, Stat, Table, StatusBadge, SimNote, Segmented, Field, NumberInput, Modal, Badge } from '../components/ui.jsx';
import { threeWayMatch, invoiceTotal, poTotal, invoiceFinancing, FIN_STATUS_LABEL } from '../lib/finance.js';
import { rpMn, fmtDate, diffDays, sum, pct } from '../lib/util.js';
import { exportCSV } from '../lib/export.js';

export default function Supply() {
  const { data, session } = useStore();
  const [tab, setTab] = useState(session.role === 'partner' ? 'financing' : 'invoices');
  const supplierScope = session.role === 'supplier' ? session.supplierId : null;
  const supplierName = (id) => data.suppliers.find((s) => s.id === id)?.name || id;

  const invoices = useMemo(
    () =>
      data.invoices
        .filter((i) => !supplierScope || i.supplierId === supplierScope)
        .map((inv) => {
          const po = data.purchaseOrders.find((p) => p.id === inv.poId);
          const match = threeWayMatch(po, inv);
          const fin = data.financing.filter((f) => f.invoiceId === inv.id).at(-1) || null;
          return { ...inv, po, match, fin, total: invoiceTotal(inv), daysToDue: diffDays(inv.dueDate, data.meta.anchorDate) };
        })
        .reverse(),
    [data, supplierScope],
  );
  const unpaid = invoices.filter((i) => !i.paidDate);
  const overdue = unpaid.filter((i) => i.daysToDue < 0);
  const eligible = unpaid.filter((i) => i.match.matched && (!i.fin || i.fin.status === 'declined') && i.daysToDue > 0);
  const financed = data.financing.filter((f) => ['disbursed'].includes(f.status) && (!supplierScope || f.supplierId === supplierScope));

  return (
    <>
      <PageHeader
        tag="FinTech core"
        title="Medical device supply chain financing"
        subtitle={supplierScope ? `${supplierName(supplierScope)} — your invoices to ${data.hospital.name}` : 'PO → goods receipt → invoice verification → licensed partner financing → settlement'}
        actions={
          <button
            type="button"
            className="btn ghost"
            onClick={() =>
              exportCSV(
                'invoices.csv',
                [
                  { label: 'invoice', key: 'id' },
                  { label: 'po', key: 'poId' },
                  { label: 'supplier', value: (i) => supplierName(i.supplierId) },
                  { label: 'invoice_date', key: 'date' },
                  { label: 'due_date', key: 'dueDate' },
                  { label: 'amount', key: 'total' },
                  { label: 'three_way_match', value: (i) => (i.match.matched ? 'matched' : 'exception') },
                  { label: 'paid_date', key: 'paidDate' },
                  { label: 'financing_status', value: (i) => i.fin?.status || '' },
                ],
                invoices,
              )
            }
          >
            Export CSV
          </button>
        }
      />
      <SimNote>
        BTKV-FinAI 360 does not lend, hold funds or set prices. It verifies documents and shares data (with consent) with a licensed financing partner who decides independently. Partner: [TO BE CONFIRMED].
      </SimNote>
      <div className="stats-grid">
        <Stat label="Unpaid invoices" value={rpMn(sum(unpaid, (i) => i.total))} sub={`${unpaid.length} invoices`} />
        <Stat label="Overdue" value={rpMn(sum(overdue, (i) => i.total))} tone={overdue.length ? 'red' : 'green'} sub={`${overdue.length} invoices`} />
        <Stat label="Eligible for early payment" value={rpMn(sum(eligible, (i) => i.total))} tone="gold" sub="Three-way matched, not yet financed" />
        <Stat label="Outstanding financed principal" value={rpMn(sum(financed, (f) => invoiceTotal(data.invoices.find((i) => i.id === f.invoiceId)) * f.advanceRate))} tone="navy" sub={`${financed.length} disbursed, awaiting settlement`} />
      </div>
      <div className="mb">
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            ['invoices', 'Invoices & verification'],
            ['financing', 'Financing requests'],
            ['simulator', 'Financing simulator'],
            ...(supplierScope ? [] : [['pos', 'Purchase orders']]),
          ]}
        />
      </div>
      {tab === 'invoices' && <InvoiceTab invoices={invoices} supplierName={supplierName} />}
      {tab === 'financing' && <FinancingTab supplierScope={supplierScope} supplierName={supplierName} />}
      {tab === 'simulator' && <Simulator />}
      {tab === 'pos' && <PoTab supplierName={supplierName} />}
    </>
  );
}

function InvoiceTab({ invoices, supplierName }) {
  const { act, session } = useStore();
  const [open, setOpen] = useState(null);
  const [req, setReq] = useState(null);
  return (
    <Card tour="supply-table">
      <Table
        rows={invoices}
        onRowClick={(i) => setOpen(i)}
        columns={[
          { key: 'id', label: 'Invoice' },
          { key: 'supplier', label: 'Supplier', render: (i) => supplierName(i.supplierId) },
          { key: 'date', label: 'Date', render: (i) => fmtDate(i.date) },
          { key: 'dueDate', label: 'Due', render: (i) => (i.paidDate ? fmtDate(i.dueDate) : <span className={i.daysToDue < 0 ? 'neg' : ''}>{fmtDate(i.dueDate)} ({i.daysToDue}d)</span>) },
          { key: 'total', label: 'Amount', align: 'right', render: (i) => rpMn(i.total) },
          { key: 'match', label: '3-way match', render: (i) => (i.match.matched ? <Badge tone="green">Matched</Badge> : <Badge tone="red">Exception</Badge>), sort: (i) => i.match.matched },
          { key: 'paid', label: 'Payment', render: (i) => (i.paidDate ? <StatusBadge status="paid" label={`Paid ${fmtDate(i.paidDate)}`} /> : <StatusBadge status="pending" label="Unpaid" />), sort: (i) => i.paidDate || '' },
          { key: 'fin', label: 'Financing', render: (i) => (i.fin ? <StatusBadge status={i.fin.status} label={i.fin.status} /> : <span className="muted">—</span>), sort: (i) => i.fin?.status || '' },
          {
            key: 'action',
            label: '',
            nosort: true,
            render: (i) =>
              session.role === 'supplier' && !i.paidDate && i.match.matched && (!i.fin || i.fin.status === 'declined') && i.daysToDue > 0 ? (
                <button
                  type="button"
                  className="btn gold sm"
                  onClick={(e) => {
                    e.stopPropagation();
                    setReq(i);
                  }}
                >
                  Request early payment
                </button>
              ) : null,
          },
        ]}
      />
      {open && (
        <Modal title={`${open.id} — verification`} onClose={() => setOpen(null)} wide>
          <p className="small">
            {supplierName(open.supplierId)} · PO {open.poId} ({fmtDate(open.po.date)}) · goods received {fmtDate(open.po.grDate)} · invoice {fmtDate(open.date)} · due {fmtDate(open.dueDate)}
          </p>
          <Table
            dense
            rowKey="sku"
            rows={open.match.lines}
            columns={[
              { key: 'name', label: 'Item', nosort: true },
              { key: 'qty', label: 'PO qty', align: 'right', nosort: true },
              { key: 'receivedQty', label: 'Received', align: 'right', nosort: true },
              { key: 'invoicedQty', label: 'Invoiced', align: 'right', nosort: true, render: (l) => <span className={l.qtyOk ? '' : 'neg'}>{l.invoicedQty}</span> },
              { key: 'unitPrice', label: 'PO price', align: 'right', nosort: true, render: (l) => rpMn(l.unitPrice) },
              { key: 'invoicedPrice', label: 'Inv. price', align: 'right', nosort: true, render: (l) => <span className={l.priceOk ? '' : 'neg'}>{rpMn(l.invoicedPrice)}</span> },
              { key: 'ok', label: '', nosort: true, render: (l) => (l.ok ? '✓' : '✗') },
            ]}
          />
          {open.match.matched ? (
            <p className="pos">✓ PO, goods receipt and invoice match. Invoice can be presented to the financing partner (with hospital confirmation).</p>
          ) : (
            <div className="neg small">
              <b>Exceptions — resolve with supplier before payment or financing:</b>
              <ul>
                {open.match.problems.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </div>
          )}
          {['executive', 'finance'].includes(session.role) && !open.paidDate && (
            <div className="row-end">
              <button
                type="button"
                className="btn primary"
                disabled={!open.match.matched}
                onClick={() => {
                  act('invoice.paid', `${open.id} paid by hospital${open.fin?.status === 'disbursed' ? ` — ${open.fin.id} settled with partner` : ''}`, (s) => {
                    const inv = s.invoices.find((x) => x.id === open.id);
                    inv.paidDate = s.meta.anchorDate;
                    const f = s.financing.filter((x) => x.invoiceId === open.id).at(-1);
                    if (f && f.status === 'disbursed') {
                      f.status = 'settled';
                      f.settledDate = s.meta.anchorDate;
                    }
                  });
                  setOpen(null);
                }}
              >
                Record hospital payment
              </button>
            </div>
          )}
        </Modal>
      )}
      {req && <RequestModal inv={req} onClose={() => setReq(null)} />}
    </Card>
  );
}

function RequestModal({ inv, onClose }) {
  const { act } = useStore();
  const [adv, setAdv] = useState(80);
  const tenor = inv.daysToDue;
  const indicative = invoiceFinancing({ invoice: inv.total, tenorDays: tenor, advanceRate: adv / 100, annualRate: 0.12 });
  return (
    <Modal title={`Request early payment — ${inv.id}`} onClose={onClose}>
      <p className="small">
        Invoice {rpMn(inv.total)} · due in {tenor} days. The request and verified documents are shared with the licensed partner, who decides terms independently.
      </p>
      <Field label="Requested advance rate" hint="% of invoice">
        <NumberInput value={adv} onChange={setAdv} min={10} max={90} suffix="%" />
      </Field>
      <div className="calc-box">
        <div>
          <span>Indicative principal</span>
          <b>{rpMn(indicative.principal)}</b>
        </div>
        <div>
          <span>Indicative cost @ 12% p.a. (illustrative)</span>
          <b>{rpMn(indicative.cost, 2)}</b>
        </div>
      </div>
      <p className="tiny muted">Illustrative only — not an offer. Actual rate, fees and eligibility are set by the partner.</p>
      <div className="row-end">
        <button type="button" className="btn ghost" onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className="btn gold"
          disabled={!Number.isFinite(adv) || adv < 10 || adv > 90}
          onClick={() => {
            act('financing.request', `Early-payment financing requested for ${inv.id} (${adv}% advance)`, (s) => {
              s.financing.push({
                id: `FIN-${String(s.financing.length + 1).padStart(4, '0')}`,
                invoiceId: inv.id,
                supplierId: inv.supplierId,
                requestedDate: s.meta.anchorDate,
                advanceRate: adv / 100,
                annualRate: null,
                tenorDays: tenor,
                status: 'requested',
                decisionDate: null,
                disbursedDate: null,
                settledDate: null,
                partnerNote: '',
              });
            });
            onClose();
          }}
        >
          Submit request
        </button>
      </div>
    </Modal>
  );
}

function FinancingTab({ supplierScope, supplierName }) {
  const { data, act, session } = useStore();
  const [decide, setDecide] = useState(null);
  const rows = data.financing
    .filter((f) => !supplierScope || f.supplierId === supplierScope)
    .map((f) => {
      const inv = data.invoices.find((i) => i.id === f.invoiceId);
      const amt = invoiceTotal(inv);
      const calc = f.annualRate != null ? invoiceFinancing({ invoice: amt, tenorDays: f.tenorDays, advanceRate: f.advanceRate, annualRate: f.annualRate }) : null;
      return { ...f, inv, amt, calc };
    })
    .reverse();
  const isPartner = session.role === 'partner';
  return (
    <Card tour="fin-table" title="Financing requests" subtitle={isPartner ? 'Review verified invoices and record your credit decision' : 'Status of early-payment requests'}>
      <Table
        rows={rows}
        empty="No financing requests yet. Suppliers can request early payment on matched invoices."
        columns={[
          { key: 'id', label: 'Request' },
          { key: 'invoiceId', label: 'Invoice' },
          { key: 'supplier', label: 'Supplier', render: (f) => supplierName(f.supplierId) },
          { key: 'amt', label: 'Invoice', align: 'right', render: (f) => rpMn(f.amt) },
          { key: 'advanceRate', label: 'Advance', align: 'right', render: (f) => pct(f.advanceRate) },
          { key: 'annualRate', label: 'Rate p.a.', align: 'right', render: (f) => (f.annualRate != null ? pct(f.annualRate, 1) : '—') },
          { key: 'tenorDays', label: 'Tenor', align: 'right', render: (f) => `${f.tenorDays} d` },
          { key: 'principal', label: 'Principal', align: 'right', render: (f) => (f.calc ? rpMn(f.calc.principal) : '—') },
          { key: 'cost', label: 'Cost', align: 'right', render: (f) => (f.calc ? rpMn(f.calc.cost, 2) : '—') },
          { key: 'status', label: 'Status', render: (f) => <StatusBadge status={f.status} label={FIN_STATUS_LABEL[f.status]} /> },
          {
            key: 'act',
            label: '',
            nosort: true,
            render: (f) =>
              isPartner && f.status === 'requested' ? (
                <button type="button" className="btn primary sm" onClick={() => setDecide(f)}>
                  Record decision
                </button>
              ) : isPartner && f.status === 'approved' ? (
                <button
                  type="button"
                  className="btn gold sm"
                  onClick={() =>
                    act('financing.disburse', `${f.id} disbursed to ${supplierName(f.supplierId)}: ${rpMn(f.calc.principal)}`, (s) => {
                      const x = s.financing.find((y) => y.id === f.id);
                      x.status = 'disbursed';
                      x.disbursedDate = s.meta.anchorDate;
                    })
                  }
                >
                  Record disbursement
                </button>
              ) : null,
          },
        ]}
      />
      <p className="tiny muted">Settlement: when the hospital records payment of a financed invoice, the request is marked settled (payment flows to the partner under the assignment agreement).</p>
      {decide && <DecisionModal f={decide} onClose={() => setDecide(null)} />}
    </Card>
  );
}

function DecisionModal({ f, onClose }) {
  const { act } = useStore();
  const [rate, setRate] = useState(12);
  const [adv, setAdv] = useState(f.advanceRate * 100);
  const [note, setNote] = useState('');
  const calc = invoiceFinancing({ invoice: f.amt, tenorDays: f.tenorDays, advanceRate: adv / 100, annualRate: rate / 100 });
  const ok = Number.isFinite(rate) && Number.isFinite(adv) && adv > 0 && adv <= 100 && rate >= 0;
  const record = (status) =>
    act(`financing.${status}`, `${f.id} ${status} by partner${status === 'approved' ? ` (${adv}% advance, ${rate}% p.a.)` : ''}`, (s) => {
      const x = s.financing.find((y) => y.id === f.id);
      x.status = status;
      x.decisionDate = s.meta.anchorDate;
      x.partnerNote = note;
      if (status === 'approved') {
        x.annualRate = rate / 100;
        x.advanceRate = adv / 100;
      }
    });
  return (
    <Modal title={`Partner decision — ${f.id}`} onClose={onClose}>
      <p className="small">
        Invoice {f.invoiceId} · {rpMn(f.amt)} · tenor {f.tenorDays} days. Verified: PO, goods receipt and invoice matched.
      </p>
      <div className="form-grid">
        <Field label="Advance rate" hint="%">
          <NumberInput value={adv} onChange={setAdv} min={1} max={100} suffix="%" />
        </Field>
        <Field label="Annual rate" hint="simple, 365-day basis">
          <NumberInput value={rate} onChange={setRate} step={0.25} min={0} suffix="%" />
        </Field>
      </div>
      <div className="calc-box">
        <div>
          <span>Principal</span>
          <b>{rpMn(calc.principal)}</b>
        </div>
        <div>
          <span>Financing cost</span>
          <b>{rpMn(calc.cost, 2)}</b>
        </div>
        <div>
          <span>Principal + cost</span>
          <b>{rpMn(calc.principalPlusCost, 2)}</b>
        </div>
      </div>
      <Field label="Note">
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional" />
      </Field>
      <div className="row-end">
        <button
          type="button"
          className="btn ghost"
          onClick={() => {
            record('declined');
            onClose();
          }}
        >
          Decline
        </button>
        <button
          type="button"
          className="btn primary"
          disabled={!ok}
          onClick={() => {
            record('approved');
            onClose();
          }}
        >
          Approve
        </button>
      </div>
    </Modal>
  );
}

function Simulator() {
  const [v, setV] = useState({ invoice: 500, tenor: 120, adv: 80, rate: 12 });
  const ok = Object.values(v).every(Number.isFinite);
  const r = ok ? invoiceFinancing({ invoice: v.invoice * 1e6, tenorDays: v.tenor, advanceRate: v.adv / 100, annualRate: v.rate / 100 }) : null;
  const set = (k) => (x) => setV({ ...v, [k]: x });
  return (
    <div className="grid-1-2">
      <Card title="Inputs" subtitle="Defaults reproduce the proposal’s illustrative example">
        <div className="form-grid one">
          <Field label="Invoice (IDR million)">
            <NumberInput value={v.invoice} onChange={set('invoice')} min={0} />
          </Field>
          <Field label="Tenor (days)">
            <NumberInput value={v.tenor} onChange={set('tenor')} min={1} max={365} />
          </Field>
          <Field label="Advance rate">
            <NumberInput value={v.adv} onChange={set('adv')} min={0} max={100} suffix="%" />
          </Field>
          <Field label="Annual simple cost">
            <NumberInput value={v.rate} onChange={set('rate')} step={0.25} min={0} suffix="%" />
          </Field>
        </div>
        <button type="button" className="btn ghost sm" onClick={() => setV({ invoice: 500, tenor: 120, adv: 80, rate: 12 })}>
          Reset to proposal example
        </button>
      </Card>
      <Card title="Result">
        {r && (
          <>
            <div className="calc-box big">
              <div>
                <span>Principal (to supplier)</span>
                <b>{rpMn(r.principal, 2)}</b>
              </div>
              <div>
                <span>Financing cost</span>
                <b>{rpMn(r.cost, 2)}</b>
              </div>
              <div>
                <span>Principal + cost</span>
                <b>{rpMn(r.principalPlusCost, 2)}</b>
              </div>
              <div>
                <span>Unfinanced invoice</span>
                <b>{rpMn(r.unfinanced, 2)}</b>
              </div>
              <div>
                <span>Cost as % of invoice</span>
                <b>{pct(r.effectiveCostOfInvoice, 2)}</b>
              </div>
            </div>
            <p className="small muted">
              principal = invoice × advance rate · cost = principal × annual rate × days / 365. Excludes taxes and additional fees. Not an actual financing offer.
            </p>
          </>
        )}
      </Card>
    </div>
  );
}

function PoTab({ supplierName }) {
  const { data } = useStore();
  const rows = data.purchaseOrders.map((p) => ({ ...p, total: poTotal(p) })).reverse();
  return (
    <Card title="Purchase orders & goods receipts">
      <Table
        rows={rows}
        columns={[
          { key: 'id', label: 'PO' },
          { key: 'supplier', label: 'Supplier', render: (p) => supplierName(p.supplierId) },
          { key: 'date', label: 'Ordered', render: (p) => fmtDate(p.date) },
          { key: 'grDate', label: 'Received', render: (p) => (p.grDate ? fmtDate(p.grDate) : <Badge tone="amber">Awaiting delivery</Badge>) },
          { key: 'items', label: 'Items', nosort: true, render: (p) => p.lines.map((l) => `${l.qty}× ${l.name}`).join('; ') },
          { key: 'total', label: 'Value', align: 'right', render: (p) => rpMn(p.total) },
        ]}
      />
    </Card>
  );
}
