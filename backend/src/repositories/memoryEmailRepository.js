/** Same interface as MongoEmailRepository, used by the tests. */
export class MemoryEmailRepository {
  #emails = new Set();

  async init() {}
  async ping() {}
  async has(email) { return this.#emails.has(email); }
  async findExisting(emails) { return new Set(emails.filter((e) => this.#emails.has(e))); }
  async count() { return this.#emails.size; }
  async *all() { yield* this.#emails; }
  async clear() { this.#emails.clear(); }

  /** Returns true if inserted, false if already stored. */
  async insert(email) {
    if (this.#emails.has(email)) return false;
    this.#emails.add(email);
    return true;
  }

  /** Returns how many were actually inserted. */
  async insertMany(emails) {
    let inserted = 0;
    for (const email of emails) if (await this.insert(email)) inserted += 1;
    return inserted;
  }
}
