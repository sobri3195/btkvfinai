// Dependency-free SVG charts (no chart library needed → smaller bundle).
import { useState } from 'react';

export const PALETTE = {
  navy: '#1E3A6E',
  teal: '#0E9AA7',
  emerald: '#10B981',
  gold: '#D4A537',
  red: '#DC2626',
  slate: '#94A3B8',
  sky: '#38BDF8',
};

function niceStep(raw) {
  if (raw <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(raw));
  const n = raw / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}
/** Nice axis domain [lo, hi] with ~4 evenly spaced round ticks that include 0 when the data spans it. */
function niceDomain(minV, maxV, count = 4) {
  if (minV === maxV) maxV = minV + 1;
  const step = niceStep((maxV - minV) / count);
  const lo = Math.floor(minV / step) * step;
  const hi = Math.ceil(maxV / step) * step;
  const t = [];
  for (let v = lo; v <= hi + step / 2; v += step) t.push(Math.round(v * 1e6) / 1e6);
  return { lo, hi, ticks: t };
}

function Legend({ series }) {
  if (series.length < 2) return null;
  return (
    <div className="legend">
      {series.map((s) => (
        <span key={s.name}>
          <i style={{ background: s.color, borderRadius: s.dashed ? 0 : 3, height: s.dashed ? 2 : 10 }} />
          {s.name}
        </span>
      ))}
    </div>
  );
}

/**
 * Bar chart. series: [{name,color,values[]}], labels: string[]
 * stacked: stack series; refLines: [{value,label,color}]
 */
