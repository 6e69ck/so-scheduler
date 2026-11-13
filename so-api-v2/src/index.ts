import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { connectMongo } from './db.js';
import { assertAuthConfiguration } from './auth.js';

// Resolve the shared monorepo environment independently of the caller's directory.
const envPath = fileURLToPath(new URL('../../.env', import.meta.url));
if (existsSync(envPath)) process.loadEnvFile(envPath);

const port = Number(process.env.SO_V2_API_PORT || process.env.PORT || 4100);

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
