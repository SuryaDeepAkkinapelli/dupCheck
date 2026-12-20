import { BloomFilter } from '../algorithms/BloomFilter.js';
import { HashSetStore } from '../algorithms/HashSetStore.js';
import { HttpError } from '../errors.js';

const WARMUP_TRIALS = 2;
export const TRIALS = 5;
const SWEEP_WARMUP = 1;
const SWEEP_TRIALS = 3;
const MAX_CACHE = 50;
const cache = new Map();

function cached(key, compute) {
  if (cache.has(key)) return cache.get(key);
  const value = compute();
  if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value);
  cache.set(key, value);
  return value;
}

export const insertedEmail = (i) => `user${String(i).padStart(6, '0')}@example.test`;
export const unseenEmail = (i) => `unseen${String(i).padStart(6, '0')}@other.test`;

const LIMITS = {
  datasetSize: { min: 1000, max: 100000, integer: true, fallback: 10000 },
  unseenLookups: { min: 1000, max: 100000, integer: true, fallback: 10000 },
  falsePositiveRate: { min: 0.001, max: 0.1, integer: false, fallback: 0.01 },
};

export function parseConfig(input = {}) {
  const config = {};
  for (const [name, { min, max, integer, fallback }] of Object.entries(LIMITS)) {
    const value = input[name] ?? fallback;
    const valid = typeof value === 'number' && value >= min && value <= max && (!integer || Number.isInteger(value));
    if (!valid) {
      throw new HttpError(400, `${name} must be ${integer ? 'a whole number' : 'a number'} from ${min} to ${max}`);
    }
    config[name] = value;
  }
  return config;
}

// V8 caches a string's hash after first use. New copies for every timed step
// stop the Set from benefiting from hashes computed in an earlier step.
const freshCopies = (values) => values.map((v) => Buffer.from(v, 'utf8').toString('utf8'));

function time(values, operation) {
  const input = freshCopies(values);
  let hits = 0; // using the results stops the work being optimised away
  const started = performance.now();
  for (const value of input) if (operation(value)) hits += 1;
  return { ms: performance.now() - started, hits };
}

function runTrial(inserted, unseen, falsePositiveRate) {
  const set = new HashSetStore();
  const bloom = new BloomFilter(inserted.length, falsePositiveRate);
  const result = {
    setInsert: time(inserted, (v) => set.add(v)),
    bloomInsert: time(inserted, (v) => bloom.add(v)),
    setLookupPresent: time(inserted, (v) => set.has(v)),
    bloomLookupPresent: time(inserted, (v) => bloom.mightContain(v)),
    setLookupUnseen: time(unseen, (v) => set.has(v)),
    bloomLookupUnseen: time(unseen, (v) => bloom.mightContain(v)),
  };

  if (result.setLookupPresent.hits !== inserted.length) throw new Error('Set missed an inserted value');
  if (result.bloomLookupPresent.hits !== inserted.length) throw new Error('Bloom Filter false negative');
  if (result.setLookupUnseen.hits !== 0) throw new Error('Set matched an unseen value');
  return { result, stats: bloom.getStats() };
}

export const median = (numbers) => {
  const sorted = [...numbers].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};

export function runBenchmark(input, { warmup = WARMUP_TRIALS, trials: trialCount = TRIALS } = {}) {
  const config = parseConfig(input);
  const key = JSON.stringify({ mode: 'run', ...config, warmup, trialCount });
  return cached(key, () => {
    const inserted = Array.from({ length: config.datasetSize }, (_, i) => insertedEmail(i + 1));
    const unseen = Array.from({ length: config.unseenLookups }, (_, i) => unseenEmail(i + 1));

    for (let i = 0; i < warmup; i++) runTrial(inserted, unseen, config.falsePositiveRate);
    const trials = Array.from({ length: trialCount }, () => runTrial(inserted, unseen, config.falsePositiveRate));

    const timingsMs = Object.fromEntries(
      Object.keys(trials[0].result).map((name) => [name, median(trials.map((t) => t.result[name].ms))]),
    );
    // Same data and same hashes in every trial, so this count never varies.
    const falsePositives = trials[0].result.bloomLookupUnseen.hits;
    const { bitSize, hashCount, byteCount, setBits } = trials[0].stats;
    const payloadBytes = inserted.reduce((sum, v) => sum + Buffer.byteLength(v, 'utf8'), 0);

    return {
      config,
      trials: trialCount,
      warmupTrials: warmup,
      summaryStatistic: 'median',
      bloom: { bitSize, hashCount, byteCount, setBits },
      timingsMs,
      falsePositives,
      observedFalsePositiveRate: falsePositives / config.unseenLookups,
      memory: {
        bloomBytes: byteCount,
        exactPayloadBytes: payloadBytes,
        bloomSmallerThanPayloadByPercent: (1 - byteCount / payloadBytes) * 100,
        note: 'Payload is the UTF-8 bytes of the strings only. A real Set uses more, and a Bloom Filter cannot return the values.',
      },
    };
  });
}

const DEFAULT_SWEEP_RATES = [0.1, 0.05, 0.01, 0.001];
const DEFAULT_SCALE_SIZES = [1000, 5000, 10000, 25000];

export function runSweepBenchmark(input = {}) {
  const { datasetSize, unseenLookups } = parseConfig({ ...input, falsePositiveRate: 0.01 });
  const rates = input.rates ?? DEFAULT_SWEEP_RATES;
  if (!Array.isArray(rates) || rates.length === 0 || rates.length > 5) {
    throw new HttpError(400, 'rates must be an array of 1 to 5 false-positive rates');
  }
  const key = JSON.stringify({ mode: 'sweep', datasetSize, unseenLookups, rates });
  return cached(key, () => ({
    config: { datasetSize, unseenLookups, rates },
    results: rates.map((falsePositiveRate) =>
      runBenchmark({ datasetSize, unseenLookups, falsePositiveRate }, { warmup: SWEEP_WARMUP, trials: SWEEP_TRIALS }),
    ),
  }));
}

export function runScaleSweep(input = {}) {
  const { unseenLookups, falsePositiveRate } = parseConfig({ ...input, datasetSize: 1000 });
  const sizes = input.sizes ?? DEFAULT_SCALE_SIZES;
  if (!Array.isArray(sizes) || sizes.length === 0 || sizes.length > 5) {
    throw new HttpError(400, 'sizes must be an array of 1 to 5 dataset sizes');
  }
  const key = JSON.stringify({ mode: 'scale', sizes, unseenLookups, falsePositiveRate });
  return cached(key, () => ({
    config: { sizes, unseenLookups, falsePositiveRate },
    results: sizes.map((datasetSize) =>
      runBenchmark({ datasetSize, unseenLookups, falsePositiveRate }, { warmup: SWEEP_WARMUP, trials: SWEEP_TRIALS }),
    ),
  }));
}
