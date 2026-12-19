import { useCallback, useEffect, useState } from 'react';
import { api } from '../services/api.js';
import { Message, number, percent } from '../components/ui.jsx';

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

function pipelineState(result) {
  if (!result) return { bloom: 'idle', db: 'idle', bloomText: 'Checks k bits in RAM', dbText: 'Only queried on a match' };
  if (result.status === 'duplicate') {
    return {
      bloom: 'warn',
      db: 'warn',
      bloomText: 'Possibly present (all k bits were 1)',
      dbText: 'Checked DB → Duplicate blocked',
    };
  }
  if (result.wasFalsePositive) {
    return {
      bloom: 'warn',
      db: 'ok',
      bloomText: 'Possibly present (false positive)',
      dbText: 'Checked DB → Not found, added!',
    };
  }
  return {
    bloom: 'ok',
    db: 'skip',
    bloomText: 'Definitely new (at least one 0 bit)',
    dbText: 'Skipped duplicate lookup ⚡',
  };
}

export default function Subscribe() {
  const [email, setEmail] = useState('');
  const [lastEmail, setLastEmail] = useState('');
  const [result, setResult] = useState(null);
  const [stats, setStats] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const loadStats = useCallback(async () => {
    try {
      setStats(await api.stats());
    } catch {
      // Telemetry is optional on initial load.
    }
  }, []);

  useEffect(() => { loadStats(); }, [loadStats]);

  async function submitEmail(target) {
    const clean = target.trim().toLowerCase();
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const res = await api.add(clean);
      setResult({ ...res, email: clean });
      setLastEmail(clean);
      setEmail('');
      await loadStats();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  function onSubmit(event) {
    event.preventDefault();
    submitEmail(email);
  }

  function tryNew() {
    const id = Math.random().toString(36).slice(2, 7);
    submitEmail(`reader.${id}@example.test`);
  }

  async function triggerFalsePositive() {
    setBusy(true);
    setError('');
    try {
      const probe = await api.findFalsePositive();
      if (!probe.found) {
        setError('No false positive found right now. Add or seed a few emails on the Dashboard first so more bits are set.');
        setBusy(false);
        return;
      }
      const res = await api.add(probe.email);
      setResult({ ...res, email: probe.email, probeAttempts: probe.attempts });
      setLastEmail(probe.email);
      await loadStats();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  const pipe = pipelineState(result);
  const totalLookups = stats
    ? stats.sinceServerStart.dbLookupsSkipped + stats.sinceServerStart.confirmedDuplicates + stats.sinceServerStart.falsePositives
    : 0;
  const savedPct = totalLookups > 0 ? (stats.sinceServerStart.dbLookupsSkipped / totalLookups) * 100 : 0;

  return (
    <div className="subscribe-page">
      <section className="board">
        <h2>The Bit-Level Gatekeeper</h2>
        <p>One bit check in RAM. Zero wasted database lookups.</p>

        <div className="pipeline" aria-label="Gatekeeper pipeline">
          <div className={`pipeline-step ${pipe.bloom}`}>
            <span className="step-num">Stage 1 · RAM</span>
            <strong>Bloom Filter (O(k))</strong>
            <span>{pipe.bloomText}</span>
          </div>
          <div className="pipeline-arrow" aria-hidden="true">→</div>
          <div className={`pipeline-step ${pipe.db}`}>
            <span className="step-num">Stage 2 · Database</span>
            <strong>Exact Lookup</strong>
            <span>{pipe.dbText}</span>
          </div>
        </div>

        <form onSubmit={onSubmit} noValidate>
          <label htmlFor="subscribe">Try an email address</label>
          <div className="row">
            <input id="subscribe" className="big" type="email" autoComplete="email" placeholder="asha@example.com"
              value={email} onChange={(e) => { setEmail(e.target.value); setError(''); }} />
            <button disabled={busy || !email.trim()}>{busy ? 'Checking…' : 'Subscribe'}</button>
          </div>
        </form>

        <div className="demo-actions">
          <button type="button" className="secondary" disabled={busy} onClick={tryNew}>
            Try new email
          </button>
          <button type="button" className="secondary" disabled={busy || !lastEmail} onClick={() => submitEmail(lastEmail)}>
            Test duplicate
          </button>
          <button type="button" className="secondary" disabled={busy} onClick={triggerFalsePositive}>
            Trigger false positive
          </button>
        </div>
      </section>

      {stats && (
        <dl className="stats telemetry" aria-label="Live gatekeeper telemetry">
          <div><dt>Subscribers</dt><dd>{number(stats.recordCount)}</dd></div>
          <div>
            <dt>DB lookups saved{totalLookups > 0 ? ` (${savedPct.toFixed(0)}%)` : ''}</dt>
            <dd>{number(stats.sinceServerStart.dbLookupsSkipped)}</dd>
          </div>
          <div><dt>Filter memory</dt><dd>{formatBytes(stats.bloom.byteCount)}</dd></div>
          <div><dt>Current FPR</dt><dd>{percent(stats.bloom.currentFalsePositiveRate)}</dd></div>
        </dl>
      )}

      {error && <Message kind="error">{error}</Message>}

      {result && (
        <section className={`panel outcome ${result.status === 'added' ? (result.wasFalsePositive ? 'warning' : 'success') : 'warning'}`} aria-live="polite">
          <h2>
            {result.status === 'added'
              ? (result.wasFalsePositive ? 'False positive caught — email added' : 'New subscriber added (DB lookup skipped)')
              : 'Duplicate blocked'}
          </h2>
          <p>
            <code>{result.email}</code>{' '}
            {result.status === 'added'
              ? (result.wasFalsePositive
                  ? `collided in the Bloom Filter${result.probeAttempts ? ` (found in ${result.probeAttempts} probes)` : ''}, so the database verified it was actually new.`
                  : 'had at least one 0 bit in the Bloom Filter, so the database duplicate check was skipped.')
              : 'was flagged by the Bloom Filter and confirmed in the database.'}
          </p>
          <p><a href={`#/about?email=${encodeURIComponent(result.email)}`}>Inspect its bits in How it works →</a></p>
        </section>
      )}
    </div>
  );
}
