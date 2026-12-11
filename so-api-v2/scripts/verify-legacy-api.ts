import mongoose from 'mongoose';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from '../src/app.js';
import { createAuthToken } from '../src/auth.js';
import { parseSnapshotPayload } from './sync-prod-to-v2-core.js';

const envPath = fileURLToPath(new URL('../../.env', import.meta.url));
if (existsSync(envPath)) process.loadEnvFile(envPath);
const uri = process.env.V2_MONGODB_URI || process.env.MONGODB_URI;
if (!uri) throw new Error('MongoDB URI required');

function resolveSnapshotPath(): string {
  const argIdx = process.argv.indexOf('--snapshot');
  if (argIdx !== -1 && process.argv[argIdx + 1]) {
    return resolve(process.argv[argIdx + 1]!);
  }
  const backupDir = resolve(dirname(fileURLToPath(import.meta.url)), '../.migration-backups');
  if (!existsSync(backupDir)) throw new Error('No .migration-backups directory found; run sync-prod-to-v2 first or pass --snapshot');
  const snapshots = readdirSync(backupDir).filter((name) => name.startsWith('prod-snapshot-') && name.endsWith('.ejson.json')).sort();
  if (!snapshots.length) throw new Error('No prod-snapshot-*.ejson.json found in .migration-backups');
  return resolve(backupDir, snapshots[snapshots.length - 1]!);
}

