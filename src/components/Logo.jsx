// BTKV-FinAI 360 mark: heart outline + vessel/ECG trace rising like a growth line + AI node.
export function LogoMark({ size = 36 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id="lg-heart" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#0E9AA7" />
          <stop offset="1" stopColor="#10B981" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="15" fill="#0B1F3A" />
      <path d="M32 53 C14 41 8 31 8 22 a12 12 0 0 1 24 -3.5 a12 12 0 0 1 24 3.5 c0 9 -6 19 -24 31z" fill="none" stroke="url(#lg-heart)" strokeWidth="4" strokeLinejoin="round" />
      <path d="M11 34 h9 l3.5 -7 l5.5 14 l4.5 -11 l4 5 l9 -13" fill="none" stroke="#D4A537" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="46.5" cy="22" r="3.6" fill="#D4A537" />
      <circle cx="46.5" cy="22" r="6.5" fill="none" stroke="#D4A537" strokeOpacity="0.45" strokeWidth="1.4" />
    </svg>
  );
}

export function Logo({ light = false, size = 36 }) {
  return (
    <span className={`logo ${light ? 'light' : ''}`}>
      <LogoMark size={size} />
      <span className="logo-text">
        <b>BTKV-FinAI</b>
        <span className="logo-360">360</span>
      </span>
    </span>
  );
}
