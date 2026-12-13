// Run in its own process with --expose-gc. Prints the approximate heap used by a Set of emails.
import { insertedEmail } from '../src/services/benchmarkService.js';

const count = Number(process.argv[2]);
globalThis.gc();
const before = process.memoryUsage().heapUsed;
const set = new Set();
for (let i = 1; i <= count; i++) set.add(Buffer.from(insertedEmail(i)).toString());
globalThis.gc();
const after = process.memoryUsage().heapUsed;
// Reading set.size here keeps the Set alive until after the measurement.
console.log(JSON.stringify({ size: set.size, bytes: after - before }));
