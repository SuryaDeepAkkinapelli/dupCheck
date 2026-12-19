import { Router } from 'express';
import multer from 'multer';
import { HttpError } from '../errors.js';
import { readEmailColumn } from '../utils/csv.js';

const upload = multer({
  storage: multer.memoryStorage(), // nothing is written to disk
  limits: { fileSize: 2 * 1024 * 1024, files: 1 },
});

export function entriesRouter(service) {
  const router = Router();

  router.post('/add', async (req, res) => {
    const result = await service.add(req.body?.email);
    res.status(result.status === 'added' ? 201 : 200).json(result);
  });

  router.post('/check', async (req, res) => {
    res.json(await service.check(req.body?.email));
  });

  router.post('/explain', async (req, res) => {
    res.json(await service.explain(req.body?.email));
  });

  router.post('/bulk', upload.single('file'), async (req, res) => {
    if (!req.file) throw new HttpError(400, 'Attach a CSV file in the "file" field');
    res.json(await service.addMany(readEmailColumn(req.file.buffer)));
  });

  router.post('/find-false-positive', async (_req, res) => {
    res.json(await service.findFalsePositive());
  });

  router.post('/seed', async (req, res) => {
    const count = req.body?.count ?? 100;
    res.json(await service.seedDemo(count));
  });

  return router;
}
