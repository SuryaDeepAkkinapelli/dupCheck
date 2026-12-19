import { useEffect, useState } from 'react';
import { api } from '../services/api.js';
import BitArray from '../components/BitArray.jsx';
import { Message, number } from '../components/ui.jsx';

const TOPICS = [
  ['Why can it be wrong?', 'Other emails can set all the bits a new email needs. That is a false positive, and the database lookup catches it.'],
  ['Why does it never miss a stored email?', 'Adding only turns bits on, so the bits of a stored email stay 1.'],
  ['Why can one email not be deleted?', 'Its bits may be shared with other emails. Only the whole array can be cleared.'],
  ['What happens when it fills up?', 'When the false-positive chance passes 1%, the array doubles and is refilled from the database.'],
];

function initialEmail() {
  const query = window.location.hash.split('?')[1] ?? '';
  return new URLSearchParams(query).get('email') || 'asha@example.com';
}

export default function About() {
  const [email, setEmail] = useState(initialEmail);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const syncFromHash = () => {
      const query = window.location.hash.split('?')[1] ?? '';
      const param = new URLSearchParams(query).get('email');
      if (param) setEmail(param);
    };
    window.addEventListener('hashchange', syncFromHash);
    return () => window.removeEventListener('hashchange', syncFromHash);
  }, []);

  useEffect(() => {
    let current = true;
    setData(null);
    setError('');
    if (!email.trim()) return undefined;
    const timer = setTimeout(async () => {
      try {
        const result = await api.explain(email);
        if (current) setData(result);
      } catch (e) {
        if (current) setError(e.message);
      }
    }, 350);
    return () => { current = false; clearTimeout(timer); };
  }, [email, version]);

  async function add() {
    setBusy(true);
    try {
      await api.add(email);
      setVersion((v) => v + 1);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  const zeros = data ? data.positions.filter((p) => !p.set).length : 0;
  const distinct = data ? new Set(data.positions.map((p) => p.position)).size : 0;

  return (
    <>
      <section className="panel">
        <label htmlFor="demo">Email address</label>
        <input id="demo" className="big" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />
      </section>

      {error && <Message kind="error">{error}</Message>}
      {!data && !error && <p className="muted">{email.trim() ? 'Hashing…' : 'Type an email address to see its bits.'}</p>}

      {data && (
        <>
          <section className="panel">
            <h2>1. Hash the email</h2>
            <p>SHA-256 of <code>{data.email}</code> gives two numbers.</p>
            <p className="formula">
              h1 = {number(data.h1)} &nbsp; h2 = {number(data.h2)}<br />
              position = (h1 + i × h2) mod {number(data.bitSize)}
            </p>

            <h2>2. Get {data.hashCount} positions</h2>
            <ol className="chips">
              {data.positions.map((p, i) => (
                <li key={i} className={p.set ? 'on' : ''}>
                  <span>i = {i}</span>
                  <strong>bit {number(p.position)}</strong>
                  <span>holds {p.set ? 1 : 0}</span>
                </li>
              ))}
            </ol>
            {distinct < data.hashCount && <p className="muted">Some positions repeat, so only {distinct} different bits are used.</p>}
          </section>

          <section className="board">
            <h2>3. Read those bits</h2>
            {data.bits ? (
              <>
                <BitArray bits={data.bits} marked={data.positions.map((p) => p.position)} />
                <p className="legend">
                  <span><i className="key" />0</span>
                  <span><i className="key on" />1, set by a stored email</span>
                  <span><i className="key mine" />used by this email</span>
                </p>
              </>
            ) : (
              <p>The array has {number(data.bitSize)} bits, too many to draw. The values above are read from it.</p>
            )}
          </section>

          <section className={`panel outcome ${!data.possiblyPresent ? 'success' : data.stored ? 'danger' : 'warning'}`} aria-live="polite">
            <h2>
              {!data.possiblyPresent ? 'Definitely not present' : data.stored ? 'Stored: confirmed by the database' : 'False positive'}
            </h2>
            <p>
              {!data.possiblyPresent
                ? `${zeros} of the ${data.hashCount} positions hold 0, so this email was never added.`
                : data.stored
                  ? 'All positions hold 1, and the database has this email.'
                  : 'All positions hold 1, but the database does not have this email.'}
            </p>
            {!data.stored && <button onClick={add} disabled={busy}>{busy ? 'Adding…' : 'Add it and watch the bits change'}</button>}
          </section>
        </>
      )}

      <section className="panel">
        {TOPICS.map(([title, text]) => (
          <details key={title}>
            <summary>{title}</summary>
            <p>{text}</p>
          </details>
        ))}
      </section>
    </>
  );
}
