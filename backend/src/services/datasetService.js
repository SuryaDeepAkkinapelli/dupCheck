import { BloomFilter } from '../algorithms/BloomFilter.js';
import { hashPair, hashPositions } from '../utils/hashing.js';
import { HttpError } from '../errors.js';
import { normalizeEmail } from '../utils/normalize.js';
import { isValidEmail } from '../utils/validation.js';

const CHUNK = 1000; // emails per database round trip during bulk import
const MAX_VISIBLE_BITS = 65536; // safety cap for sending full bit strings to the UI

function parseEmail(value) {
  if (typeof value !== 'string') throw new HttpError(400, 'Field "email" is required');
  const email = normalizeEmail(value);
  if (!isValidEmail(email)) throw new HttpError(400, 'Enter a valid email address');
  return email;
}

/**
 * The Bloom Filter lives in this process, so run ONE server instance:
 * a second instance would not see this one's insertions.
 */
export class DatasetService {
  // Counters cover the time since the server started.
  #counters = { checks: 0, added: 0, confirmedDuplicates: 0, falsePositives: 0, dbLookupsSkipped: 0 };

  #size = 0; // emails stored, tracked so we need not count on every add
  #resizes = 0; // since server start
  #resizeHistory = [];
  #generation = 0; // changes on reset
  #next = null; // bigger filter while it is being filled
  #resizing = null;

  constructor(repository, { startBits = 100, falsePositiveRate = 0.01 } = {}) {
    this.repository = repository;
    this.startBits = startBits;
    this.falsePositiveRate = falsePositiveRate;
    this.filter = BloomFilter.withBits(startBits, falsePositiveRate);
  }

  /** Rebuild the filter from the database. Call before serving requests. */
  async init() {
    await this.repository.init();
    this.#size = await this.repository.count();
    let filter = await this.#build(this.#likelyBits(this.startBits));
    while (this.#isFull(filter)) filter = await this.#build(filter.bitSize * 2);
    this.filter = filter;
  }

  #isFull(filter) {
    return filter.currentFalsePositiveRate() > this.falsePositiveRate;
  }

  /** Doubles past sizes that are far too small, to avoid reading the database for each. */
  #likelyBits(bits) {
    const k = Math.max(1, Math.round(-Math.log2(this.falsePositiveRate)));
    const expectedRate = (m) => (1 - Math.exp((-k * this.#size) / m)) ** k;
    while (expectedRate(bits) > 20 * this.falsePositiveRate) bits *= 2;
    return bits;
  }

  async #build(bitSize) {
    const filter = BloomFilter.withBits(bitSize, this.falsePositiveRate);
    this.#next = filter; // emails added during the rebuild go into this one too
    try {
      for await (const email of this.repository.all()) filter.add(email);
    } finally {
      this.#next = null;
    }
    return filter;
  }

  #remember(email) {
    this.filter.add(email);
    this.#next?.add(email);
  }

