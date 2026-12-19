import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { MemoryEmailRepository } from '../src/repositories/memoryEmailRepository.js';
import { DatasetService } from '../src/services/datasetService.js';

async function start(t, repository = new MemoryEmailRepository()) {
  const service = new DatasetService(repository, { capacity: 1000 });
  await service.init();
  const server = createApp(service).listen(0);
  t.after(() => server.close());
  const base = `http://localhost:${server.address().port}/api`;

  const send = async (path, options) => {
    const response = await fetch(base + path, options);
    return { status: response.status, body: await response.json() };
  };
  return {
    service,
    get: (path) => send(path),
    post: (path, body) =>
      send(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
    csv: (text) => {
      const form = new FormData();
      form.append('file', new Blob([text], { type: 'text/csv' }), 'emails.csv');
      return send('/entries/bulk', { method: 'POST', body: form });
    },
    send,
  };
}

test('health check', async (t) => {
  const api = await start(t);
  assert.equal((await api.get('/health')).status, 200);
});

test('add, then add the same email again', async (t) => {
  const api = await start(t);
  const first = await api.post('/entries/add', { email: 'Student@Example.com ' });
  assert.equal(first.status, 201);
  assert.equal(first.body.status, 'added');
  const second = await api.post('/entries/add', { email: 'student@example.com' });
  assert.equal(second.status, 200);
  assert.equal(second.body.status, 'duplicate');
});

test('check absent and existing entries', async (t) => {
  const api = await start(t);
  assert.equal((await api.post('/entries/check', { email: 'a@b.com' })).body.bloomResult, 'definitely_not_present');
  await api.post('/entries/add', { email: 'a@b.com' });
  assert.deepEqual((await api.post('/entries/check', { email: 'a@b.com' })).body, {
    bloomResult: 'possibly_present',
    exactResult: 'duplicate',
    isDuplicate: true,
    wasFalsePositive: false,
  });
});

test('a Bloom false positive is caught by the exact lookup', async (t) => {
  const api = await start(t);
  api.service.filter.mightContain = () => true; // force the filter to say "possibly"
  const check = await api.post('/entries/check', { email: 'new@b.com' });
  assert.equal(check.body.exactResult, 'not_found');
  assert.equal(check.body.isDuplicate, false);
  assert.equal(check.body.wasFalsePositive, true);
  const add = await api.post('/entries/add', { email: 'new@b.com' });
  assert.equal(add.body.status, 'added');
  assert.equal(add.body.wasFalsePositive, true);
});

test('simultaneous adds store the email once', async (t) => {
  const api = await start(t);
  const results = await Promise.all(Array.from({ length: 10 }, () => api.post('/entries/add', { email: 'a@b.com' })));
  assert.equal(results.filter((r) => r.body.status === 'added').length, 1);
  assert.equal((await api.get('/stats')).body.recordCount, 1);
});

test('rejects empty, missing and invalid emails', async (t) => {
  const api = await start(t);
  for (const body of [{}, { email: '' }, { email: '   ' }, { email: 'abc' }, { email: 42 }]) {
    assert.equal((await api.post('/entries/add', body)).status, 400);
    assert.equal((await api.post('/entries/check', body)).status, 400);
  }
});

test('rejects broken JSON', async (t) => {
  const api = await start(t);
  const result = await api.send('/entries/add', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{' });
  assert.equal(result.status, 400);
});

test('bulk CSV counts added, duplicate and invalid rows', async (t) => {
  const api = await start(t);
  await api.post('/entries/add', { email: 'old@b.com' });
  const result = await api.csv('name,email\n"Rao, A",a@b.com\nB,A@B.COM\nC,old@b.com\nD,not-an-email\nE,c@b.com\n');
  assert.equal(result.status, 200);
  const { rowsProcessed, added, duplicates, invalid } = result.body;
  assert.deepEqual({ rowsProcessed, added, duplicates, invalid }, { rowsProcessed: 5, added: 2, duplicates: 2, invalid: 1 });
});

test('bulk import works across several chunks', async (t) => {
  const api = await start(t);
  const text = 'email\n' + Array.from({ length: 2500 }, (_, i) => `user${i}@example.test`).join('\n');
  assert.equal((await api.csv(text)).body.added, 2500);
  const again = (await api.csv(text)).body;
  assert.equal(again.added, 0);
  assert.equal(again.duplicates, 2500);
});

test('rejects empty, malformed and wrong-header CSV files', async (t) => {
  const api = await start(t);
  for (const text of ['', 'email\n', 'value\na@b.com\n', 'email\n"a@b.com\n']) {
    assert.equal((await api.csv(text)).status, 400, JSON.stringify(text));
  }
  assert.equal((await api.send('/entries/bulk', { method: 'POST' })).status, 400);
});

test('reset needs confirmation', async (t) => {
  const api = await start(t);
  await api.post('/entries/add', { email: 'a@b.com' });
  assert.equal((await api.post('/reset', {})).status, 400);
  assert.equal((await api.get('/stats')).body.recordCount, 1);
  assert.equal((await api.post('/reset', { confirm: true })).status, 200);
  const stats = (await api.get('/stats')).body;
  assert.equal(stats.recordCount, 0);
  assert.equal(stats.bloom.insertedCount, 0);
});

test('the filter is rebuilt from stored emails after a restart', async (t) => {
  const repository = new MemoryEmailRepository();
  await repository.insert('saved@b.com');
  const api = await start(t, repository);
  assert.equal((await api.post('/entries/check', { email: 'saved@b.com' })).body.isDuplicate, true);
});

test('benchmark endpoint returns results and rejects large runs', async (t) => {
  const api = await start(t);
  const ok = await api.post('/benchmark/run', { datasetSize: 1000, unseenLookups: 1000 });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.trials, 5);
  assert.equal((await api.post('/benchmark/run', { datasetSize: 5000000 })).status, 400);
});

test('seed endpoint adds demo emails and rejects invalid counts', async (t) => {
  const api = await start(t);
  const bad = await api.post('/entries/seed', { count: 5000 });
  assert.equal(bad.status, 400);
  const seeded = await api.post('/entries/seed', { count: 25 });
  assert.equal(seeded.status, 200);
  assert.equal(seeded.body.added, 25);
  const stats = await api.get('/stats');
  assert.equal(stats.body.recordCount, 25);
});

test('find-false-positive finds an unseen colliding email when filter has bits set', async (t) => {
  const api = await start(t);
  const empty = await api.post('/entries/find-false-positive', {});
  assert.equal(empty.status, 200);
  assert.equal(empty.body.found, false);

  await api.post('/entries/seed', { count: 120 });
  const fp = await api.post('/entries/find-false-positive', {});
  assert.equal(fp.status, 200);
  assert.equal(fp.body.found, true);
  assert.ok(fp.body.email);

  const check = await api.post('/entries/check', { email: fp.body.email });
  assert.equal(check.body.wasFalsePositive, true);
  assert.equal(check.body.isDuplicate, false);
});