let server: ReturnType<ReturnType<typeof createApp>['listen']> | undefined;
try {
  const snapshotPath = resolveSnapshotPath();
  const snapshot = parseSnapshotPayload(readFileSync(snapshotPath, 'utf8'));
  const snapshotEvents = snapshot.collections.events || [];
  const snapshotInvoices = snapshot.collections.invoices || [];
  const snapshotTransactions = snapshot.collections.transactions || [];
  const snapshotMisc = snapshot.collections.misc || [];
  const snapshotPush = snapshot.collections.pushsubscriptions || [];

  await mongoose.connect(uri, { dbName: 'v2', autoIndex: false, autoCreate: false, serverSelectionTimeoutMS: 10000 });
  const db = mongoose.connection.db!;
  const allUsers = await db.collection('users').find({ status: { $in: ['active', 'approved'] } }).toArray();
  const admin = allUsers.find((user) => user.role === 'admin');
  const member = allUsers.find((user) => user.role === 'member');
  const nickAdmin = await db.collection('users').findOne({ email: 'nickly88@pm.me' });
  assert.ok(nickAdmin && nickAdmin.role === 'admin', 'nickly88@pm.me must remain an admin');
  assert.ok(admin && member, 'Active admin and member test accounts must exist');

  const [v2ShowCount, v2TxCount, v2InvoiceCount, v2MiscCount, v2PushCount] = await Promise.all([
    db.collection('shows').countDocuments(),
    db.collection('transactions').countDocuments(),
    db.collection('invoices').countDocuments(),
    db.collection('misc').countDocuments(),
    db.collection('pushsubscriptions').countDocuments(),
  ]);
  assert.ok(v2ShowCount >= snapshotEvents.length, `v2 shows (${v2ShowCount}) must include all prod events (${snapshotEvents.length})`);
  assert.ok(v2TxCount >= snapshotTransactions.length, `v2 transactions (${v2TxCount}) >= prod (${snapshotTransactions.length})`);
  assert.ok(v2InvoiceCount >= snapshotInvoices.length, `v2 invoices (${v2InvoiceCount}) >= prod (${snapshotInvoices.length})`);
  assert.ok(v2MiscCount >= snapshotMisc.length, `v2 misc (${v2MiscCount}) >= prod (${snapshotMisc.length})`);
  assert.ok(v2PushCount >= snapshotPush.length, `v2 pushsubscriptions (${v2PushCount}) >= prod (${snapshotPush.length})`);

  const prodEventNumber = snapshotMisc.find((doc) => doc._id === 'eventNumber')?.seq ?? 0;
  const v2EventNumber = (await db.collection('misc').findOne({ _id: 'eventNumber' as any }))?.seq ?? 0;
  assert.ok(v2EventNumber >= prodEventNumber, `v2 eventNumber (${v2EventNumber}) must be >= prod (${prodEventNumber})`);

  const [adminToken, memberToken] = await Promise.all([
    createAuthToken({ id: admin.id, role: 'admin', status: 'active' }),
    createAuthToken({ id: member.id, role: 'member', status: 'active' }),
  ]);

  server = createApp(undefined, { requireMongo: true, disableMediaCleanup: true }).listen(0, '127.0.0.1');
  await new Promise<void>((resolveListen) => server!.once('listening', resolveListen));
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const base = `http://127.0.0.1:${address.port}/api/v2`;
  const get = async (path: string, token: string) => {
    const response = await fetch(`${base}${path}`, { headers: { authorization: `Bearer ${token}` } });
    assert.equal(response.status, 200, `GET ${path}`);
    return await response.json() as any;
  };

  const adminBootstrap = await get('/bootstrap', adminToken);
  const memberBootstrap = await get('/bootstrap', memberToken);
  assert.ok(memberBootstrap.users.every((user: any) => Object.keys(user).every((key) => ['id', 'username', 'displayName'].includes(key))));
  assert.ok(memberBootstrap.events.every((event: any) => !('clientName' in event) && !('notes' in event) && !('totalPrice' in event)));

  const prodShowIdSet = new Set(snapshotEvents.map((show) => String(show._id)));
  const imported = adminBootstrap.events.filter((event: any) => event.sourceShowId && prodShowIdSet.has(String(event.sourceShowId)));
  assert.equal(imported.length, snapshotEvents.length, `Expected ${snapshotEvents.length} imported Hub events, got ${imported.length}`);

  let attendanceEntries = 0;
  for (const event of imported) {
    const details = await get(`/events/${event.id}`, adminToken);
    assert.ok(details.admin?.show);
    assert.equal(String(details.admin.show._id), event.sourceShowId);
    assert.ok(new Date(event.endsAt) > new Date(event.startsAt));
    attendanceEntries += details.roster.going.length;
    if (event.status === 'published') {
      const publicDetails = await get(`/events/${event.id}`, memberToken);
      assert.equal(publicDetails.admin, undefined);
      assert.ok(!('notes' in publicDetails.event));
    }
  }

  for (const inv of snapshotInvoices.slice(0, 5)) {
    const invoiceResponse = await fetch(`${base}/invoices/public/${encodeURIComponent(inv.hash)}`);
    assert.equal(invoiceResponse.status, 200, `Public invoice JSON failed for ${inv.hash}`);
    const viewResponse = await fetch(`${base}/invoices/public/${encodeURIComponent(inv.hash)}/view`);
    assert.equal(viewResponse.status, 200, `Public invoice HTML failed for ${inv.hash}`);
  }
  const latestInvoice = snapshotInvoices[snapshotInvoices.length - 1];
  if (latestInvoice) {
    const latestRes = await fetch(`${base}/invoices/public/${encodeURIComponent(latestInvoice.hash)}`);
    assert.equal(latestRes.status, 200);
  }
  const v2GeneratedInv = await db.collection('invoices').findOne({ v2Generated: true, hash: { $type: 'string' } });
  if (v2GeneratedInv) {
    const v2InvRes = await fetch(`${base}/invoices/public/${encodeURIComponent(v2GeneratedInv.hash)}`);
    assert.equal(v2InvRes.status, 200);
  }

  console.log(JSON.stringify({
    snapshotPath,
    verifiedImportedShows: imported.length,
    attendanceEntries,
    v2ShowCount,
    v2InvoiceCount,
    v2EventNumber,
    adminFieldsRestricted: true,
    memberDirectoryRestricted: true,
    legacyAndV2InvoicesReadable: true,
    nickAdminPreserved: true,
    databaseWrites: 0,
  }, null, 2));
} finally {
  if (server) {
    server.closeAllConnections();
    await new Promise<void>((resolveClose) => server!.close(() => resolveClose()));
  }
  await mongoose.disconnect();
}
