import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BloomFilter, optimalSize } from '../src/algorithms/BloomFilter.js';
import { HashSetStore } from '../src/algorithms/HashSetStore.js';
import { hashPositions } from '../src/utils/hashing.js';
import { normalizeEmail } from '../src/utils/normalize.js';
import { isValidEmail } from '../src/utils/validation.js';

const email = (prefix, i) => `${prefix}${String(i).padStart(5, '0')}@example.test`;

test('sizing for n=10000, p=0.01', () => {
  assert.deepEqual(optimalSize(10000, 0.01), { bitSize: 95851, hashCount: 7 });
  assert.equal(new BloomFilter(10000, 0.01).bytes.byteLength, 11982);
});

test('rejects invalid expected item count', () => {
  for (const n of [0, -1, 1.5, NaN, '10']) assert.throws(() => new BloomFilter(n, 0.01), RangeError);
});

test('rejects invalid false-positive rate', () => {
  for (const p of [0, 1, -0.1, NaN, '0.1']) assert.throws(() => new BloomFilter(100, p), RangeError);
});

test('empty filter returns false', () => {
  assert.equal(new BloomFilter(100, 0.01).mightContain('a@b.com'), false);
});

test('all 10000 inserted emails are found (no false negatives)', () => {
  const filter = new BloomFilter(10000, 0.01);
  for (let i = 1; i <= 10000; i++) filter.add(email('user', i));
  for (let i = 1; i <= 10000; i++) assert.ok(filter.mightContain(email('user', i)));
});

test('observed false-positive rate on 10000 unseen emails is near target', (t) => {
  const filter = new BloomFilter(10000, 0.01);
  for (let i = 1; i <= 10000; i++) filter.add(email('user', i));
  let positives = 0;
  for (let i = 1; i <= 10000; i++) if (filter.mightContain(email('unseen', i))) positives++;
  t.diagnostic(`false positives: ${positives}/10000`);
  assert.ok(positives / 10000 < 0.02);
});

test('repeated insert does not change bits', () => {
  const filter = new BloomFilter(100, 0.01);
  filter.add('a@b.com');
  const before = Buffer.from(filter.bytes);
  filter.add('a@b.com');
  assert.deepEqual(Buffer.from(filter.bytes), before);
  assert.ok(filter.mightContain('a@b.com'));
});

test('positions are deterministic and in range', () => {
  for (const m of [1, 2, 8, 97, 95851]) {
    for (let i = 0; i < 200; i++) {
      const positions = hashPositions(email('user', i), m, 7);
      assert.equal(positions.length, 7);
      assert.ok(positions.every((p) => Number.isInteger(p) && p >= 0 && p < m));
      assert.deepEqual(positions, hashPositions(email('user', i), m, 7));
    }
  }
});

test('clear() resets the filter', () => {
  const filter = new BloomFilter(100, 0.01);
  filter.add('a@b.com');
  filter.clear();
  assert.equal(filter.mightContain('a@b.com'), false);
  assert.equal(filter.getStats().insertedCount, 0);
  assert.equal(filter.getStats().estimatedFalsePositiveRate, 0);
});

test('Unicode and very long input work', () => {
  const filter = new BloomFilter(100, 0.01);
  for (const value of ['छात्र@उदाहरण.भारत', `${'a'.repeat(100000)}@example.test`]) {
    filter.add(value);
    assert.ok(filter.mightContain(value));
  }
});

test('normalisation is consistent between insert and check', () => {
  const filter = new BloomFilter(100, 0.01);
  filter.add(normalizeEmail('  Student@Example.COM '));
  assert.ok(filter.mightContain(normalizeEmail('student@example.com')));
});

test('email validation', () => {
  assert.ok(isValidEmail('first.last+tag@sub.example.co.in'));
  for (const bad of ['', 'abc', 'a@b', 'a b@c.com', 'a@@c.com', 'a@c..com', `${'a'.repeat(250)}@b.com`]) {
    assert.equal(isValidEmail(bad), false, bad);
  }
});

test('Set baseline is exact', () => {
  const store = new HashSetStore();
  assert.equal(store.add('a@b.com'), true);
  assert.equal(store.add('a@b.com'), false);
  assert.equal(store.has('x@b.com'), false);
  assert.equal(store.size, 1);
  store.clear();
  assert.equal(store.size, 0);
});
