import { useEffect, useState } from 'react';
import { useStore, can } from './lib/store.jsx';
import { Layout } from './components/Layout.jsx';
import Landing from './pages/Landing.jsx';
import Login from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Episodes from './pages/Episodes.jsx';
import SmartCost from './pages/SmartCost.jsx';
import Claims from './pages/Claims.jsx';
import IcuFinance from './pages/IcuFinance.jsx';
import Supply from './pages/Supply.jsx';
import CashFlow from './pages/CashFlow.jsx';
import Projections from './pages/Projections.jsx';
import Pilot from './pages/Pilot.jsx';
import Modules from './pages/Modules.jsx';
import Reports from './pages/Reports.jsx';
import Audit from './pages/Audit.jsx';
import Settings from './pages/Settings.jsx';

const PAGES = {
  dashboard: Dashboard,
  episodes: Episodes,
  smartcost: SmartCost,
  claims: Claims,
  icu: IcuFinance,
  supply: Supply,
  cashflow: CashFlow,
  projections: Projections,
  pilot: Pilot,
  modules: Modules,
  reports: Reports,
  audit: Audit,
  settings: Settings,
};
const DEFAULT_ROUTE = { executive: 'dashboard', surgeon: 'dashboard', finance: 'dashboard', supplier: 'supply', partner: 'supply' };

function useHash() {
  const [hash, setHash] = useState(() => window.location.hash || '#/');
  useEffect(() => {
    const on = () => {
      setHash(window.location.hash || '#/');
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return hash;
}

export default function App() {
  const hash = useHash();
  const { session } = useStore();
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean);

  if (parts[0] !== 'app') {
    if (parts[0] === 'login') return session ? <Redirect to={`#/app/${DEFAULT_ROUTE[session.role]}`} /> : <Login />;
    return <Landing />;
  }
  if (!session) return <Redirect to="#/login" />;
  const route = parts[1] || DEFAULT_ROUTE[session.role];
  const Page = PAGES[route];
  if (!Page) return <Redirect to={`#/app/${DEFAULT_ROUTE[session.role]}`} />;
  return (
    <Layout route={route}>
      {can(session.role, route) ? (
        <Page key={`${session.role}/${route}/${parts[2] || ''}`} param={parts[2]} />
      ) : (
        <div className="card card-body">
          <h2>Access restricted</h2>
          <p className="muted">Role-based access control: your role ({session.role}) cannot open this page.</p>
        </div>
      )}
    </Layout>
  );
}

function Redirect({ to }) {
  useEffect(() => {
    window.location.hash = to;
  }, [to]);
  return null;
}
