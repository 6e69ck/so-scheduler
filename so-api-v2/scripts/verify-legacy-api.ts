import mongoose from 'mongoose';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createApp } from '../src/app.js';
import { createAuthToken } from '../src/auth.js';

const envPath = fileURLToPath(new URL('../../.env', import.meta.url));
if (existsSync(envPath)) process.loadEnvFile(envPath);
const uri = process.env.V2_MONGODB_URI || process.env.MONGODB_URI;
if (!uri) throw new Error('MongoDB URI required');
let server: ReturnType<ReturnType<typeof createApp>['listen']> | undefined;
try {
  await mongoose.connect(uri, { dbName: 'v2', autoIndex: false, autoCreate: false, serverSelectionTimeoutMS: 10000 });
  const db = mongoose.connection.db!;
  const allUsers = await db.collection('users').find({ status: 'approved' }).toArray();
  const admin = allUsers.find((user) => user.role === 'admin');
  const member = allUsers.find((user) => user.role === 'member');
  assert.ok(admin && member, 'Approved admin and member test accounts must exist');
  const [adminToken, memberToken] = await Promise.all([
    createAuthToken({ id: admin.id, role: 'admin', status: 'approved' }),
    createAuthToken({ id: member.id, role: 'member', status: 'approved' }),
  ]);
  server = createApp().listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server!.once('listening', resolve));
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
  assert.ok(memberBootstrap.users.every((user: any) => Object.keys(user).every((key) => ['id', 'displayName', 'pfp'].includes(key))));
  assert.ok(memberBootstrap.events.every((event: any) => !('clientName' in event) && !('notes' in event) && !('totalPrice' in event)));
  const imported = adminBootstrap.events.filter((event: any) => event.sourceShowId && !String(event.sourceShowId).startsWith('demo-'));
  assert.equal(imported.length, 33);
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
  const legacyInvoice = await db.collection('invoices').findOne({ legacyImportId: 'v1-prod-initial-copy-v1', hash: { $type: 'string' } });
  assert.ok(legacyInvoice);
  const invoiceResponse = await fetch(`${base}/invoices/public/${encodeURIComponent(legacyInvoice.hash)}`);
  assert.equal(invoiceResponse.status, 200);
  console.log(JSON.stringify({ verifiedImportedShows: imported.length, attendanceEntries, adminFieldsRestricted: true, memberDirectoryRestricted: true, legacyInvoiceHashReadable: true, databaseWrites: 0 }));
} finally {
  if (server) { server.closeAllConnections(); await new Promise<void>((resolve) => server!.close(() => resolve())); }
  await mongoose.disconnect();
}
