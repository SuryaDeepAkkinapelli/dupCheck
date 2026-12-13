// Runs only when MONGODB_TEST_URI is set. Point it at a throwaway database:
// this test DELETES everything in that database's `emails` collection.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MongoClient } from 'mongodb';
import { MongoEmailRepository } from '../src/repositories/mongoEmailRepository.js';

const uri = process.env.MONGODB_TEST_URI;

test('MongoDB repository', { skip: !uri && 'MONGODB_TEST_URI not set' }, async (t) => {
  const client = await new MongoClient(uri).connect();
  t.after(() => client.close());
  const repo = new MongoEmailRepository(client.db('dupcheck_test'));
  await repo.init();
  await repo.clear();

  assert.equal(await repo.insert('a@b.com'), true);
  assert.equal(await repo.insert('a@b.com'), false);
  assert.equal(await repo.insertMany(['a@b.com', 'c@b.com', 'd@b.com']), 2);
  assert.equal(await repo.has('c@b.com'), true);
  assert.deepEqual(await repo.findExisting(['a@b.com', 'z@b.com']), new Set(['a@b.com']));
  assert.equal(await repo.count(), 3);
  await repo.clear();
});
