import { Router } from 'express';
import { runBenchmark } from '../services/benchmarkService.js';

// The run is synchronous: other requests wait until it finishes.
export function benchmarkRouter() {
  const router = Router();
  router.post('/run', (req, res) => res.json(runBenchmark(req.body)));
  return router;
}