  /**
   * When too many bits are set, false positives pass the target, so double the
   * array. Positions depend on m, so the new array is filled from the database.
   * The old filter keeps answering until the new one is ready.
   */
  async #growIfFull() {
    while (this.#isFull(this.filter)) {
      this.#resizing ??= this.#resize().finally(() => { this.#resizing = null; });
      try {
        await this.#resizing;
      } catch (error) {
        // The email is already saved and the old filter is still correct.
        console.error('Filter resize failed:', error.name, error.code ?? '');
        return;
      }
    }
  }

  async #resize() {
    const generation = this.#generation;
    const fromBits = this.filter.bitSize;
    const filter = await this.#build(this.#likelyBits(fromBits * 2));
    if (generation !== this.#generation) return; // reset while building
    this.filter = filter;
    this.#resizes += 1;
    this.#resizeHistory.push({
      fromBits,
      toBits: filter.bitSize,
      recordsAtResize: this.#size,
      timestamp: new Date().toISOString(),
    });
  }

  async check(value) {
    const email = parseEmail(value);
    this.#counters.checks += 1;

    if (!this.filter.mightContain(email)) {
      this.#counters.dbLookupsSkipped += 1;
      return {
        bloomResult: 'definitely_not_present',
        exactResult: 'not_checked',
        isDuplicate: false,
        wasFalsePositive: false,
      };
    }
    const exists = await this.repository.has(email);
    this.#counters[exists ? 'confirmedDuplicates' : 'falsePositives'] += 1;
    return {
      bloomResult: 'possibly_present',
      exactResult: exists ? 'duplicate' : 'not_found',
      isDuplicate: exists,
      wasFalsePositive: !exists,
    };
  }

  /** Shows which bits an email uses in the live filter. Changes nothing. */
  async explain(value) {
    const email = parseEmail(value);
    const stored = await this.repository.has(email);
    // Read the filter after the await, so every value below comes from the same one.
    const { filter } = this;
    const { bytes, bitSize, hashCount } = filter;
    const positions = hashPositions(email, bitSize, hashCount).map((position) => ({
      position,
      set: (bytes[position >> 3] & (1 << (position % 8))) !== 0,
    }));
    return {
      email,
      bitSize,
      hashCount,
      ...hashPair(email, bitSize),
      positions,
      possiblyPresent: positions.every((p) => p.set),
      stored,
      bits: bitSize <= MAX_VISIBLE_BITS ? this.#bitString() : null,
    };
  }

  async add(value) {
    const email = parseEmail(value);
    const possible = this.filter.mightContain(email);
    if (!possible) this.#counters.dbLookupsSkipped += 1;
    if (possible && (await this.repository.has(email))) return this.#duplicate();
    // The unique index still catches a simultaneous insert of the same email.
    if (!(await this.repository.insert(email))) return this.#duplicate();

    this.#remember(email);
    this.#size += 1;
    this.#counters.added += 1;
    if (possible) this.#counters.falsePositives += 1;
    await this.#growIfFull();
    return { status: 'added', message: 'New entry added', wasFalsePositive: possible };
  }

  #duplicate() {
    this.#counters.confirmedDuplicates += 1;
    return { status: 'duplicate', message: 'This entry already exists', wasFalsePositive: false };
  }

  async addMany(values) {
    const started = performance.now();
    const summary = { rowsProcessed: values.length, added: 0, duplicates: 0, invalid: 0, falsePositives: 0 };

    const unique = new Set();
    for (const value of values) {
      const email = normalizeEmail(value ?? '');
      if (!isValidEmail(email)) summary.invalid += 1;
      else if (unique.has(email)) summary.duplicates += 1; // repeated inside the file
      else unique.add(email);
    }

    const emails = [...unique];
    for (let i = 0; i < emails.length; i += CHUNK) {
      const chunk = emails.slice(i, i + CHUNK);
      const possible = chunk.filter((email) => this.filter.mightContain(email));
      this.#counters.dbLookupsSkipped += chunk.length - possible.length;
      const existing = possible.length ? await this.repository.findExisting(possible) : new Set();
      const fresh = chunk.filter((email) => !existing.has(email));
      const inserted = await this.repository.insertMany(fresh);
      for (const email of fresh) this.#remember(email);
      this.#size += inserted;
      await this.#growIfFull();

      summary.added += inserted;
      summary.duplicates += chunk.length - inserted;
      summary.falsePositives += possible.length - existing.size;
    }

    this.#counters.added += summary.added;
    this.#counters.confirmedDuplicates += summary.duplicates;
    this.#counters.falsePositives += summary.falsePositives;
    return { ...summary, durationMs: Math.round(performance.now() - started) };
  }

  async stats() {
    return {
      recordCount: await this.repository.count(),
      bloom: this.filter.getStats(),
      // Send the bits only while the array is small enough to serialize cleanly.
      bits: this.filter.bitSize <= MAX_VISIBLE_BITS ? this.#bitString() : null,
      resizesSinceServerStart: this.#resizes,
      resizeHistory: [...this.#resizeHistory],
      sinceServerStart: { ...this.#counters },
    };
  }

  #bitString() {
    const { bytes, bitSize } = this.filter;
    return Array.from({ length: bitSize }, (_, i) => (bytes[i >> 3] >> (i % 8)) & 1).join('');
  }

  /** Probes synthetic emails in memory to find a live false positive. */
  async findFalsePositive(maxAttempts = 5000) {
    if (this.filter.setBits === 0) return { found: false, email: null, attempts: 0 };
    const nonce = Date.now().toString(36);
    for (let i = 0; i < maxAttempts; i++) {
      const candidate = `fp-probe-${nonce}-${i}@demo.test`;
      if (this.filter.mightContain(candidate) && !(await this.repository.has(candidate))) {
        return { found: true, email: candidate, attempts: i + 1 };
      }
    }
    return { found: false, email: null, attempts: maxAttempts };
  }

  /** Inserts a batch of synthetic demo emails to demonstrate live scaling. */
  async seedDemo(count = 100) {
    if (!Number.isInteger(count) || count < 1 || count > 1000) {
      throw new HttpError(400, 'count must be a whole number from 1 to 1000');
    }
    const batch = Date.now().toString(36);
    const emails = Array.from({ length: count }, (_, i) => `demo-${batch}-${i + 1}@example.test`);
    return this.addMany(emails);
  }

  async reset() {
    await this.repository.clear();
    this.#generation += 1;
    this.#size = 0;
    this.#resizes = 0;
    this.#resizeHistory = [];
    this.filter = BloomFilter.withBits(this.startBits, this.falsePositiveRate);
    for (const key of Object.keys(this.#counters)) this.#counters[key] = 0;
  }
}
