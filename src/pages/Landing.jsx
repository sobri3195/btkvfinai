import { Logo } from '../components/Logo.jsx';
import { invoiceFinancing } from '../lib/finance.js';
import { rpMn } from '../lib/util.js';
import { StartDemoButton } from '../components/DemoTour.jsx';

const FLOW = [
  ['Hospital procurement', 'Purchase order for valves, stent grafts or other devices.'],
  ['Digital verification', 'Purchase order, goods receipt and invoice are matched automatically.'],
  ['Financial assessment', 'Payment history, due dates and hospital cash flow are summarised.'],
  ['Licensed partner decides', 'A licensed financier independently assesses and approves financing.'],
  ['Supplier is paid early', 'Supplier receives financing under the agreed terms.'],
  ['Settlement & monitoring', 'Invoice payment and financing reconciliation are tracked.'],
];

const MODULES = [
  ['CABG SmartCost', 'Pre-operative cost prediction with P10–P90 scenario bands and an explainable cost breakdown for every patient episode.', '∑'],
  ['CardioClaim AI', 'Document checklist, coding consistency, duplicate detection and reimbursement-gap analysis — every flag goes to human review.', '✓'],
  ['CardioICU Finance', '14-day ICU bed and ventilator forecast from the surgical schedule, with cost projection and capacity alerts.', '⛑'],
];

