import { Router } from 'express';
import { runBenchmark, runScaleSweep, runSweepBenchmark } from '../services/benchmarkService.js';

// The run is synchronous: other requests wait until it finishes.
export function benchmarkRouter() {
  const router = Router();
  router.get('/default', (_req, res) =>
    res.json(runBenchmark({ datasetSize: 10000, unseenLookups: 10000, falsePositiveRate: 0.01 })),
  );
  router.post('/run', (req, res) => res.json(runBenchmark(req.body)));
  router.post('/sweep', (req, res) => res.json(runSweepBenchmark(req.body)));
  router.post('/scale', (req, res) => res.json(runScaleSweep(req.body)));
  return router;
}
