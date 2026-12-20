const BASE = `${import.meta.env.VITE_API_URL ?? ''}/api`;

async function request(path, options) {
  let response;
  let body;
  try {
    response = await fetch(BASE + path, options);
    body = await response.json();
  } catch {
    throw new Error('Cannot reach the server. Check that the backend is running.');
  }
  if (!response.ok) throw new Error(body.error ?? 'The request failed');
  return body;
}

const post = (path, data) =>
  request(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) });

export const api = {
  stats: () => request('/stats'),
  check: (email) => post('/entries/check', { email }),
  explain: (email) => post('/entries/explain', { email }),
  add: (email) => post('/entries/add', { email }),
  bulk: (file) => {
    const form = new FormData();
    form.append('file', file);
    return request('/entries/bulk', { method: 'POST', body: form });
  },
  reset: () => post('/reset', { confirm: true }),
  findFalsePositive: () => post('/entries/find-false-positive', {}),
  seedDemo: (count = 100) => post('/entries/seed', { count }),
  benchmarkDefault: () => request('/benchmark/default'),
  benchmark: (config) => post('/benchmark/run', config),
  benchmarkSweep: (config) => post('/benchmark/sweep', config),
  benchmarkScale: (config) => post('/benchmark/scale', config),
};
