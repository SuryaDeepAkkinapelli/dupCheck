const DUPLICATE_KEY = 11000;

/** Exact store backed by the `emails` collection. */
export class MongoEmailRepository {
  constructor(db) {
    this.db = db;
    this.collection = db.collection('emails');
  }

  // The unique index makes check-and-insert atomic inside the database.
  async init() { await this.collection.createIndex({ email: 1 }, { unique: true }); }
  async ping() { await this.db.command({ ping: 1 }); }
  async has(email) {
    return (await this.collection.findOne({ email }, { projection: { _id: 1 } })) !== null;
  }
  async findExisting(emails) {
    const found = await this.collection
      .find({ email: { $in: emails } }, { projection: { _id: 0, email: 1 } })
      .toArray();
    return new Set(found.map((doc) => doc.email));
  }
  async count() { return this.collection.countDocuments(); }
  async *all() {
    for await (const doc of this.collection.find({}, { projection: { _id: 0, email: 1 } })) {
      yield doc.email;
    }
  }
  async clear() { await this.collection.deleteMany({}); }

  async insert(email) {
    try {
      await this.collection.insertOne({ email, createdAt: new Date() });
      return true;
    } catch (error) {
      if (error.code === DUPLICATE_KEY) return false;
      throw error;
    }
  }

  async insertMany(emails) {
    if (emails.length === 0) return 0;
    const createdAt = new Date();
    try {
      // ordered: false carries on past duplicates.
      const result = await this.collection.insertMany(
        emails.map((email) => ({ email, createdAt })),
        { ordered: false },
      );
      return result.insertedCount;
    } catch (error) {
      const failures = [error.writeErrors ?? []].flat();
      if (failures.length && failures.every((f) => f.code === DUPLICATE_KEY)) {
        return error.result.insertedCount;
      }
      throw error;
    }
  }
}
