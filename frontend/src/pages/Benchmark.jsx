import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../services/api.js';
import { Facts, Message, number, percent } from '../components/ui.jsx';

const FIELDS = [
  ['datasetSize', 'Emails inserted', 1000, 100000, 1000],
  ['unseenLookups', 'Unseen lookups', 1000, 100000, 1000],
  ['falsePositiveRate', 'Target false-positive rate (0.01 = 1%)', 0.001, 0.1, 'any'],
];

const OPERATIONS = [
  ['Insert', 'setInsert', 'bloomInsert'],
  ['Lookup present', 'setLookupPresent', 'bloomLookupPresent'],
  ['Lookup unseen', 'setLookupUnseen', 'bloomLookupUnseen'],
];

export default function Benchmark() {
  const [form, setForm] = useState({ datasetSize: '10000', unseenLookups: '10000', falsePositiveRate: '0.01' });
  const [report, setReport] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function run(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setReport(null);
    try {
      setReport(await api.benchmark(Object.fromEntries(Object.entries(form).map(([k, v]) => [k, Number(v)]))));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  const rows = report && OPERATIONS.map(([name, set, bloom]) => ({
    name,
    Set: Number(report.timingsMs[set].toFixed(2)),
    'Bloom Filter': Number(report.timingsMs[bloom].toFixed(2)),
  }));

  return (
    <>
      <form className="panel" onSubmit={run}>
        <div className="fields">
          {FIELDS.map(([name, label, min, max, step]) => (
            <label key={name}>
              {label}
              <input type="number" required min={min} max={max} step={step} value={form[name]}
                onChange={(e) => setForm({ ...form, [name]: e.target.value })} />
            </label>
          ))}
        </div>
        <button disabled={busy}>{busy ? 'Running…' : 'Run benchmark'}</button>
      </form>

      {busy && <Message>Running 5 trials. Large datasets take longer.</Message>}
      {error && <Message kind="error">{error}</Message>}
      {!report && !busy && !error && <p className="muted">No results yet. Run a benchmark to measure both structures.</p>}

      {report && (
        <>
          <section className="board verdict">
            <p>
              The Bloom Filter is <strong>{Math.round(report.memory.exactPayloadBytes / report.memory.bloomBytes)}× smaller</strong> than
              the email text alone.
            </p>
            <p>
              The Set answered unseen lookups{' '}
              <strong>{Math.max(1, Math.round(report.timingsMs.bloomLookupUnseen / Math.max(report.timingsMs.setLookupUnseen, 0.01)))}× faster</strong>.
            </p>
          </section>

          <section className="panel">
            <h2>Time (ms, median of {report.trials} trials, lower is faster)</h2>
            <p className="muted">
              {number(report.config.datasetSize)} inserted, {number(report.config.unseenLookups)} unseen,
              {' '}m = {number(report.bloom.bitSize)}, k = {report.bloom.hashCount}
            </p>
            <div className="chart">
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={rows}>
                  <CartesianGrid vertical={false} stroke="#e1e5ee" />
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} width={44} />
                  <Tooltip formatter={(v) => `${v} ms`} />
                  <Legend />
                  <Bar dataKey="Set" fill="#aab2c5" isAnimationActive={false} />
                  <Bar dataKey="Bloom Filter" fill="#3d3bf3" isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <table>
              <thead><tr><th>Operation</th><th>Set (ms)</th><th>Bloom Filter (ms)</th></tr></thead>
              <tbody>{rows.map((r) => <tr key={r.name}><td>{r.name}</td><td>{r.Set}</td><td>{r['Bloom Filter']}</td></tr>)}</tbody>
            </table>
          </section>

          <section className="panel">
            <h2>False positives</h2>
            <Facts items={[
              ['Observed count', number(report.falsePositives)],
              ['Observed false-positive rate', percent(report.observedFalsePositiveRate)],
              ['Target rate', percent(report.config.falsePositiveRate)],
            ]} />
            <p className="muted">One finite run can differ from the theoretical target.</p>
          </section>

          <section className="panel">
            <h2>Storage (KB, lower is smaller)</h2>
            <div className="chart">
              <ResponsiveContainer width="100%" height={140}>
                <BarChart layout="vertical" data={[
                  { name: 'Set (strings only)', kb: Number((report.memory.exactPayloadBytes / 1024).toFixed(1)) },
                  { name: 'Bloom Filter', kb: Number((report.memory.bloomBytes / 1024).toFixed(1)) },
                ]}>
                  <XAxis type="number" tick={{ fontSize: 12 }} />
                  <YAxis type="category" dataKey="name" width={120} tick={{ fontSize: 12 }} />
                  <Tooltip formatter={(v) => [`${v} KB`, 'Size']} />
                  <Bar dataKey="kb" fill="#3d3bf3" isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <Facts items={[
              ['Bloom Filter bit array (bytes)', number(report.memory.bloomBytes)],
              ['Email strings only (bytes)', number(report.memory.exactPayloadBytes)],
            ]} />
            <p className="muted">
              These are not total memory figures: a real Set needs more than the string bytes, and a Bloom Filter cannot
              return the emails. Run <code>npm run bench</code> for an approximate Set heap measurement.
            </p>
          </section>
        </>
      )}
    </>
  );
}
