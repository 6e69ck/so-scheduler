import mongoose from 'mongoose';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const envPath = fileURLToPath(new URL('../../.env', import.meta.url));
if (existsSync(envPath)) process.loadEnvFile(envPath);
const sourceUri = process.env.V1_MONGODB_URI || process.env.MONGODB_URI;
if (!sourceUri) throw new Error('V1_MONGODB_URI or MONGODB_URI is required');
const connections: mongoose.Connection[] = [];
try {
  for (const dbName of ['prod', 'dev', 'v2']) {
    const uri = dbName === 'v2' ? process.env.V2_MONGODB_URI || sourceUri : sourceUri;
    const connection = await mongoose.createConnection(uri, { dbName, serverSelectionTimeoutMS: 8000 }).asPromise();
    connections.push(connection);
    if (!connection.db) throw new Error('Database unavailable');
    const summary = [];
    for (const { name } of await connection.db.listCollections({}, { nameOnly: true }).toArray()) {
      const collection = connection.db.collection(name);
      const count = await collection.countDocuments();
      const sample = await collection.findOne();
      summary.push({ collection: name, count, fields: sample ? Object.keys(sample).sort() : [] });
    }
    console.log(JSON.stringify({ database: dbName, collections: summary }));
  }
} catch (error) {
  // Connection strings and record values must never appear in diagnostic output.
  console.error('Inspection failed:', error instanceof Error ? error.name : 'UnknownError');
  process.exitCode = 1;
} finally { await Promise.all(connections.map((connection) => connection.close())); }
