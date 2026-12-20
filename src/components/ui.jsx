import { useState } from 'react';

export function PageHeader({ title, subtitle, actions, tag }) {
  return (
    <div className="page-header">
      <div>
        {tag && <div className="eyebrow">{tag}</div>}
        <h1>{title}</h1>
        {subtitle && <p className="muted">{subtitle}</p>}
      </div>
      {actions && <div className="actions no-print">{actions}</div>}
    </div>
  );
}

export function Card({ title, subtitle, right, children, className = '', pad = true, tour }) {
  return (
    <section className={`card ${className}`} data-tour={tour}>
      {(title || right) && (
        <header className="card-head">
          <div>
            {title && <h3>{title}</h3>}
            {subtitle && <p className="muted small">{subtitle}</p>}
          </div>
          {right && <div className="card-right">{right}</div>}
        </header>
      )}
      <div className={pad ? 'card-body' : ''}>{children}</div>
    </section>
  );
}

export function Stat({ label, value, sub, tone = 'default' }) {
  return (
    <div className={`stat tone-${tone}`}>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      {sub && <div className="stat-sub">{sub}</div>}
    </div>
  );
}

export function Badge({ children, tone = 'default', title }) {
  return (
    <span className={`badge badge-${tone}`} title={title}>
      {children}
    </span>
  );
}

const STATUS_TONE = {
  draft: 'muted',
  ready: 'teal',
  submitted: 'blue',
  pending: 'amber',
  paid: 'green',
  rejected: 'red',
  void: 'muted',
  scheduled: 'blue',
  icu: 'red',
  ward: 'amber',
  discharged: 'green',
  requested: 'amber',
  approved: 'teal',
  declined: 'red',
  disbursed: 'blue',
  settled: 'green',
  high: 'red',
  medium: 'amber',
  low: 'muted',
};
export function StatusBadge({ status, label }) {
  return <Badge tone={STATUS_TONE[status] || 'default'}>{label || status}</Badge>;
}

export function SimNote({ children }) {
  return (
    <div className="simnote" role="note">
      <span className="simnote-tag">SIMULATION</span>
      <span>{children}</span>
    </div>
  );
}

export function MockupTag({ children = 'Mockup — not functional in this prototype' }) {
  return <span className="mockup-tag">{children}</span>;
}

export function Field({ label, hint, children }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

export function NumberInput({ value, onChange, step = 1, min, max, suffix, ...rest }) {
  return (
    <div className="input-wrap">
      <input
        type="number"
        value={Number.isFinite(value) ? value : ''}
        step={step}
        min={min}
        max={max}
        onChange={(e) => onChange(e.target.value === '' ? NaN : Number(e.target.value))}
        {...rest}
      />
      {suffix && <span className="input-suffix">{suffix}</span>}
    </div>
  );
}

export function Select({ value, onChange, options }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)}>
      {options.map((o) => {
        const [v, l] = Array.isArray(o) ? o : [o, o];
        return (
          <option key={v} value={v}>
            {l}
          </option>
        );
      })}
    </select>
  );
}

export function Segmented({ value, onChange, options }) {
  return (
    <div className="segmented" role="tablist">
      {options.map(([v, l]) => (
        <button key={v} type="button" role="tab" aria-selected={value === v} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>
          {l}
        </button>
      ))}
    </div>
  );
}

/** Generic sortable table. columns: [{key,label,render?,sort?,align?}] */
export function Table({ columns, rows, onRowClick, empty = 'No records.', maxRows, rowKey = 'id', dense }) {
  const [sort, setSort] = useState(null);
  let data = rows;
  if (sort) {
    const col = columns.find((c) => c.key === sort.key);
    const get = col.sort || ((r) => r[col.key]);
    data = [...rows].sort((a, b) => {
      const x = get(a);
      const y = get(b);
      return (x > y ? 1 : x < y ? -1 : 0) * sort.dir;
    });
  }
  const shown = maxRows ? data.slice(0, maxRows) : data;
  return (
    <div className="table-wrap">
      <table className={`table ${dense ? 'dense' : ''}`}>
        <thead>
          <tr>
            {columns.map((c) => (
              <th
                key={c.key}
                className={`${c.align === 'right' ? 'right' : ''} ${c.nosort ? '' : 'sortable'}`}
                onClick={() => !c.nosort && setSort((s) => ({ key: c.key, dir: s?.key === c.key ? -s.dir : 1 }))}
              >
                {c.label}
                {sort?.key === c.key ? (sort.dir > 0 ? ' ▲' : ' ▼') : ''}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {shown.map((r) => (
            <tr key={r[rowKey]} onClick={onRowClick ? () => onRowClick(r) : undefined} className={onRowClick ? 'clickable' : ''}>
              {columns.map((c) => (
                <td key={c.key} className={c.align === 'right' ? 'right' : ''}>
                  {c.render ? c.render(r) : r[c.key]}
                </td>
              ))}
            </tr>
          ))}
          {!shown.length && (
            <tr>
              <td colSpan={columns.length} className="muted center">
                {empty}
              </td>
            </tr>
          )}
        </tbody>
      </table>
      {maxRows && data.length > maxRows && <div className="muted small table-more">Showing {maxRows} of {data.length}</div>}
    </div>
  );
}

export function Modal({ title, onClose, children, wide }) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className={`modal ${wide ? 'wide' : ''}`} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <header className="modal-head">
          <h3>{title}</h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            ×
          </button>
        </header>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

export function ProgressBar({ value, tone = 'teal' }) {
  return (
    <div className="progress">
      <div className={`progress-fill tone-${tone}`} style={{ width: `${Math.max(0, Math.min(100, value * 100))}%` }} />
    </div>
  );
}
