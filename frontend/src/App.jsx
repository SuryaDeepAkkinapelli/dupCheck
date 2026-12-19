import { lazy, Suspense, useEffect, useState } from 'react';
import Subscribe from './pages/Subscribe.jsx';
import Overview from './pages/Overview.jsx';
import Checker from './pages/Checker.jsx';
import BulkImport from './pages/BulkImport.jsx';
import About from './pages/About.jsx';

// The chart library is large, so load it only when this page is opened.
const Benchmark = lazy(() => import('./pages/Benchmark.jsx'));

const PAGES = {
  subscribe: ['Subscribe', Subscribe, 'Zero-waste signup gatekeeper: screen emails in RAM before touching the database.'],
  overview: ['Dashboard', Overview, 'Your subscribers and the live Bloom Filter that screens new subscriptions.'],
  check: ['Find subscriber', Checker, 'See whether an email is already on the list.'],
  import: ['Import list', BulkImport, 'Move an existing mailing list in from a CSV file, without duplicates.'],
  benchmark: ['Benchmark', Benchmark, 'Compare a Bloom Filter with a JavaScript Set on the same test emails.'],
  about: ['How it works', About, 'Type an email and follow it into the bit array.'],
};

const currentPage = () => {
  const name = window.location.hash.slice(2).split('?')[0];
  return Object.hasOwn(PAGES, name) ? name : 'subscribe';
};

export default function App() {
  const [page, setPage] = useState(currentPage);

  useEffect(() => {
    const update = () => setPage(currentPage());
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);

  const [title, Page, intro] = PAGES[page];
  return (
    <>
      <header className="top">
        <div className="wrap">
          <a className="brand" href="#/subscribe">
            <span className="logo" aria-hidden="true"><i /><i /><i /><i /></span>
            DupCheck
          </a>
          <nav aria-label="Main">
            {Object.entries(PAGES).map(([key, [label]]) => (
              <a key={key} href={`#/${key}`} aria-current={key === page ? 'page' : undefined}>{label}</a>
            ))}
          </nav>
        </div>
      </header>
      <main className="wrap">
        <h1>{title}</h1>
        <p className="intro">{intro}</p>
        <Suspense fallback={<p>Loading…</p>}>
          <Page />
        </Suspense>
      </main>
    </>
  );
}
