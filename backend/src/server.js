import { MongoClient } from 'mongodb';
import { createApp } from './app.js';
import { MongoEmailRepository } from './repositories/mongoEmailRepository.js';
import { DatasetService } from './services/datasetService.js';

try {
  process.loadEnvFile();
} catch (error) {
  if (error.code !== 'ENOENT') throw error; // no .env: use real environment variables
}

const { MONGODB_URI, PORT = 3000, BLOOM_BITS = 100, BLOOM_FPR = 0.01 } = process.env;
if (!MONGODB_URI) {
  console.error('MONGODB_URI is not set. Copy .env.example to .env and fill it in.');
  process.exit(1);
}

const client = new MongoClient(MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
try {
  await client.connect();
  const service = new DatasetService(new MongoEmailRepository(client.db()), {
    startBits: Number(BLOOM_BITS),
    falsePositiveRate: Number(BLOOM_FPR),
  });
  await service.init();
  createApp(service).listen(PORT, (error) => {
    if (error) {
      console.error(`Cannot use port ${PORT}:`, error.code);
      process.exit(1);
    }
    console.log(`DupCheck API on http://localhost:${PORT}`);
  });
} catch (error) {
  console.error('Startup failed:', error.name, error.code ?? '');
  console.error('Check the connection string, database password and Atlas IP access list.');
  await client.close();
  process.exit(1);
}
