import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { createApp } from './app.js';
import { connectMongo } from './db.js';
import { assertAuthConfiguration } from './auth.js';

// Auto-load root .env if not already loaded into environment
for (const envPath of [resolve(process.cwd(), '.env'), resolve(process.cwd(), '../.env')]) {
  if (existsSync(envPath)) {
    try {
      process.loadEnvFile(envPath);
      break;
    } catch {}
  }
}

const port = Number(process.env.PORT || 4100);

async function start() {
  assertAuthConfiguration();
  await connectMongo();
  const app = createApp(undefined, { requireMongo: true });
  app.listen(port, '0.0.0.0', () => {
    console.log(`so-api-v2 listening on http://localhost:${port}`);
  });
}

start().catch((err) => {
  console.error('[so-api-v2] Fatal server startup error:', err);
  process.exit(1);
});
