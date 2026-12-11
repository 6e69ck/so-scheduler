import mongoose from 'mongoose';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  assertDistinctNamespaces,
  assertProdCommandAllowed,
  KNOWN_PROD_COLLECTIONS,
  planProdToV2Sync,
  serializeSnapshotPayload,
  type ProdCommandAuditEntry,
} from './sync-prod-to-v2-core.js';

const { MongoClient } = mongoose.mongo;
const { EJSON } = mongoose.mongo.BSON;

process.env.TZ = 'America/Toronto';
const envPath = fileURLToPath(new URL('../../.env', import.meta.url));
if (existsSync(envPath)) process.loadEnvFile(envPath);

const apply = process.argv.includes('--apply');
const preferProdShows = process.argv.includes('--prefer-prod-shows');

const sourceUri = process.env.V1_MONGODB_URI || process.env.MONGODB_URI;
const targetUri = process.env.V2_MONGODB_URI || sourceUri;
if (!sourceUri || !targetUri) throw new Error('MONGODB_URI / V2_MONGODB_URI required');

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const backupDir = resolve(dirname(fileURLToPath(import.meta.url)), '../.migration-backups');
mkdirSync(backupDir, { recursive: true, mode: 0o700 });

const sourceDbName = 'prod';
const targetDbName = 'v2';
assertDistinctNamespaces(sourceDbName, targetDbName);

// Phase 1: Strictly read-only export of ALL prod collections with command auditing.
const prodAudit: ProdCommandAuditEntry[] = [];
const prodCollections: Record<string, Record<string, any>[]> = {};
const prodClient = new MongoClient(sourceUri, { monitorCommands: true, serverSelectionTimeoutMS: 10000 });
prodClient.on('commandStarted', (event) => {
  const entry = { databaseName: event.databaseName, commandName: event.commandName };
  prodAudit.push(entry);
  assertProdCommandAllowed(entry);
});

try {
  await prodClient.connect();
  const prodDb = prodClient.db(sourceDbName);
  const discovered = (await prodDb.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name).sort();
  for (const name of discovered) {
    if (!KNOWN_PROD_COLLECTIONS.has(name)) {
      throw new Error(`Unknown prod collection "${name}" discovered; aborting before export`);
    }
    prodCollections[name] = await prodDb.collection(name).find({}).toArray();
  }
} finally {
  await prodClient.close();
}

const prodSnapshotPath = resolve(backupDir, `prod-snapshot-${stamp}.ejson.json`);
writeFileSync(
  prodSnapshotPath,
  serializeSnapshotPayload({
    exportedAt: new Date().toISOString(),
    database: sourceDbName,
    commandAudit: prodAudit,
    collections: prodCollections,
  }),
  { mode: 0o600 },
);

// Phase 2: Connect to target v2 ONLY after prod connection is closed; back up v2 completely.
const v2Client = new MongoClient(targetUri, { serverSelectionTimeoutMS: 10000 });
try {
  await v2Client.connect();
  const v2Db = v2Client.db(targetDbName);
  const v2ColNames = (await v2Db.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name).sort();
  const v2Collections: Record<string, Record<string, any>[]> = {};
  for (const name of v2ColNames) {
    v2Collections[name] = await v2Db.collection(name).find({}).toArray();
  }

  const v2BackupPath = resolve(backupDir, `v2-backup-${stamp}.ejson.json`);
  writeFileSync(
    v2BackupPath,
    serializeSnapshotPayload({
      exportedAt: new Date().toISOString(),
      database: targetDbName,
      collections: v2Collections,
    }),
    { mode: 0o600 },
  );

  const syncRunId = `v1-prod-sync-${stamp}`;
  const plan = planProdToV2Sync({
    prodCollections,
    v2Collections,
    syncRunId,
    dryRun: !apply,
    preferProdShows,
  });

  const uniqueProdCommands = [...new Set(prodAudit.map((entry) => `${entry.databaseName}:${entry.commandName}`))].sort();
  console.log(JSON.stringify({
    ...plan.report,
    prodSnapshotPath,
    v2BackupPath,
    prodCommandsObserved: uniqueProdCommands,
    plannedOperations: plan.operations.length,
  }, null, 2));

  if (apply) {
    for (const op of plan.operations) {
      const col = v2Db.collection(op.collection);
      if (op.kind === 'insert') {
        await col.updateOne(op.filter, { $setOnInsert: op.doc }, { upsert: true });
      } else {
        await col.updateOne(op.filter, { $set: op.set });
      }
    }

    // Post-write verification on v2.
    for (const check of plan.expectedPostSyncRawChecks) {
      const targetDoc = await v2Db.collection(check.targetCollection).findOne({ _id: check._id });
      if (!targetDoc) {
        throw new Error(`Post-sync verification failed: missing ${check.targetCollection} _id=${String(check._id)}`);
      }
      if (check.mode === 'exact-prod-fields') {
        for (const key of Object.keys(check.prodRecord)) {
          if (EJSON.stringify(targetDoc[key], { relaxed: false }) !== EJSON.stringify(check.prodRecord[key], { relaxed: false })) {
            throw new Error(`Post-sync BSON mismatch in ${check.targetCollection}.${key} for _id=${String(check._id)}`);
          }
        }
      } else if (check.mode === 'counter-monotonic') {
        if (Number(targetDoc.seq ?? 0) < Number(check.prodRecord.seq ?? 0)) {
          throw new Error(`Post-sync counter regressed in ${check.targetCollection} _id=${String(check._id)}`);
        }
      } else if (check.mode === 'preserved-local-edit') {
        if (!targetDoc.v2EventId) {
          throw new Error(`Post-sync verification failed: missing v2EventId on ${check.targetCollection} _id=${String(check._id)}`);
        }
      }
    }

    for (const [colName, docs] of Object.entries(plan.protectedPreExistingDocs)) {
      for (const expected of docs) {
        const after = await v2Db.collection(colName).findOne({ _id: expected._id });
        if (!after || EJSON.stringify(after, { relaxed: false }) !== expected.snapshot) {
          throw new Error(`Post-sync verification failed: protected v2 ${colName} record _id=${String(expected._id)} changed`);
        }
      }
    }

    const adminNick = await v2Db.collection('users').findOne({ email: 'nickly88@pm.me' });
    if (!adminNick || adminNick.role !== 'admin') {
      throw new Error('Post-sync verification failed: nickly88@pm.me admin role missing');
    }

    await v2Db.collection('migrations').updateOne(
      { _id: syncRunId as any },
      {
        $set: {
          status: 'completed',
          completedAt: new Date().toISOString(),
          prodCommandsObserved: uniqueProdCommands,
          report: plan.report,
        },
      },
      { upsert: true },
    );

    console.log(JSON.stringify({
      completed: true,
      syncRunId,
      verifiedAllProdRecords: true,
      verifiedProtectedV2Records: true,
      verifiedNickAdmin: true,
      prodCommandsObserved: uniqueProdCommands,
    }, null, 2));
  }
} finally {
  await v2Client.close();
}
