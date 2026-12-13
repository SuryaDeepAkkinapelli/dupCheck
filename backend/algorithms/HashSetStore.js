/** Exact baseline: no false positives, but it keeps every value. */
export class HashSetStore {
  constructor() {
    this.items = new Set();
  }

  /** Returns true if the item was new. */
  add(item) {
    const existed = this.items.has(item);
    this.items.add(item);
    return !existed;
  }

  has(item) {
    return this.items.has(item);
  }

  clear() {
    this.items.clear();
  }

  get size() {
    return this.items.size;
  }
}
