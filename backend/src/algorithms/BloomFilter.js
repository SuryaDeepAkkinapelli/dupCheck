import { hashPositions } from '../utils/hashing.js';

/** m = ceil(-n ln p / (ln 2)^2), k = round((m / n) ln 2) */
export function optimalSize(expectedItems, falsePositiveRate) {
  if (!Number.isSafeInteger(expectedItems) || expectedItems <= 0) {
    throw new RangeError('expectedItems must be a positive integer');
  }
  if (!(typeof falsePositiveRate === 'number' && falsePositiveRate > 0 && falsePositiveRate < 1)) {
    throw new RangeError('falsePositiveRate must be between 0 and 1 (exclusive)');
  }
  const bitSize = Math.ceil((-expectedItems * Math.log(falsePositiveRate)) / Math.LN2 ** 2);
  const hashCount = Math.max(1, Math.round((bitSize / expectedItems) * Math.LN2));
  return { bitSize, hashCount };
}

export class BloomFilter {
  /** A filter with a chosen array size, using the best k for the target rate. */
  static withBits(bitSize, falsePositiveRate) {
    const capacity = Math.max(1, Math.floor((bitSize * Math.LN2 ** 2) / -Math.log(falsePositiveRate)));
    const filter = new BloomFilter(capacity, falsePositiveRate);
    filter.bitSize = bitSize;
    filter.hashCount = Math.max(1, Math.round(-Math.log2(falsePositiveRate)));
    filter.bytes = new Uint8Array(Math.ceil(bitSize / 8));
    return filter;
  }

  constructor(expectedItems, falsePositiveRate) {
    const { bitSize, hashCount } = optimalSize(expectedItems, falsePositiveRate);
    this.expectedItems = expectedItems;
    this.falsePositiveRate = falsePositiveRate;
    this.bitSize = bitSize;
    this.hashCount = hashCount;
    this.bytes = new Uint8Array(Math.ceil(bitSize / 8)); // packed: 8 positions per byte
    this.insertedCount = 0; // counts add() calls, including repeats
    this.setBits = 0; // how many bits are 1
  }

  add(item) {
    for (const position of this.#positions(item)) {
      const index = Math.floor(position / 8);
      const mask = 1 << (position % 8);
      if ((this.bytes[index] & mask) === 0) this.setBits += 1;
      this.bytes[index] |= mask;
    }
    this.insertedCount += 1;
  }

  /** false = definitely not present; true = possibly present. */
  mightContain(item) {
    return this.#positions(item).every(
      (position) => (this.bytes[Math.floor(position / 8)] & (1 << (position % 8))) !== 0,
    );
  }

  /** Chance that an unseen item finds all k of its bits already set. */
  currentFalsePositiveRate() {
    return (this.setBits / this.bitSize) ** this.hashCount;
  }

  getStats() {
    const { expectedItems, falsePositiveRate, bitSize, hashCount, insertedCount } = this;
    return {
      expectedItems,
      falsePositiveRate,
      bitSize,
      hashCount,
      byteCount: this.bytes.byteLength,
      insertedCount,
      setBits: this.setBits,
      currentFalsePositiveRate: this.currentFalsePositiveRate(),
      // Theoretical estimate, not a measured rate.
      estimatedFalsePositiveRate: (1 - Math.exp((-hashCount * insertedCount) / bitSize)) ** hashCount,
    };
  }

  clear() {
    this.bytes.fill(0);
    this.setBits = 0;
    this.insertedCount = 0;
  }

  #positions(item) {
    if (typeof item !== 'string') throw new TypeError('item must be a string');
    return hashPositions(item, this.bitSize, this.hashCount);
  }
}