export function BarChart({ labels, series, stacked = false, height = 240, yFormat = (v) => v, refLines = [], lineSeries = [] }) {
  const [hover, setHover] = useState(null);
  const W = 640;
  const H = height;
  const m = { t: 12, r: 12, b: 28, l: 58 };
  const iw = W - m.l - m.r;
  const ih = H - m.t - m.b;
  const totals = labels.map((_, i) => (stacked ? series.reduce((s, x) => s + Math.max(0, x.values[i] || 0), 0) : Math.max(...series.map((x) => x.values[i] || 0))));
  const negs = labels.map((_, i) => Math.min(0, ...series.map((x) => x.values[i] || 0), ...lineSeries.map((x) => x.values[i] || 0)));
  const lineMax = Math.max(0, ...lineSeries.flatMap((s) => s.values));
  const dom = niceDomain(Math.min(...negs, 0), Math.max(...totals, lineMax, ...refLines.map((r) => r.value), 0) * 1.04);
  const maxV = dom.hi;
  const minV = dom.lo;
  const y = (v) => m.t + ih - ((v - minV) / (maxV - minV)) * ih;
  const band = iw / labels.length;
  const bw = stacked ? band * 0.62 : (band * 0.72) / series.length;
  const showEvery = Math.ceil(labels.length / 12);
  return (
    <div className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" onMouseLeave={() => setHover(null)}>
        {dom.ticks.map((t) => (
          <g key={t}>
            <line x1={m.l} x2={W - m.r} y1={y(t)} y2={y(t)} className="grid" />
            <text x={m.l - 8} y={y(t)} className="axis" textAnchor="end" dominantBaseline="middle">
              {yFormat(t)}
            </text>
          </g>
        ))}
        {labels.map((lab, i) => {
          const x0 = m.l + i * band;
          let acc = 0;
          return (
            <g key={lab + i} onMouseEnter={() => setHover(i)}>
              <rect x={x0} y={m.t} width={band} height={ih} fill={hover === i ? 'rgba(14,154,167,0.06)' : 'transparent'} />
              {series.map((s, k) => {
                const v = s.values[i] || 0;
                let yy;
                let hh;
                let xx;
                if (stacked) {
                  yy = y(acc + Math.max(0, v));
                  hh = y(acc) - yy;
                  acc += Math.max(0, v);
                  xx = x0 + (band - bw) / 2;
                } else {
                  yy = v >= 0 ? y(v) : y(0);
                  hh = Math.abs(y(v) - y(0));
                  xx = x0 + (band - bw * series.length) / 2 + k * bw;
                }
                return <rect key={s.name} x={xx} y={yy} width={Math.max(1, bw - (stacked ? 0 : 2))} height={Math.max(0, hh)} rx={2} fill={(s.colors && s.colors[i]) || s.color} />;
              })}
              {i % showEvery === 0 && (
                <text x={x0 + band / 2} y={H - 8} className="axis" textAnchor="middle">
                  {lab}
                </text>
              )}
            </g>
          );
        })}
        {lineSeries.map((s) => (
          <polyline
            key={s.name}
            fill="none"
            stroke={s.color}
            strokeWidth="2.5"
            strokeDasharray={s.dashed ? '6 4' : undefined}
            points={s.values.map((v, i) => `${m.l + i * band + band / 2},${y(v)}`).join(' ')}
          />
        ))}
        {minV < 0 && <line x1={m.l} x2={W - m.r} y1={y(0)} y2={y(0)} stroke="#475569" strokeWidth="1" />}
        {refLines.map((r) => (
          <g key={r.label}>
            <line x1={m.l} x2={W - m.r} y1={y(r.value)} y2={y(r.value)} stroke={r.color || PALETTE.red} strokeDasharray="5 4" strokeWidth="1.5" />
            <text x={W - m.r} y={y(r.value) - 5} textAnchor="end" className="axis" fill={r.color || PALETTE.red}>
              {r.label}
            </text>
          </g>
        ))}
      </svg>
      <Legend series={[...series, ...lineSeries]} />
      {hover != null && (
        <div className="chart-tip">
          <b>{labels[hover]}</b>
          {[...series, ...lineSeries].map((s) => (
            <span key={s.name}>
              <i style={{ background: s.color }} /> {s.name}: {yFormat(s.values[hover] || 0)}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export function LineChart({ labels, series, height = 240, yFormat = (v) => v, refLines = [], areaFirst = false, yMin }) {
  const [hover, setHover] = useState(null);
  const W = 640;
  const H = height;
  const m = { t: 12, r: 12, b: 28, l: 58 };
  const iw = W - m.l - m.r;
  const ih = H - m.t - m.b;
  const all = series.flatMap((s) => s.values).concat(refLines.map((r) => r.value));
  const dom = niceDomain(yMin != null ? yMin : Math.min(...all, 0), Math.max(...all, 0) * 1.04);
  const maxV = dom.hi;
  const minV = dom.lo;
  const x = (i) => m.l + (labels.length === 1 ? iw / 2 : (i / (labels.length - 1)) * iw);
  const y = (v) => m.t + ih - ((v - minV) / (maxV - minV || 1)) * ih;
  const showEvery = Math.ceil(labels.length / 10);
  return (
    <div className="chart">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const px = ((e.clientX - r.left) / r.width) * W;
          const i = Math.round(((px - m.l) / iw) * (labels.length - 1));
          setHover(Math.max(0, Math.min(labels.length - 1, i)));
        }}
        onMouseLeave={() => setHover(null)}
      >
        {dom.ticks.map((t) => (
          <g key={t}>
            <line x1={m.l} x2={W - m.r} y1={y(t)} y2={y(t)} className="grid" />
            <text x={m.l - 8} y={y(t)} className="axis" textAnchor="end" dominantBaseline="middle">
              {yFormat(t)}
            </text>
          </g>
        ))}
        {minV < 0 && <line x1={m.l} x2={W - m.r} y1={y(0)} y2={y(0)} stroke="#475569" />}
        {labels.map((l, i) =>
          i % showEvery === 0 ? (
            <text key={l + i} x={x(i)} y={H - 8} className="axis" textAnchor="middle">
              {l}
            </text>
          ) : null,
        )}
        {series.map((s, k) => {
          const pts = s.values.map((v, i) => `${x(i)},${y(v)}`).join(' ');
          return (
            <g key={s.name}>
              {areaFirst && k === 0 && <polygon points={`${x(0)},${y(Math.max(minV, 0))} ${pts} ${x(s.values.length - 1)},${y(Math.max(minV, 0))}`} fill={s.color} opacity="0.1" />}
              <polyline points={pts} fill="none" stroke={s.color} strokeWidth="2.5" strokeDasharray={s.dashed ? '6 4' : undefined} strokeLinejoin="round" />
              {s.values.length <= 16 && s.values.map((v, i) => <circle key={i} cx={x(i)} cy={y(v)} r="3" fill={s.color} />)}
            </g>
          );
        })}
        {refLines.map((r) => (
          <g key={r.label}>
            <line x1={m.l} x2={W - m.r} y1={y(r.value)} y2={y(r.value)} stroke={r.color || PALETTE.red} strokeDasharray="5 4" strokeWidth="1.5" />
            <text x={W - m.r} y={y(r.value) - 5} textAnchor="end" className="axis" fill={r.color || PALETTE.red}>
              {r.label}
            </text>
          </g>
        ))}
        {hover != null && <line x1={x(hover)} x2={x(hover)} y1={m.t} y2={m.t + ih} stroke="#94A3B8" strokeDasharray="3 3" />}
      </svg>
      <Legend series={series} />
      {hover != null && (
        <div className="chart-tip">
          <b>{labels[hover]}</b>
          {series.map((s) => (
            <span key={s.name}>
              <i style={{ background: s.color }} /> {s.name}: {yFormat(s.values[hover])}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export function Donut({ data, size = 180, center, format = (v) => v }) {
  const total = data.reduce((s, d) => s + d.value, 0) || 1;
  const r = 70;
  const c = 2 * Math.PI * r;
  let acc = 0;
  return (
    <div className="donut">
      <svg viewBox="0 0 180 180" width={size} height={size} role="img">
        <circle cx="90" cy="90" r={r} fill="none" stroke="#EEF2F7" strokeWidth="22" />
        {data.map((d) => {
          const len = (d.value / total) * c;
          const el = (
            <circle
              key={d.label}
              cx="90"
              cy="90"
              r={r}
              fill="none"
              stroke={d.color}
              strokeWidth="22"
              strokeDasharray={`${Math.max(0, len - 1.5)} ${c}`}
              strokeDashoffset={-acc}
              transform="rotate(-90 90 90)"
            >
              <title>{`${d.label}: ${format(d.value)}`}</title>
            </circle>
          );
          acc += len;
          return el;
        })}
        {center && (
          <>
            <text x="90" y="86" textAnchor="middle" className="donut-big">
              {center[0]}
            </text>
            <text x="90" y="106" textAnchor="middle" className="donut-small">
              {center[1]}
            </text>
          </>
        )}
      </svg>
      <ul className="donut-legend">
        {data.map((d) => (
          <li key={d.label}>
            <i style={{ background: d.color }} />
            <span>{d.label}</span>
            <b>{format(d.value)}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Horizontal contribution bars (explainability). items: [{label, value, sub}] */
export function ContributionBars({ items, format }) {
  const maxAbs = Math.max(...items.map((i) => Math.abs(i.value)), 1);
  return (
    <div className="contrib">
      {items.map((it) => {
        const w = (Math.abs(it.value) / maxAbs) * 50;
        const pos = it.value >= 0;
        return (
          <div className="contrib-row" key={it.label}>
            <div className="contrib-label">
              {it.label}
              {it.sub != null && <span className="muted"> · {it.sub}</span>}
            </div>
            <div className="contrib-track">
              <div className="contrib-mid" />
              <div className={`contrib-bar ${pos ? 'pos' : 'neg'}`} style={pos ? { left: '50%', width: `${w}%` } : { right: '50%', width: `${w}%` }} />
            </div>
            <div className={`contrib-val ${pos ? 'pos' : 'neg'}`}>
              {pos ? '+' : '−'}
              {format(Math.abs(it.value))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function Sparkline({ values, color = PALETTE.teal, width = 120, height = 32 }) {
  if (!values.length) return null;
  const max = Math.max(...values);
  const min = Math.min(...values);
  const pts = values.map((v, i) => `${(i / (values.length - 1 || 1)) * width},${height - ((v - min) / (max - min || 1)) * (height - 4) - 2}`).join(' ');
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      <polyline points={pts} fill="none" stroke={color} strokeWidth="2" />
    </svg>
  );
}
