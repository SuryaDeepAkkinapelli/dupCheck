import { useEffect, useState } from 'react';
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart,
  Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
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
  const [sweep, setSweep] = useState(null);
  const [scale, setScale] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    api.benchmarkDefault().then((data) => { if (active) setReport(data); }).catch(() => {});
    return () => { active = false; };
  }, []);

  const clearResults = () => { setReport(null); setSweep(null); setScale(null); setError(''); };

  async function run(event) {
    event.preventDefault();
    setBusy(true);
    clearResults();
    try {
      setReport(await api.benchmark(Object.fromEntries(Object.entries(form).map(([k, v]) => [k, Number(v)]))));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function runSweep() {
    setBusy(true);
    clearResults();
    try {
      setSweep(await api.benchmarkSweep({
        datasetSize: Number(form.datasetSize),
        unseenLookups: Number(form.unseenLookups),
      }));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function runScale() {
    setBusy(true);
    clearResults();
    try {
      setScale(await api.benchmarkScale({
        unseenLookups: Number(form.unseenLookups),
        falsePositiveRate: Number(form.falsePositiveRate),
      }));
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
        <div className="row">
          <button disabled={busy}>{busy ? 'Running…' : 'Run benchmark'}</button>
          <button type="button" className="secondary" disabled={busy} onClick={runSweep}>
            FPR sweep (10% → 0.1%)
          </button>
          <button type="button" className="secondary" disabled={busy} onClick={runScale}>
            Scale sweep (1k → 25k)
          </button>
        </div>
      </form>

      {busy && <Message>Running 5 trials per configuration. Large datasets take longer.</Message>}
      {error && <Message kind="error">{error}</Message>}
      {!report && !sweep && !scale && !busy && !error && (
        <p className="muted">Choose a single run, FPR trade-off sweep, or dataset scale sweep to compare both structures.</p>
      )}

      {report && (
        <>
          <section className="board verdict">
            <p>
              The Bloom Filter is <strong>{Math.round(report.memory.exactPayloadBytes / report.memory.bloomBytes)}× smaller</strong> than
              the email text alone ({report.memory.bloomSmallerThanPayloadByPercent.toFixed(1)}% memory saved).
            </p>
            <p>
              The Set answered unseen lookups{' '}
              <strong>{Math.max(1, Math.round(report.timingsMs.bloomLookupUnseen / Math.max(report.timingsMs.setLookupUnseen, 0.01)))}× faster</strong>.
            </p>
          </section>

          <dl className="stats" aria-label="Single benchmark summary">
            <div><dt>Memory saved</dt><dd>{report.memory.bloomSmallerThanPayloadByPercent.toFixed(1)}%</dd></div>
            <div><dt>Bits per email</dt><dd>{(report.bloom.bitSize / report.config.datasetSize).toFixed(1)}</dd></div>
            <div><dt>Hash functions (k)</dt><dd>{report.bloom.hashCount}</dd></div>
            <div><dt>Observed FPR</dt><dd>{percent(report.observedFalsePositiveRate)}</dd></div>
          </dl>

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
          </section>

          <section className="panel">
            <h2>Accuracy &amp; Bit Saturation</h2>
            <p className="muted">
              Target FPR: {percent(report.config.falsePositiveRate)} · Observed FPR: {percent(report.observedFalsePositiveRate)}
              {' '}({number(report.falsePositives)} of {number(report.config.unseenLookups)} unseen)
            </p>
            <div className="donut-grid">
              <div className="donut-card">
                <h3>Unseen Lookups</h3>
                <ResponsiveContainer width="100%" height={210}>
                  <PieChart>
                    <Pie
                      data={[
                        { name: 'True Negatives (DB skipped)', value: report.config.unseenLookups - report.falsePositives },
                        { name: 'False Positives (DB checked)', value: report.falsePositives },
                      ]}
                      dataKey="value"
                      innerRadius={52}
                      outerRadius={78}
                      paddingAngle={2}
                      isAnimationActive={false}
                    >
                      <Cell fill="#117a55" />
                      <Cell fill="#ffb020" />
                    </Pie>
                    <Tooltip formatter={(v) => number(v)} />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="donut-card">
                <h3>Bit Array Fill ({((report.bloom.setBits / report.bloom.bitSize) * 100).toFixed(1)}% set)</h3>
                <ResponsiveContainer width="100%" height={210}>
                  <PieChart>
                    <Pie
                      data={[
                        { name: 'Bits set (1)', value: report.bloom.setBits },
                        { name: 'Free bits (0)', value: report.bloom.bitSize - report.bloom.setBits },
                      ]}
                      dataKey="value"
                      innerRadius={52}
                      outerRadius={78}
                      paddingAngle={2}
                      isAnimationActive={false}
                    >
                      <Cell fill="#3d3bf3" />
                      <Cell fill="#dde1ec" />
                    </Pie>
                    <Tooltip formatter={(v) => number(v)} />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
          </section>
        </>
      )}

      {sweep && (
        <>
          <section className="panel">
            <h2>FPR trade-off: Memory vs. Accuracy ({number(sweep.config.datasetSize)} emails)</h2>
            <p className="muted">Tightening the target false-positive rate from 10% to 0.1% increases bit-array size and hash count (k).</p>
            <div className="chart">
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={sweep.results.map((r) => ({
                  rate: percent(r.config.falsePositiveRate),
                  'Memory (KB)': Number((r.memory.bloomBytes / 1024).toFixed(2)),
                }))}>
                  <CartesianGrid vertical={false} stroke="#e1e5ee" />
                  <XAxis dataKey="rate" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} width={44} />
                  <Tooltip formatter={(v) => `${v} KB`} />
                  <Bar dataKey="Memory (KB)" fill="#3d3bf3" isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="panel">
            <h2>Observed false positives & lookup time</h2>
            <div className="chart">
              <ResponsiveContainer width="100%" height={240}>
                <LineChart data={sweep.results.map((r) => ({
                  rate: percent(r.config.falsePositiveRate),
                  'False positives': r.falsePositives,
                  'Unseen lookup (ms)': Number(r.timingsMs.bloomLookupUnseen.toFixed(2)),
                }))}>
                  <CartesianGrid stroke="#e1e5ee" />
                  <XAxis dataKey="rate" tick={{ fontSize: 12 }} />
                  <YAxis yAxisId="left" tick={{ fontSize: 12 }} width={44} />
                  <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 12 }} width={44} />
                  <Tooltip />
                  <Legend />
                  <Line yAxisId="left" type="monotone" dataKey="False positives" stroke="#ffb020" strokeWidth={3} isAnimationActive={false} />
                  <Line yAxisId="right" type="monotone" dataKey="Unseen lookup (ms)" stroke="#3d3bf3" strokeWidth={3} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <table>
              <thead>
                <tr><th>Target FPR</th><th>Bits (m)</th><th>Hashes (k)</th><th>Memory</th><th>Memory saved</th><th>Observed FP</th><th>Unseen lookup</th></tr>
              </thead>
              <tbody>
                {sweep.results.map((r) => (
                  <tr key={r.config.falsePositiveRate}>
                    <td>{percent(r.config.falsePositiveRate)}</td>
                    <td>{number(r.bloom.bitSize)}</td>
                    <td>{r.bloom.hashCount}</td>
                    <td>{(r.memory.bloomBytes / 1024).toFixed(2)} KB</td>
                    <td>{r.memory.bloomSmallerThanPayloadByPercent.toFixed(1)}%</td>
                    <td>{number(r.falsePositives)} ({percent(r.observedFalsePositiveRate)})</td>
                    <td>{r.timingsMs.bloomLookupUnseen.toFixed(2)} ms</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}

      {scale && (
        <>
          <section className="panel">
            <h2>Memory scaling: Set strings vs. Bloom Filter (1k → 25k emails, {percent(scale.config.falsePositiveRate)} FPR)</h2>
            <p className="muted">Both structures grow linearly, but the Bloom Filter stays ~{Math.round(scale.results.at(-1).memory.exactPayloadBytes / scale.results.at(-1).memory.bloomBytes)}× smaller at 25,000 emails.</p>
            <div className="chart">
              <ResponsiveContainer width="100%" height={260}>
                <AreaChart data={scale.results.map((r) => ({
                  size: `${r.config.datasetSize / 1000}k`,
                  'Set (strings KB)': Number((r.memory.exactPayloadBytes / 1024).toFixed(1)),
                  'Bloom Filter (KB)': Number((r.memory.bloomBytes / 1024).toFixed(1)),
                }))}>
                  <CartesianGrid stroke="#e1e5ee" />
                  <XAxis dataKey="size" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} width={48} />
                  <Tooltip formatter={(v) => `${v} KB`} />
                  <Legend />
                  <Area type="monotone" dataKey="Set (strings KB)" stroke="#8b93ad" fill="#dde1ec" isAnimationActive={false} />
                  <Area type="monotone" dataKey="Bloom Filter (KB)" stroke="#3d3bf3" fill="#3d3bf3" fillOpacity={0.25} isAnimationActive={false} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="panel">
            <h2>Insert & lookup time scaling (ms)</h2>
            <div className="chart">
              <ResponsiveContainer width="100%" height={240}>
                <LineChart data={scale.results.map((r) => ({
                  size: `${r.config.datasetSize / 1000}k`,
                  'Set Insert (ms)': Number(r.timingsMs.setInsert.toFixed(2)),
                  'Bloom Insert (ms)': Number(r.timingsMs.bloomInsert.toFixed(2)),
                  'Bloom Unseen (ms)': Number(r.timingsMs.bloomLookupUnseen.toFixed(2)),
                }))}>
                  <CartesianGrid stroke="#e1e5ee" />
                  <XAxis dataKey="size" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} width={44} />
                  <Tooltip formatter={(v) => `${v} ms`} />
                  <Legend />
                  <Line type="monotone" dataKey="Set Insert (ms)" stroke="#8b93ad" strokeWidth={2} isAnimationActive={false} />
                  <Line type="monotone" dataKey="Bloom Insert (ms)" stroke="#3d3bf3" strokeWidth={3} isAnimationActive={false} />
                  <Line type="monotone" dataKey="Bloom Unseen (ms)" stroke="#ffb020" strokeWidth={3} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <table>
              <thead>
                <tr><th>Emails</th><th>Set (KB)</th><th>Bloom (KB)</th><th>Saved</th><th>Set Insert</th><th>Bloom Insert</th><th>Bloom Unseen</th></tr>
              </thead>
              <tbody>
                {scale.results.map((r) => (
                  <tr key={r.config.datasetSize}>
                    <td>{number(r.config.datasetSize)}</td>
                    <td>{(r.memory.exactPayloadBytes / 1024).toFixed(1)} KB</td>
                    <td>{(r.memory.bloomBytes / 1024).toFixed(1)} KB</td>
                    <td>{r.memory.bloomSmallerThanPayloadByPercent.toFixed(1)}%</td>
                    <td>{r.timingsMs.setInsert.toFixed(2)} ms</td>
                    <td>{r.timingsMs.bloomInsert.toFixed(2)} ms</td>
                    <td>{r.timingsMs.bloomLookupUnseen.toFixed(2)} ms</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}
    </>
  );
}
