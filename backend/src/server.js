import { MongoClient } from 'mongodb';
import { createApp } from './app.js';
import { MemoryEmailRepository } from './repositories/memoryEmailRepository.js';
import { MongoEmailRepository } from './repositories/mongoEmailRepository.js';
import { DatasetService } from './services/datasetService.js';

try {
  process.loadEnvFile();
} catch (error) {
  if (error.code !== 'ENOENT') throw error; // no .env: use real environment variables
}

const { MONGODB_URI, PORT = 3000, BLOOM_BITS = 100, BLOOM_FPR = 0.01 } = process.env;

let client = null;
let repository;

try {
  if (MONGODB_URI) {
    client = new MongoClient(MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
    await client.connect();
    repository = new MongoEmailRepository(client.db());
  } else {
    console.warn('MONGODB_URI is not set; using in-memory repository for demo mode.');
    repository = new MemoryEmailRepository();
  }

  const service = new DatasetService(repository, {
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
  await client?.close();
  process.exit(1);
}
