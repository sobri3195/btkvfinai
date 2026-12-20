// Guided demo mode: step-by-step tour with role switching, highlights,
// scripted (audited) actions, ID/EN narration and autoplay for video recording.
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useStore, ROLES } from '../lib/store.jsx';
import { DEMO_STEPS } from '../lib/demo.js';
import { todayISO } from '../lib/util.js';

const KEY = 'btkv-finai-360/demo';
const Ctx = createContext(null);

const load = () => {
  try {
    return JSON.parse(window.localStorage.getItem(KEY) || 'null');
  } catch {
    return null;
  }
};

export function DemoProvider({ children }) {
  const store = useStore();
  const [st, setSt] = useState(() => load() || { active: false, step: 0, lang: 'id', ctx: {}, done: {} });
  const [autoplay, setAutoplay] = useState(false);

  useEffect(() => {
    document.body.classList.toggle('demo-on', !!st.active);
    try {
      window.localStorage.setItem(KEY, JSON.stringify(st));
    } catch {
      /* storage unavailable */
    }
  }, [st]);

  const start = useCallback(
    (fresh = true) => {
      if (fresh) store.reseed(todayISO());
      setAutoplay(false);
      setSt((s) => ({ active: true, step: 0, lang: s.lang || 'id', ctx: {}, done: {}, nonce: Date.now() }));
    },
    [store],
  );
  const stop = useCallback(() => {
    setAutoplay(false);
    setSt((s) => ({ ...s, active: false }));
    document.querySelectorAll('.tour-hl').forEach((el) => el.classList.remove('tour-hl'));
  }, []);

  const value = { ...st, autoplay, setAutoplay, setSt, start, stop };
  return (
    <Ctx.Provider value={value}>
      {children}
      {st.active && <DemoPanel />}
    </Ctx.Provider>
  );
}

export function useDemo() {
  return useContext(Ctx);
}

