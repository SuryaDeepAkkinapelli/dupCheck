import { useState } from 'react';
import { api } from '../services/api.js';
import { Message } from '../components/ui.jsx';

/** What the Bloom Filter and database did, worked out from the API response. */
function steps({ status, wasFalsePositive }) {
  if (status === 'duplicate') {
    return ['Bloom Filter: possibly on the list.', 'Database lookup: found, so nothing was added.'];
  }
  if (wasFalsePositive) {
    return ['Bloom Filter: possibly on the list.', 'Database lookup: not found (a false positive), so it was added.'];
  }
  return ['Bloom Filter: definitely new.', 'Duplicate lookup skipped, and the email was saved.'];
}

export default function Subscribe() {
  const [email, setEmail] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function subscribe(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setResult(null);
    try {
      setResult({ ...(await api.add(email)), email: email.trim().toLowerCase() });
      setEmail('');
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="subscribe-page">
      <section className="board">
        <h2>Bit by Bit</h2>
        <p>One data structure explained each week, in five minutes of reading.</p>
        <form onSubmit={subscribe} noValidate>
          <label htmlFor="subscribe">Your email address</label>
          <div className="row">
            <input id="subscribe" className="big" type="email" autoComplete="email" value={email}
              onChange={(e) => { setEmail(e.target.value); setError(''); }} />
            <button disabled={busy || !email.trim()}>{busy ? 'Subscribing…' : 'Subscribe'}</button>
          </div>
        </form>
        <p className="note">This is a demo newsletter. No emails are sent.</p>
      </section>

      {error && <Message kind="error">{error}</Message>}

      {result && (
        <section className={`panel outcome ${result.status === 'added' ? 'success' : 'warning'}`} aria-live="polite">
          <h2>{result.status === 'added' ? 'You’re subscribed' : 'You’re already on the list'}</h2>
          <p>
            <code>{result.email}</code>{' '}
            {result.status === 'added' ? 'was added to the list.' : 'subscribed earlier, so we didn’t add it twice.'}
          </p>
          <details>
            <summary>How was this checked?</summary>
            <ol>{steps(result).map((step) => <li key={step}>{step}</li>)}</ol>
            <a href="#/about">See how emails map to bits</a>
          </details>
        </section>
      )}
    </div>
  );
}
