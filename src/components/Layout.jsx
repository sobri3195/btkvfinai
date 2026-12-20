import { useState } from 'react';
import { Logo } from './Logo.jsx';
import { useStore, ROLES, can } from '../lib/store.jsx';
import { fmtDate } from '../lib/util.js';
import { StartDemoButton, useDemo } from './DemoTour.jsx';

export const NAV = [
  { group: 'Overview' },
  { route: 'dashboard', label: 'Executive dashboard', icon: '◧' },
  { route: 'episodes', label: 'Patient episodes', icon: '♥' },
  { group: 'MVP modules' },
  { route: 'smartcost', label: 'CABG SmartCost', icon: '∑' },
  { route: 'claims', label: 'CardioClaim AI', icon: '✓' },
  { route: 'icu', label: 'CardioICU Finance', icon: '⛑' },
  { group: 'FinTech' },
  { route: 'supply', label: 'Supply chain financing', icon: '⇄' },
  { route: 'cashflow', label: 'Cash flow forecast', icon: '≈' },
  { route: 'projections', label: '5-year projection', icon: '↗' },
  { group: 'Pilot to impact' },
  { route: 'pilot', label: 'Pilot & KPIs', icon: '◎' },
  { route: 'modules', label: 'Module roadmap', icon: '▦' },
  { group: 'Governance' },
  { route: 'reports', label: 'Reports & export', icon: '⎙' },
  { route: 'audit', label: 'Audit trail', icon: '☰' },
  { route: 'settings', label: 'Data & settings', icon: '⚙' },
];

export function Layout({ route, children }) {
  const { session, logout, data } = useStore();
  const demo = useDemo();
  const [open, setOpen] = useState(false);
  const role = ROLES[session.role];
  const items = NAV.filter((n, i) => {
    if (n.group) {
      // show group header only if any following item (until next group) is allowed
      for (let j = i + 1; j < NAV.length && !NAV[j].group; j += 1) if (can(session.role, NAV[j].route)) return true;
      return false;
    }
    return can(session.role, n.route);
  });
  return (
    <div className="shell">
      <aside className={`sidebar ${open ? 'open' : ''}`}>
        <div className="sidebar-top">
          <a href="#/" className="brand">
            <Logo light size={34} />
          </a>
          <button type="button" className="icon-btn light mobile-only" onClick={() => setOpen(false)} aria-label="Close menu">
            ×
          </button>
        </div>
        <nav>
          {items.map((n) =>
            n.group ? (
              <div className="nav-group" key={n.group}>
                {n.group}
              </div>
            ) : (
              <a key={n.route} href={`#/app/${n.route}`} className={`nav-item ${route === n.route ? 'active' : ''}`} onClick={() => setOpen(false)}>
                <span className="nav-icon">{n.icon}</span>
                {n.label}
              </a>
            ),
          )}
        </nav>
        <div className="sidebar-foot">
          <div className="small">{data.hospital.name}</div>
          <div className="tiny">Frontend-only prototype · data stored in this browser</div>
        </div>
      </aside>
      {open && <div className="scrim mobile-only" onClick={() => setOpen(false)} />}
      <div className="main">
        <header className="topbar no-print">
          <button type="button" className="icon-btn mobile-only" onClick={() => setOpen(true)} aria-label="Open menu">
            ☰
          </button>
          <div className="topbar-left">
            <span className="synthetic-pill" title="All data in this prototype is synthetic">
              ● SYNTHETIC DATA
            </span>
            <span className="muted small hide-sm">Demo date: {fmtDate(data.meta.anchorDate)}</span>
          </div>
          <div className="topbar-right">
            <div className="who">
              <b>{session.name}</b>
              <span className="muted tiny">{role.label}</span>
            </div>
            {!demo.active && <StartDemoButton className="btn gold sm">▶ Guided demo</StartDemoButton>}
            <button type="button" className="btn ghost sm" onClick={() => { demo.stop(); logout(); }}>
              Sign out
            </button>
          </div>
        </header>
        <main className="content">{children}</main>
        <footer className="foot muted tiny">
          BTKV-FinAI 360 · Interactive prototype for AFTECH Innovator Competition 2027 (MedTech). Synthetic data only. Not a medical device, not a lender,
          insurer or payment provider. Financing decisions remain with licensed partners. Clinical decisions remain with physicians.
        </footer>
      </div>
    </div>
  );
}
