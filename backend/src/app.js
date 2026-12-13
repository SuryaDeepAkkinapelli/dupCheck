import express from 'express';
import multer from 'multer';
import { benchmarkRouter } from './routes/benchmark.routes.js';
import { entriesRouter } from './routes/entries.routes.js';

export function createApp(service) {
  const app = express();
  app.use(express.json({ limit: '10kb' }));

  app.get('/api/health', async (req, res) => {
    try {
      await service.repository.ping();
      res.json({ status: 'ok', database: 'connected' });
    } catch {
      res.status(503).json({ status: 'error', database: 'unreachable' });
    }
  });

  app.use('/api/entries', entriesRouter(service));
  app.use('/api/benchmark', benchmarkRouter());

  app.get('/api/stats', async (req, res) => res.json(await service.stats()));

  app.post('/api/reset', async (req, res) => {
    if (req.body?.confirm !== true) {
      return res.status(400).json({ error: 'Send { "confirm": true } to delete all emails' });
    }
    await service.reset();
    res.json({ status: 'reset' });
  });

  app.use((req, res) => res.status(404).json({ error: 'Not found' }));

  app.use((error, req, res, next) => {
    if (error instanceof multer.MulterError) {
      const status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      return res.status(status).json({ error: error.message });
    }
    const status = error.status ?? 500;
    // Log only name and code: database error messages can contain email addresses.
    if (status >= 500) console.error('Request failed:', error.name, error.code ?? '');
    let message = error.message;
    if (error.type === 'entity.parse.failed') message = 'Request body is not valid JSON';
    if (status >= 500) message = 'Something went wrong on the server';
    res.status(status).json({ error: message });
  });

  return app;
}
