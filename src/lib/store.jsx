// Frontend-only data store. Everything lives in the browser (localStorage).
// No backend, no network calls: the "database" is a JSON document that the
// user can reset, export and import from the Settings page.

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createSeed, DATA_VERSION } from './seed.js';
import { todayISO } from './util.js';

const DATA_KEY = 'btkv-finai-360/data';
const SESSION_KEY = 'btkv-finai-360/session';

const safe = {
  get(key) {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key, value) {
    try {
      window.localStorage.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  },
  remove(key) {
    try {
      window.localStorage.removeItem(key);
    } catch {
      /* storage unavailable — keep in memory */
    }
  },
};

function loadData() {
  const raw = safe.get(DATA_KEY);
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed?.meta?.version === DATA_VERSION) return parsed;
    } catch {
      /* fall through to reseed */
    }
  }
  return createSeed(todayISO());
}

export const ROLES = {
  executive: { label: 'Hospital executive', name: 'Director (demo)', desc: 'Full view, settings & audit trail' },
  surgeon: { label: 'BTKV surgeon', name: 'Surgeon A (demo)', desc: 'Episodes, SmartCost, ICU planning' },
  finance: { label: 'Claims & finance officer', name: 'Finance officer (demo)', desc: 'Claims, cash flow, invoices' },
  supplier: { label: 'Device supplier', name: 'Demo Supplier Gamma', desc: 'Own invoices & financing requests', supplierId: 'SUP-G' },
  partner: { label: 'Licensed financing partner', name: 'Financing partner [TBC]', desc: 'Reviews & records financing decisions' },
};

/** Route-level role-based access control. */
export const ACCESS = {
  dashboard: ['executive', 'surgeon', 'finance'],
  episodes: ['executive', 'surgeon', 'finance'],
  smartcost: ['executive', 'surgeon', 'finance'],
  claims: ['executive', 'finance'],
  icu: ['executive', 'surgeon', 'finance'],
  supply: ['executive', 'finance', 'supplier', 'partner'],
  cashflow: ['executive', 'finance'],
  projections: ['executive', 'finance'],
  pilot: ['executive', 'surgeon', 'finance', 'supplier', 'partner'],
  modules: ['executive', 'surgeon', 'finance', 'supplier', 'partner'],
  reports: ['executive', 'finance'],
  audit: ['executive'],
  settings: ['executive'],
};
export const can = (role, route) => (ACCESS[route] || []).includes(role);

const Ctx = createContext(null);

export function StoreProvider({ children }) {
  const [data, setData] = useState(loadData);
  const [session, setSession] = useState(() => {
    try {
      return JSON.parse(safe.get(SESSION_KEY) || 'null');
    } catch {
      return null;
    }
  });
  const sessionRef = useRef(session);
  sessionRef.current = session;

  useEffect(() => {
    safe.set(DATA_KEY, JSON.stringify(data));
  }, [data]);

  useEffect(() => {
    if (session) safe.set(SESSION_KEY, JSON.stringify(session));
    else safe.remove(SESSION_KEY);
  }, [session]);

  /** Apply a mutation and append an audit-trail entry in one step. */
  const act = useCallback((action, detail, mutate) => {
    setData((prev) => {
      const next = structuredClone(prev);
      if (mutate) mutate(next);
      const s = sessionRef.current;
      next.audit.unshift({
        ts: new Date().toISOString(),
        user: s?.name || 'anonymous',
        role: s?.role || '—',
        action,
        detail,
      });
      if (next.audit.length > 1000) next.audit.length = 1000;
      return next;
    });
  }, []);

  const login = useCallback(
    (role) => {
      const r = ROLES[role];
      const s = { role, name: r.name, supplierId: r.supplierId || null, at: new Date().toISOString() };
      sessionRef.current = s;
      setSession(s);
      act('auth.login', `Signed in as ${r.label} (demo account)`);
    },
    [act],
  );
  const logout = useCallback(() => {
    act('auth.logout', 'Signed out');
    setSession(null);
  }, [act]);

  const reseed = useCallback((anchor = todayISO()) => {
    const fresh = createSeed(anchor);
    fresh.audit.unshift({ ts: new Date().toISOString(), user: sessionRef.current?.name || 'system', role: sessionRef.current?.role || 'system', action: 'dataset.reset', detail: `Demo data reset (demo date ${anchor}).` });
    setData(fresh);
  }, []);

  const replaceData = useCallback((obj) => {
    if (obj?.meta?.version !== DATA_VERSION) throw new Error(`Unsupported file version (expected ${DATA_VERSION}).`);
    obj.audit = obj.audit || [];
    obj.audit.unshift({ ts: new Date().toISOString(), user: sessionRef.current?.name || 'system', role: sessionRef.current?.role || 'system', action: 'dataset.import', detail: 'Dataset imported from JSON backup.' });
    setData(obj);
  }, []);

  const value = useMemo(() => ({ data, act, session, login, logout, reseed, replaceData }), [data, act, session, login, logout, reseed, replaceData]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useStore outside provider');
  return v;
}
