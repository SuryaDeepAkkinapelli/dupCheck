import { test } from 'node:test';
import assert from 'node:assert/strict';
import { insertedEmail, median, parseConfig, runBenchmark, runScaleSweep, runSweepBenchmark, unseenEmail } from '../src/services/benchmarkService.js';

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

test('sweep benchmark compares multiple target false-positive rates', () => {
  const sweep = runSweepBenchmark({ datasetSize: 2000, unseenLookups: 2000 });
  assert.equal(sweep.results.length, 4);
  assert.equal(sweep.results[0].trials, 3);
  assert.deepEqual(sweep.config.rates, [0.1, 0.05, 0.01, 0.001]);
  // Lower target FPR requires more bits and bytes.
  assert.ok(sweep.results[0].bloom.bitSize < sweep.results[2].bloom.bitSize);
  assert.ok(sweep.results[2].bloom.bitSize < sweep.results[3].bloom.bitSize);
});

test('scale sweep compares multiple dataset sizes', () => {
  const scale = runScaleSweep({ sizes: [1000, 3000], unseenLookups: 1000, falsePositiveRate: 0.01 });
  assert.equal(scale.results.length, 2);
  assert.ok(scale.results[0].memory.bloomBytes < scale.results[1].memory.bloomBytes);
  assert.ok(scale.results[1].memory.bloomBytes < scale.results[1].memory.exactPayloadBytes);
});
