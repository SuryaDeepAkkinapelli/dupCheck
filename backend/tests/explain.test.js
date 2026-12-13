import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MemoryEmailRepository } from '../src/repositories/memoryEmailRepository.js';
import { DatasetService } from '../src/services/datasetService.js';

test('explain reports the same bits the filter uses, and changes nothing', async () => {
  const service = new DatasetService(new MemoryEmailRepository());
  await service.init();

  const before = await service.explain(' New@Example.com ');
  assert.equal(before.email, 'new@example.com');
  assert.equal(before.positions.length, before.hashCount);
  assert.ok(before.positions.every((p) => !p.set));
  assert.equal(before.bits, '0'.repeat(100));

  await service.add('new@example.com');
  const after = await service.explain('new@example.com');
  assert.ok(after.stored && after.possiblyPresent);
  assert.ok(after.positions.every((p) => after.bits[p.position] === '1'));
  const used = new Set(after.positions.map((p) => p.position));
  assert.equal([...after.bits].filter((b) => b === '1').length, used.size);
});
