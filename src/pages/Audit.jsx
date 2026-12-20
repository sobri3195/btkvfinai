import { useMemo, useState } from 'react';
import { useStore } from '../lib/store.jsx';
import { PageHeader, Card, Table, Select, Badge } from '../components/ui.jsx';
import { exportCSV } from '../lib/export.js';

export default function Audit() {
  const { data } = useStore();
  const [area, setArea] = useState('all');
  const [q, setQ] = useState('');
  const areas = useMemo(() => [...new Set(data.audit.map((a) => a.action.split('.')[0]))].sort(), [data]);
  const rows = data.audit
    .map((a, i) => ({ ...a, id: `${a.ts}-${i}` }))
    .filter((a) => area === 'all' || a.action.startsWith(area + '.'))
    .filter((a) => !q || `${a.user} ${a.detail} ${a.action}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <>
      <PageHeader
        tag="Governance"
        title="Audit trail"
        subtitle="Every sign-in, data change, decision and export in this browser is logged (newest first)"
        actions={
          <button
            type="button"
            className="btn ghost"
            onClick={() =>
              exportCSV(
                'audit-trail.csv',
                [
                  { label: 'timestamp', key: 'ts' },
                  { label: 'user', key: 'user' },
                  { label: 'role', key: 'role' },
                  { label: 'action', key: 'action' },
                  { label: 'detail', key: 'detail' },
                ],
                rows,
              )
            }
          >
            Export CSV
          </button>
        }
      />
      <Card tour="audit-table">
        <div className="filters">
          <input className="search" placeholder="Search user, action, detail…" value={q} onChange={(e) => setQ(e.target.value)} />
          <Select value={area} onChange={setArea} options={[['all', 'All areas'], ...areas]} />
          <span className="muted small">{rows.length} entries</span>
        </div>
        <Table
          dense
          rows={rows}
          maxRows={200}
          columns={[
            { key: 'ts', label: 'Time', render: (a) => new Date(a.ts).toLocaleString('en-GB') },
            { key: 'user', label: 'User' },
            { key: 'role', label: 'Role', render: (a) => <Badge tone="muted">{a.role}</Badge> },
            { key: 'action', label: 'Action', render: (a) => <code>{a.action}</code> },
            { key: 'detail', label: 'Detail' },
          ]}
        />
        <p className="tiny muted">Prototype: stored in browser localStorage. Production design: append-only, tamper-evident server-side log with retention policy.</p>
      </Card>
    </>
  );
}
