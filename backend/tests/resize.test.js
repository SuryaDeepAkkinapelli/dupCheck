import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MemoryEmailRepository } from '../src/repositories/memoryEmailRepository.js';
import { DatasetService } from '../src/services/datasetService.js';

const email = (i) => `user${i}@example.test`;
const many = (n) => Array.from({ length: n }, (_, i) => email(i));

async function create(repository = new MemoryEmailRepository()) {
  const service = new DatasetService(repository);
  await service.init();
  return service;
}

test('starts at 100 bits and doubles when the rate passes the target', async () => {
  const service = await create();
  assert.equal(service.filter.bitSize, 100);
  let i = 0;
  while (service.filter.bitSize === 100) await service.add(email(i++));
  assert.equal(service.filter.bitSize, 200);
  assert.ok(i < 20, `grew after ${i} emails`);
  assert.ok(service.filter.currentFalsePositiveRate() <= 0.01);
  for (let j = 0; j < i; j++) assert.ok(service.filter.mightContain(email(j)));
});

test('rate stays at or below the target; restart gives the same bits', async () => {
  const repository = new MemoryEmailRepository();
  const service = await create(repository);
  for (const e of many(300)) {
    await service.add(e);
    assert.ok(service.filter.currentFalsePositiveRate() <= 0.01);
  }
  const restarted = await create(repository);
  assert.equal(restarted.filter.bitSize, service.filter.bitSize);
  assert.deepEqual(restarted.filter.bytes, service.filter.bytes);
});

test('emails added while resizing are not lost', async () => {
  const repository = new MemoryEmailRepository();
  // Snapshot first, then yield slowly, so later inserts are missing from the cursor.
  const all = repository.all.bind(repository);
  repository.all = async function* () {
    const snapshot = [];
    for await (const e of all()) snapshot.push(e);
    for (const e of snapshot) {
      await new Promise(setImmediate);
      yield e;
    }
  };
  const service = await create(repository);
  await Promise.all(many(150).map((e) => service.add(e)));
  for (const e of many(150)) assert.ok(service.filter.mightContain(e), e);
  assert.ok(service.filter.currentFalsePositiveRate() <= 0.01);
});

test('reset returns to 100 bits, all zero', async () => {
  const service = await create();
  await service.addMany(many(500));
  const beforeReset = await service.stats();
  assert.ok(beforeReset.resizeHistory.length > 0);
  assert.equal(beforeReset.resizeHistory[0].fromBits, 100);
  assert.ok(beforeReset.sinceServerStart.dbLookupsSkipped > 0);

  await service.reset();
  const stats = await service.stats();
  assert.equal(stats.bloom.bitSize, 100);
  assert.equal(stats.bits, '0'.repeat(100));
  assert.deepEqual(stats.resizeHistory, []);
  assert.equal(stats.sinceServerStart.dbLookupsSkipped, 0);
});
