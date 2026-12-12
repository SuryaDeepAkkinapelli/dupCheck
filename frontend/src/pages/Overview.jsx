import { useCallback, useEffect, useState } from 'react';
import { api } from '../services/api.js';
import BitArray from '../components/BitArray.jsx';
import { Message, number, percent } from '../components/ui.jsx';

export default function Overview() {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError('');
    try {
      setStats(await api.stats());
    } catch (e) {
      setError(e.message);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function reset() {
    setBusy(true);
    setNotice('');
    try {
      await api.reset();
      setConfirming(false);
      setNotice('All emails deleted and the Bloom Filter cleared.');
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  if (error) {
    return (
      <>
        <Message kind="error">{error}</Message>
        <button onClick={load}>Try again</button>
      </>
    );
  }
  if (!stats) return <Message>Loading statistics…</Message>;

  const { recordCount, bloom, bits, sinceServerStart } = stats;
  return (
    <>
      {notice && <Message kind="success">{notice}</Message>}
      {recordCount === 0 && (
        <Message>No emails stored yet. <a href="#/check">Add an email</a> or <a href="#/import">import a CSV file</a>.</Message>
      )}

      <section className="board">
        <div className="board-head">
          <h2>{number(bloom.bitSize)}-bit array</h2>
          <span>{number(bloom.setBits)} bits set, {number(bloom.byteCount)} bytes, {bloom.hashCount} positions per email</span>
        </div>
        {bits ? <BitArray bits={bits} /> : <p>The array is now too large to draw.</p>}
        <label className="meter-label" htmlFor="rate">
          False-positive chance {percent(bloom.currentFalsePositiveRate)}. The array doubles above {percent(bloom.falsePositiveRate)}.
        </label>
        <meter id="rate" min="0" max={bloom.falsePositiveRate}
          value={Math.min(bloom.currentFalsePositiveRate, bloom.falsePositiveRate)} />
      </section>

      <dl className="stats">
        {[
          ['Subscribers', recordCount],
          ['Times resized', stats.resizesSinceServerStart],
          ['Duplicates found', sinceServerStart.confirmedDuplicates],
          ['False positives caught', sinceServerStart.falsePositives],
        ].map(([label, value]) => (
          <div key={label}><dt>{label}</dt><dd>{number(value)}</dd></div>
        ))}
      </dl>
      <p className="muted">Resizes, duplicates and false positives are counted since the server started.</p>

      {recordCount > 0 && (
        <section className="panel">
          <h2>Reset dataset</h2>
          {confirming ? (
            <>
              <p>Delete all {number(recordCount)} emails from the database? This cannot be undone.</p>
              <div className="row">
                <button className="danger" onClick={reset} disabled={busy}>{busy ? 'Deleting…' : 'Delete all emails'}</button>
                <button className="secondary" onClick={() => setConfirming(false)} disabled={busy}>Cancel</button>
              </div>
            </>
          ) : (
            <button className="secondary" onClick={() => setConfirming(true)}>Reset dataset…</button>
          )}
        </section>
      )}
    </>
  );
}
