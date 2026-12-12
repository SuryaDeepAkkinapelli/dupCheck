import { useState } from 'react';
import { parse } from 'csv-parse/browser/esm/sync';
import { api } from '../services/api.js';
import { Facts, Message, number } from '../components/ui.jsx';

const MAX_BYTES = 2 * 1024 * 1024;
const MAX_ROWS = 20000;

/** Checks the file in the browser. The server validates it again. */
async function preview(file) {
  if (!file.name.toLowerCase().endsWith('.csv')) throw new Error('Choose a .csv file');
  if (file.size > MAX_BYTES) throw new Error('The file is larger than 2 MB');
  let rows;
  try {
    rows = parse(await file.text(), { bom: true, skip_empty_lines: true });
  } catch {
    throw new Error('The CSV file is malformed');
  }
  if (rows.length === 0) throw new Error('The CSV file is empty');
  const [header, ...data] = rows;
  const column = header.findIndex((name) => name.trim().toLowerCase() === 'email');
  if (column === -1) throw new Error('The CSV needs a header column named "email"');
  if (data.length === 0) throw new Error('The CSV file has no data rows');
  if (data.length > MAX_ROWS) throw new Error(`Upload at most ${number(MAX_ROWS)} rows at a time`);
  return { total: data.length, sample: data.slice(0, 5).map((row) => row[column]) };
}

export default function BulkImport() {
  const [file, setFile] = useState(null);
  const [info, setInfo] = useState(null);
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);

  async function select(chosen) {
    if (!chosen || busy) return;
    setFile(null);
    setInfo(null);
    setSummary(null);
    setError('');
    try {
      setInfo(await preview(chosen));
      setFile(chosen);
    } catch (e) {
      setError(e.message);
    }
  }

  async function upload() {
    setBusy(true);
    setError('');
    try {
      setSummary(await api.bulk(file));
      setFile(null);
      setInfo(null);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <label
        className={`panel dropzone ${dragging ? 'dragging' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); select(e.dataTransfer.files[0]); }}
      >
        <span><strong>Drop a CSV file here or browse</strong></span>
        <span className="muted">Needs a header column named <code>email</code>. Up to 2 MB and 20,000 rows.</span>
        <input type="file" accept=".csv,text/csv" disabled={busy}
          onChange={(e) => { select(e.target.files[0]); e.target.value = ''; }} />
      </label>

      {error && <Message kind="error">{error}</Message>}

      {info && (
        <section className="panel">
          <h2>Preview: {file.name}</h2>
          <p className="muted">First {info.sample.length} of {number(info.total)} rows</p>
          <table>
            <thead><tr><th>Row</th><th>email</th></tr></thead>
            <tbody>{info.sample.map((value, i) => <tr key={i}><td>{i + 1}</td><td>{value}</td></tr>)}</tbody>
          </table>
          <button onClick={upload} disabled={busy}>{busy ? 'Importing…' : `Import ${number(info.total)} rows`}</button>
        </section>
      )}

      {summary && (
        <section className="panel" aria-live="polite">
          <Message kind="success">Import finished in {number(summary.durationMs)} ms.</Message>
          <Facts items={[
            ['Rows processed', number(summary.rowsProcessed)],
            ['Added', number(summary.added)],
            ['Duplicates', number(summary.duplicates)],
            ['Invalid', number(summary.invalid)],
            ['False positives', number(summary.falsePositives)],
          ]} />
        </section>
      )}
    </>
  );
}
