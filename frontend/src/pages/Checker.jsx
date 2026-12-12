import { useState } from 'react';
import { api } from '../services/api.js';
import { Facts, Message } from '../components/ui.jsx';

const OUTCOMES = {
  absent: ['success', 'Definitely not present',
    'At least one of this email’s bits is 0, so it was never added. The database was not queried.'],
  duplicate: ['danger', 'Confirmed duplicate',
    'The Bloom Filter said “possibly present” and the database confirmed the email is stored.'],
  falsePositive: ['warning', 'False positive: not stored',
    'All bits were set by other emails, but the exact database lookup did not find this one.'],
};

const outcomeOf = (r) => (r.isDuplicate ? 'duplicate' : r.wasFalsePositive ? 'falsePositive' : 'absent');

export default function Checker() {
  const [email, setEmail] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [added, setAdded] = useState('');
  const [busy, setBusy] = useState(false);

  async function run(action) {
    setBusy(true);
    setError('');
    setAdded('');
    try {
      await action();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  const check = (event) => {
    event.preventDefault();
    setResult(null);
    run(async () => setResult(await api.check(email)));
  };

  const add = () => run(async () => {
    const response = await api.add(email);
    setResult(null);
    setAdded(response.status === 'added' ? 'Email added.' : 'This email is already stored.');
  });

  const outcome = result && OUTCOMES[outcomeOf(result)];
  return (
    <>
      <form className="panel" onSubmit={check} noValidate>
        <label htmlFor="email">Email address</label>
        <div className="row">
          <input
            id="email" className="big" type="email" autoComplete="off" value={email} placeholder="student@example.com"
            onChange={(e) => { setEmail(e.target.value); setResult(null); setError(''); setAdded(''); }}
          />
          <button disabled={busy || !email.trim()}>{busy ? 'Working…' : 'Check'}</button>
        </div>
      </form>

      {error && <Message kind="error">{error}</Message>}
      {added && <Message kind="success">{added}</Message>}
      {!result && !added && !error && <p className="muted">Enter an email to check whether it may already exist.</p>}
      {(result || added) && <p><a href="#/about">See how emails map to bits</a></p>}

      {result && (
        <section className={`panel outcome ${outcome[0]}`} aria-live="polite">
          <h2>{outcome[1]}</h2>
          <p>{outcome[2]}</p>
          <Facts items={[
            ['Bloom Filter result', result.bloomResult === 'possibly_present' ? 'Possibly present' : 'Definitely not present'],
            ['Exact verification', { duplicate: 'Found', not_found: 'Not found', not_checked: 'Not needed' }[result.exactResult]],
          ]} />
          {!result.isDuplicate && <button onClick={add} disabled={busy}>Add this email</button>}
        </section>
      )}
    </>
  );
}