function DemoPanel() {
  const { data, session, login, act } = useStore();
  const demo = useDemo();
  const { step, lang, ctx, done, autoplay, setAutoplay, setSt, stop, nonce } = demo;
  const [min, setMin] = useState(false);
  const s = DEMO_STEPS[step];
  const total = DEMO_STEPS.length;
  const entered = useRef(null);
  const ctxRef = useRef(ctx);
  ctxRef.current = ctx;

  // enter step: prepare context, switch role, navigate, highlight
  useEffect(() => {
    const key = `${nonce}-${step}`;
    if (entered.current === key) return;
    entered.current = key;
    let c = ctxRef.current;
    if (s.prepare) {
      c = { ...c, ...s.prepare(data, c) };
      setSt((x) => ({ ...x, ctx: c }));
    }
    if (!session || session.role !== s.role) login(s.role);
    const target = `#/app/${s.route(c)}`;
    if (window.location.hash !== target) window.location.hash = target;
    const t = setTimeout(() => highlight(s.target), 450);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, nonce]);

  // keep the highlight after re-renders caused by actions
  useEffect(() => {
    const t = setTimeout(() => highlight(s.target, false), 120);
    return () => clearTimeout(t);
  }, [data, s.target]);

  const go = useCallback((i) => setSt((x) => ({ ...x, step: Math.max(0, Math.min(total - 1, i)) })), [setSt, total]);

  const runAction = useCallback(() => {
    if (!s.action || done[step]) return;
    const c = ctxRef.current;
    act(`demo.${s.id}`, s.action.detail(c), (draft) => s.action.run(draft, c));
    setSt((x) => ({ ...x, done: { ...x.done, [step]: true } }));
    setTimeout(() => highlight(s.target), 300);
  }, [s, step, done, act, setSt]);

  // autoplay: run the step action, then advance
  useEffect(() => {
    if (!autoplay) return undefined;
    const timers = [];
    if (s.action && !done[step]) timers.push(setTimeout(runAction, 4500));
    if (step < total - 1) timers.push(setTimeout(() => go(step + 1), s.action && !done[step] ? 12000 : 10000));
    else timers.push(setTimeout(() => setAutoplay(false), 10000));
    return () => timers.forEach(clearTimeout);
  }, [autoplay, step, s, done, runAction, go, total, setAutoplay]);

  // keyboard: ← → navigate, Esc exits (ignored while typing)
  useEffect(() => {
    const on = (e) => {
      if (/input|select|textarea/i.test(e.target.tagName)) return;
      if (e.key === 'ArrowRight') go(step + 1);
      else if (e.key === 'ArrowLeft') go(step - 1);
      else if (e.key === 'Escape') stop();
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [go, step, stop]);

  const t = (o) => o[lang] || o.en;
  const missing = (s.id === 'supplier' && !ctx.invoiceId) || (s.id === 'claimfix' && !ctx.codingClaim);

  if (min) {
    return (
      <button type="button" className="demo-pill" onClick={() => setMin(false)}>
        ▶ Demo {step + 1}/{total} · {t(s.title)}
      </button>
    );
  }

  return (
    <aside className="demo-panel" role="dialog" aria-label="Guided demo">
      <div className="demo-top">
        <span className="demo-tag">{lang === 'id' ? 'DEMO TERPANDU' : 'GUIDED DEMO'}</span>
        <span className="demo-count">
          {step + 1} / {total}
        </span>
        <div className="demo-lang">
          {['id', 'en'].map((l) => (
            <button key={l} type="button" className={lang === l ? 'on' : ''} onClick={() => setSt((x) => ({ ...x, lang: l }))}>
              {l.toUpperCase()}
            </button>
          ))}
        </div>
        <button type="button" className="demo-x" onClick={() => setMin(true)} aria-label="Minimise" title="Minimise">
          –
        </button>
        <button type="button" className="demo-x" onClick={stop} aria-label="Exit demo" title="Exit (Esc)">
          ×
        </button>
      </div>
      <div className="demo-progress">
        <div style={{ width: `${((step + 1) / total) * 100}%` }} />
      </div>
      <div className="demo-role">
        {lang === 'id' ? 'Peran' : 'Role'}: <b>{ROLES[s.role].label}</b>
      </div>
      <h3>{t(s.title)}</h3>
      <p>{t(s.body)}</p>
      {missing && <p className="demo-warn">{lang === 'id' ? 'Data contoh untuk langkah ini sudah terpakai. Mulai ulang demo untuk data segar.' : 'Sample data for this step was already used. Restart the demo for fresh data.'}</p>}
      {s.action && !missing && (
        <button type="button" className={`btn ${done[step] ? 'ghost' : 'gold'} demo-action`} disabled={!!done[step]} onClick={runAction}>
          {done[step] ? `✓ ${lang === 'id' ? 'Selesai' : 'Done'}` : `⚡ ${t(s.action.label)}`}
        </button>
      )}
      <div className="demo-nav">
        <button type="button" className="btn ghost sm" disabled={step === 0} onClick={() => go(step - 1)}>
          ← {lang === 'id' ? 'Kembali' : 'Back'}
        </button>
        <button type="button" className={`btn sm ${autoplay ? 'gold' : 'ghost'}`} onClick={() => setAutoplay(!autoplay)} title="Autoplay for screen recording">
          {autoplay ? '❚❚ Pause' : '▶ Auto'}
        </button>
        {step < total - 1 ? (
          <button type="button" className="btn primary sm" onClick={() => go(step + 1)}>
            {lang === 'id' ? 'Lanjut' : 'Next'} →
          </button>
        ) : (
          <button type="button" className="btn primary sm" onClick={stop}>
            {lang === 'id' ? 'Selesai' : 'Finish'}
          </button>
        )}
      </div>
      <div className="demo-dots">
        {DEMO_STEPS.map((x, i) => (
          <button key={x.id} type="button" className={i === step ? 'on' : done[i] ? 'done' : ''} onClick={() => go(i)} aria-label={`Step ${i + 1}`} title={t(x.title)} />
        ))}
      </div>
    </aside>
  );
}

function highlight(target, scroll = true) {
  document.querySelectorAll('.tour-hl').forEach((el) => el.classList.remove('tour-hl'));
  if (!target) return;
  const el = document.querySelector(`[data-tour="${target}"]`);
  if (!el) return;
  el.classList.add('tour-hl');
  if (scroll) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/** Button used on the landing page, login page and top bar. */
export function StartDemoButton({ className = 'btn gold', children }) {
  const demo = useDemo();
  return (
    <button type="button" className={className} onClick={() => demo.start(true)} title="Starts a guided tour on fresh synthetic data">
      {children || '▶ Guided demo'}
    </button>
  );
}
