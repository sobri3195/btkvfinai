// Client-side exports — nothing leaves the browser except the downloaded file.

function download(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const esc = (v) => {
  if (v == null) return '';
  const s = String(v);
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** CSV with UTF-8 BOM so Microsoft Excel opens it with correct encoding. */
export function exportCSV(filename, columns, rows) {
  const header = columns.map((c) => esc(c.label)).join(',');
  const body = rows.map((r) => columns.map((c) => esc(typeof c.value === 'function' ? c.value(r) : r[c.key])).join(',')).join('\n');
  const banner = esc('SYNTHETIC DEMONSTRATION DATA — BTKV-FinAI 360 prototype — not real patients or transactions');
  download(filename, '\uFEFF' + banner + '\n' + header + '\n' + body, 'text/csv;charset=utf-8');
}

export function exportJSON(filename, obj) {
  download(filename, JSON.stringify(obj, null, 2), 'application/json');
}

/** PDF export uses the browser's print dialog ("Save as PDF") with a print stylesheet. */
export function printPage() {
  window.print();
}
