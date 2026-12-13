// Usage: npm run bench -- [datasetSize] [unseenLookups] [falsePositiveRate]
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { median, runBenchmark, TRIALS } from '../src/services/benchmarkService.js';

const [datasetSize, unseenLookups, falsePositiveRate] = process.argv.slice(2).map(Number);
const report = runBenchmark({ datasetSize, unseenLookups, falsePositiveRate });
const { config, bloom, timingsMs, memory } = report;

const heapScript = fileURLToPath(new URL('./measureSetHeap.js', import.meta.url));
const heapSamples = Array.from({ length: TRIALS }, () =>
  JSON.parse(execFileSync(process.execPath, ['--expose-gc', heapScript, String(config.datasetSize)])).bytes,
);
memory.approxSetHeapBytes = median(heapSamples);
memory.setHeapMethod = `Median heapUsed increase over ${TRIALS} separate processes with forced GC, including the strings. Approximate and engine-dependent.`;

report.environment = {
  date: new Date().toISOString(),
  node: process.version,
  platform: `${os.platform()} ${os.arch()}`,
  cpu: os.cpus()[0]?.model ?? 'unknown',
};

const number = (n) => n.toLocaleString('en-US');
const ms = (n) => `${n.toFixed(2)} ms`;
const percent = (n) => `${(n * 100).toFixed(2)}%`;
const rows = [
  ['Entries inserted', number(config.datasetSize)],
  ['Unseen values checked', number(config.unseenLookups)],
  ['Target false-positive rate', percent(config.falsePositiveRate)],
  ['Bloom bit count', number(bloom.bitSize)],
  ['Hash functions', bloom.hashCount],
  ['Set insertion median', ms(timingsMs.setInsert)],
  ['Bloom insertion median', ms(timingsMs.bloomInsert)],
  ['Set lookup median (present)', ms(timingsMs.setLookupPresent)],
  ['Bloom lookup median (present)', ms(timingsMs.bloomLookupPresent)],
  ['Set lookup median (unseen)', ms(timingsMs.setLookupUnseen)],
  ['Bloom lookup median (unseen)', ms(timingsMs.bloomLookupUnseen)],
  ['False positives', number(report.falsePositives)],
  ['Observed false-positive rate', percent(report.observedFalsePositiveRate)],
  ['Bloom packed bytes', number(memory.bloomBytes)],
  ['Exact input payload bytes', number(memory.exactPayloadBytes)],
  ['Set heap estimate (approx.)', number(memory.approxSetHeapBytes)],
];
console.log('DupCheck Benchmark\n------------------');
for (const [label, value] of rows) console.log(`${(label + ':').padEnd(34)}${String(value).padStart(14)}`);

const directory = new URL('../../docs/benchmark-results/', import.meta.url);
mkdirSync(directory, { recursive: true });
const name = `benchmark-${config.datasetSize}-${report.environment.date.replace(/[:.]/g, '-')}.json`;
writeFileSync(new URL(name, directory), JSON.stringify(report, null, 2) + '\n');
console.log(`\nSaved docs/benchmark-results/${name}`);
