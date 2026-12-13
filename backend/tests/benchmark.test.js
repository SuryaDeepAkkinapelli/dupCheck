import { test } from 'node:test';
import assert from 'node:assert/strict';
import { insertedEmail, median, parseConfig, runBenchmark, unseenEmail } from '../src/services/benchmarkService.js';

test('dataset is deterministic, unique and separate from unseen values', () => {
  const inserted = new Set(Array.from({ length: 10000 }, (_, i) => insertedEmail(i + 1)));
  assert.equal(inserted.size, 10000);
  assert.equal(insertedEmail(1), 'user000001@example.test');
  for (let i = 1; i <= 10000; i++) assert.equal(inserted.has(unseenEmail(i)), false);
});

test('median', () => {
  assert.equal(median([5, 1, 3]), 3);
  assert.equal(median([4, 1, 3, 2]), 2.5);
});

test('rejects values outside the safe limits', () => {
  for (const input of [{ datasetSize: 10 }, { datasetSize: 1e9 }, { unseenLookups: 999 },
    { falsePositiveRate: 0 }, { datasetSize: '10000' }, { datasetSize: 1000.5 }]) {
    assert.throws(() => parseConfig(input), { status: 400 });
  }
});

test('report has consistent results and repeats the same false-positive count', () => {
  const first = runBenchmark({ datasetSize: 2000, unseenLookups: 2000 });
  const second = runBenchmark({ datasetSize: 2000, unseenLookups: 2000 });
  assert.equal(first.falsePositives, second.falsePositives);
  assert.equal(first.observedFalsePositiveRate, first.falsePositives / 2000);
  assert.equal(first.memory.bloomBytes, Math.ceil(first.bloom.bitSize / 8));
  assert.ok(Object.values(first.timingsMs).every((ms) => ms >= 0));
});
