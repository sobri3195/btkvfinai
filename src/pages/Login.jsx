import { Logo } from '../components/Logo.jsx';
import { useStore, ROLES } from '../lib/store.jsx';
import { StartDemoButton } from '../components/DemoTour.jsx';

export default function Login() {
  const { login } = useStore();
  const go = (role) => {
    login(role);
    window.location.hash = role === 'supplier' || role === 'partner' ? '#/app/supply' : '#/app/dashboard';
  };
  return (
    <div className="login">
      <div className="login-card">
        <a href="#/">
          <Logo />
        </a>
        <h1>Sign in to the prototype</h1>
        <p className="muted">
          Choose a demo role. Each role sees different pages (role-based access control).
          <br />
          <span className="mockup-tag">Demo sign-in — no password. Production design: OAuth 2.0 / hospital SSO + MFA.</span>
        </p>
        <StartDemoButton className="btn gold demo-start">▶ Start guided demo — judges’ walkthrough</StartDemoButton>
        <div className="or-line">or choose a role</div>
        <div className="role-list">
          {Object.entries(ROLES).map(([key, r]) => (
            <button type="button" key={key} className="role-btn" onClick={() => go(key)}>
              <span>
                <b>{r.label}</b>
                <span className="muted small">{r.desc}</span>
              </span>
              <span className="role-arrow">→</span>
            </button>
          ))}
        </div>
        <p className="tiny muted">All data is synthetic and stored only in this browser (localStorage). Nothing is sent to a server.</p>
      </div>
    </div>
  );
}