export default function Landing() {
  const demo = invoiceFinancing({ invoice: 500e6, tenorDays: 120, advanceRate: 0.8, annualRate: 0.12 });
  return (
    <div className="landing">
      <header className="land-nav">
        <Logo light />
        <nav>
          <a href="#mvp">MVP</a>
          <a href="#fintech">FinTech</a>
          <a href="#safeguards">Safeguards</a>
          <StartDemoButton className="btn outline-light sm">▶ Guided demo</StartDemoButton>
          <a className="btn gold sm" href="#/login">
            Open prototype
          </a>
        </nav>
      </header>

      <section className="hero">
        <div className="hero-inner">
          <div className="eyebrow gold">AFTECH Innovator Competition 2027 · MedTech · Pilot to Impact</div>
          <h1>
            AI-powered medical device supply-chain financing & surgical financial intelligence
          </h1>
          <p className="hero-tag">Predicting Costs. Connecting Finance. Optimizing Surgery. Saving Lives.</p>
          <p className="hero-sub">
            BTKV-FinAI 360 connects cardiothoracic & vascular surgery data with hospital finance — cost prediction, smarter claims, ICU capacity planning and
            invoice financing through licensed partners. Initial MVP: adult CABG.
          </p>
          <div className="hero-cta">
            <a className="btn gold lg" href="#/login">
              Open interactive prototype →
            </a>
            <StartDemoButton className="btn outline-light lg">▶ Start guided demo (5 min)</StartDemoButton>
          </div>
          <div className="hero-note">Prototype with synthetic data · runs fully in your browser · no real patients or transactions</div>
        </div>
        <div className="hero-art" aria-hidden="true">
          <svg viewBox="0 0 400 260">
            <defs>
              <linearGradient id="hg" x1="0" x2="1">
                <stop offset="0" stopColor="#0E9AA7" />
                <stop offset="1" stopColor="#10B981" />
              </linearGradient>
            </defs>
            {[0, 1, 2, 3].map((i) => (
              <line key={i} x1="0" x2="400" y1={50 + i * 50} y2={50 + i * 50} stroke="#ffffff" strokeOpacity="0.07" />
            ))}
            <path d="M0 170 H90 L110 130 L130 210 L150 90 L170 160 H210 L240 120 L270 135 L300 80 L330 95 L360 50 L400 40" fill="none" stroke="url(#hg)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="360" cy="50" r="7" fill="#D4A537" />
            <circle cx="360" cy="50" r="15" fill="none" stroke="#D4A537" strokeOpacity="0.4" />
            <g fontFamily="inherit" fill="#fff">
              <rect x="14" y="16" width="200" height="58" rx="10" fill="#ffffff" fillOpacity="0.08" stroke="#ffffff" strokeOpacity="0.15" />
              <text x="28" y="38" fontSize="11" opacity="0.7">Predicted CABG cost</text>
              <text x="28" y="60" fontSize="16" fontWeight="700">P50 · scenario band</text>
              <rect x="186" y="188" width="206" height="58" rx="10" fill="#ffffff" fillOpacity="0.08" stroke="#ffffff" strokeOpacity="0.15" />
              <text x="200" y="210" fontSize="11" opacity="0.7">Invoice → licensed partner</text>
              <text x="200" y="232" fontSize="16" fontWeight="700">3-way matched ✓</text>
            </g>
          </svg>
        </div>
      </section>

      <section className="land-section" id="problem">
        <div className="land-grid-3">
          <div className="land-card">
            <h3>Cost uncertainty</h3>
            <p>Cardiac surgery costs vary widely with patient risk, ICU stay and complications — making budgeting and counselling hard.</p>
          </div>
          <div className="land-card">
            <h3>Slow, error-prone claims</h3>
            <p>Missing documents and coding mismatches delay reimbursement and widen the gap between cost and payment.</p>
          </div>
          <div className="land-card">
            <h3>Delayed device payments</h3>
            <p>Long payment cycles for high-value devices (valves, stent grafts) strain suppliers’ working capital.</p>
          </div>
        </div>
      </section>

      <section className="land-section alt" id="mvp">
        <h2>MVP: three working modules</h2>
        <p className="muted center">Each module in the prototype runs on real calculations over a synthetic demonstration dataset.</p>
        <div className="land-grid-3">
          {MODULES.map(([t, d, ic]) => (
            <div className="land-card feature" key={t}>
              <div className="feature-icon">{ic}</div>
              <h3>{t}</h3>
              <p>{d}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="land-section" id="fintech">
        <h2>FinTech transaction mechanism</h2>
        <ol className="flow">
          {FLOW.map(([t, d], i) => (
            <li key={t}>
              <span className="flow-n">{i + 1}</span>
              <b>{t}</b>
              <span>{d}</span>
            </li>
          ))}
        </ol>
        <div className="demo-calc">
          <div>
            <h3>Invoice financing — illustrative example</h3>
            <p className="muted small">Principal = invoice × advance rate; cost = principal × annual rate × days / 365. Excludes taxes and fees. Not a financing offer.</p>
          </div>
          <div className="demo-calc-grid">
            <div>
              <span>Invoice</span>
              <b>{rpMn(500e6, 0)}</b>
            </div>
            <div>
              <span>Tenor · advance · rate</span>
              <b>120 d · 80% · 12%</b>
            </div>
            <div>
              <span>Principal to supplier</span>
              <b>{rpMn(demo.principal, 0)}</b>
            </div>
            <div>
              <span>Financing cost</span>
              <b>{rpMn(demo.cost, 2)}</b>
            </div>
            <div>
              <span>Principal + cost</span>
              <b>{rpMn(demo.principalPlusCost, 2)}</b>
            </div>
            <div>
              <span>Unfinanced invoice</span>
              <b>{rpMn(demo.unfinanced, 0)}</b>
            </div>
          </div>
        </div>
      </section>

      <section className="land-section alt" id="safeguards">
        <h2>Responsible by design</h2>
        <div className="land-grid-3">
          <div className="land-card">
            <h3>No lending, no insuring</h3>
            <p>BTKV-FinAI 360 prepares and verifies data. Financing decisions remain with licensed partners.</p>
          </div>
          <div className="land-card">
            <h3>Care is never denied</h3>
            <p>Clinical risk or financial status is never used to deny necessary care. Physicians keep clinical decisions.</p>
          </div>
          <div className="land-card">
            <h3>Human oversight & audit</h3>
            <p>Every flag is explainable and reviewed by a person. Every action is written to an audit trail.</p>
          </div>
        </div>
      </section>

      <section className="land-cta">
        <h2>Explore the prototype</h2>
        <p>Take the 15-step guided demo (Bahasa Indonesia / English), or sign in with any demo role and explore freely.</p>
        <div className="hero-cta center-row">
          <StartDemoButton className="btn gold lg">▶ Start guided demo</StartDemoButton>
          <a className="btn outline-light lg" href="#/login">
            Explore on my own →
          </a>
        </div>
      </section>

      <footer className="land-foot">
        <Logo light size={28} />
        <div>
          Innovator: Muhammad Sobri Maulana · Concept stage — no funding, clinical results or partnerships are claimed. All data shown is synthetic.
        </div>
      </footer>
    </div>
  );
}
