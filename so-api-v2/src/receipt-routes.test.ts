import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import type { Server } from 'node:http';
import type mongoose from 'mongoose';
import { amountInCents, transactionDate, registerReceiptRoutes, receiptCalendarDay } from './receipt-routes.js';
import type { MediaStorage } from './media-routes.js';
import type { User } from './types.js';

type Row = Record<string, any>;
const rows = new Map<string, Row[]>();
const matches = (row: Row, filter: Row): boolean => Object.entries(filter).every(([key, value]) => {
  if (key === '$or') return value.some((part: Row) => matches(row, part));
  const actual = row[key];
  if (value && typeof value === 'object' && !Array.isArray(value)) return Object.entries(value).every(([op, expected]) => {
    if (op === '$exists') return (actual !== undefined) === expected;
    if (op === '$gt') return actual > (expected as number);
    if (op === '$gte') return actual >= (expected as any);
    if (op === '$lte') return actual <= (expected as any);
    if (op === '$lt') return actual < (expected as any);
    if (op === '$ne') return actual !== expected;
    if (op === '$in') return (expected as unknown[]).includes(actual);
    throw new Error(`Unsupported fake query ${op}`);
  });
  return actual === value;
});
function collection(name: string) {
  if (!rows.has(name)) rows.set(name, []); const data = rows.get(name)!;
  function update(row: Row, change: Row) {
    if (change.$set) Object.assign(row, structuredClone(change.$set));
    for (const [key, value] of Object.entries(change.$inc || {})) row[key] = (row[key] || 0) + (value as number);
    for (const [key, value] of Object.entries(change.$push || {})) (row[key] ||= []).push(structuredClone(value));
  }
  return {
    async createIndex() {},
    async insertOne(row: Row) { data.push(structuredClone(row)); },
    async findOne(filter: Row) { return structuredClone(data.find((row) => matches(row, filter)) || null); },
    find(filter: Row) { let list = data.filter((row) => matches(row, filter)); return { sort() { return this; }, limit(n: number) { list = list.slice(0, n); return this; }, async toArray() { return structuredClone(list); } }; },
    async findOneAndUpdate(filter: Row, change: Row, options?: Row) { const row = data.find((row) => matches(row, filter)); if (!row) return null; const previous = structuredClone(row); update(row, change); return options?.returnDocument === 'after' ? structuredClone(row) : previous; },
    async updateOne(filter: Row, change: Row) { const row = data.find((row) => matches(row, filter)); if (row) update(row, change); return { matchedCount: row ? 1 : 0 }; },
    async deleteOne(filter: Row) { const index = data.findIndex((row) => matches(row, filter)); if (index >= 0) data.splice(index, 1); },
  };
}
let base: string, server: Server, controller: ReturnType<typeof registerReceiptRoutes>;
let configured = false;
const objects = new Map<string, { size: number; contentType: string }>();
const user = { id: '123456ab', role: 'member' } as User, other = { id: 'abcdef12', role: 'member' } as User, admin = { id: 'abcdef99', role: 'admin' } as User;
const service = {
  async head(key: string) { const file = objects.get(key); if (!file) throw new Error('missing'); return file; },
  async signPut(record: { key: string }) { return `https://storage.test/${record.key}`; },
  async signGet(key: string) { return `https://storage.test/${key}`; },
  async delete(key: string) { objects.delete(key); },
} as MediaStorage;
before(async () => {
  const app = express(); app.use(express.json());
  async function approved(req: express.Request, res: express.Response) { const who = ({ user, other, admin } as Record<string, User>)[req.header('authorization') || '']; if (who) return who; res.status(401).json({ error: 'Login required' }); return null; }
  controller = registerReceiptRoutes(app, { requireApproved: approved, async requireAdmin(req, res) { const who = await approved(req, res); if (!who) return null; if (who.role === 'admin') return who; res.status(403).json({ error: 'Admin required' }); return null; } }, () => configured ? service : null, () => ({ collection }) as unknown as NonNullable<typeof mongoose.connection.db>);
  await collection('users').insertOne(user); await collection('users').insertOne(other);
  server = app.listen(0, '127.0.0.1'); await new Promise<void>((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); }); const address = server.address(); if (!address || typeof address === 'string') throw new Error('No address'); base = `http://127.0.0.1:${address.port}/api/v2`;
});
after(async () => { controller.stopCleanup(); await new Promise<void>((resolve) => server.close(() => resolve())); });
async function request(path: string, body?: unknown, who = 'user', method = body ? 'POST' : 'GET'): Promise<Omit<Response, 'json'> & { json(): Promise<any> }> { return fetch(base + path, { method, headers: { authorization: who, 'content-type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) }); }
let key: string, id: string;
test('money uses integer cents and dates reject rollover', () => {
  assert.equal(amountInCents(1234), 1234);
  const previousZone = process.env.TEAM_TIME_ZONE; process.env.TEAM_TIME_ZONE = 'America/Toronto';
  assert.equal(receiptCalendarDay(new Date('2026-11-13T02:00:00Z')), '2026-11-12');
  if (previousZone === undefined) delete process.env.TEAM_TIME_ZONE; else process.env.TEAM_TIME_ZONE = previousZone;
  for (const value of [0, -1, 0.1, NaN, Infinity, '12', 100_000_001]) assert.throws(() => amountInCents(value));
  assert.equal(transactionDate('2024-02-29'), '2024-02-29'); assert.equal(transactionDate(''), null);
  for (const value of ['2025-02-29', '2026-13-01', '2026-02-31', 'bad']) assert.throws(() => transactionDate(value));
});
test('receipt storage reports missing configuration and requires membership', async () => {
  assert.equal((await request('/receipts/config', undefined, '')).status, 401);
  assert.equal((await request('/receipts/uploads', { size: 100, contentType: 'image/jpeg' })).status, 409);
  configured = true;
  assert.equal((await request('/receipts/uploads', { size: 30 * 1024 ** 2, contentType: 'image/jpeg' })).status, 400);
});
test('an upload belongs to its submitter and submission retries are idempotent', async () => {
  const ticket = await request('/receipts/uploads', { size: 100, contentType: 'image/jpeg' }); assert.equal(ticket.status, 201); key = (await ticket.json()).key;
  assert.ok(key.startsWith('receipts/123456ab/'));
  objects.set(key, { size: 100, contentType: 'image/jpeg' });
  const body = { imageKey: key, amountCents: 1200, transactionDate: '2026-11-01', description: 'Team supplies' };
  assert.equal((await request('/receipts', body, 'other')).status, 409);
  const created = await request('/receipts', body); assert.equal(created.status, 201); const receipt = (await created.json()).receipt; id = receipt.id;
  assert.equal(receipt.userId, user.id); assert.equal(receipt.currency, 'CAD'); assert.ok(receipt.submittedAt);
  assert.equal((await request('/receipts', body)).status, 200); assert.equal(rows.get('receipts')!.length, 1);
});
test('members cannot read other users images, list their records, or amend any receipts', async () => {
  assert.equal((await request(`/receipts/${id}`, undefined, 'other')).status, 404);
  const list = await (await request('/receipts?scope=all&userId=123456ab', undefined, 'other')).json(); assert.deepEqual(list.receipts, []);
  assert.equal((await request(`/receipts/${id}`, { amountCents: 1 }, 'user', 'PATCH')).status, 403);
});
test('admin changes are audited, reject stale forms, and disapproval is soft', async () => {
  const receipt = (await (await request(`/receipts/${id}`, undefined, 'admin')).json()).receipt;
  const patch = { disapproved: true, amountCents: 1300, expectedVersion: receipt.version, expectedUpdatedAt: receipt.submittedAt };
  const changed = await request(`/receipts/${id}`, patch, 'admin', 'PATCH'); assert.equal(changed.status, 200); const updated = (await changed.json()).receipt;
  assert.equal(updated.audit.length, 1); assert.equal(updated.audit[0].by, admin.id); assert.equal(updated.audit[0].changes.before.amountCents, 1200);
  assert.equal((await request(`/receipts/${id}`, patch, 'admin', 'PATCH')).status, 409);
  assert.equal((await (await request('/receipts?scope=all', undefined, 'admin')).json()).receipts.length, 0);
  assert.equal((await (await request('/receipts?scope=all&showAll=true', undefined, 'admin')).json()).receipts.length, 1);
  assert.equal((await request(`/receipts/${id}`, { submittedAt: 'tampered', expectedVersion: updated.version, expectedUpdatedAt: updated.updatedAt }, 'admin', 'PATCH')).status, 400);
});
test('missing images keep metadata readable and cleanup retains submitted scans', async () => {
  objects.delete(key);
  const detail = await (await request(`/receipts/${id}`)).json(); assert.equal(detail.imageUnavailable, true); assert.equal(detail.imageUrl, null); assert.equal(detail.receipt.id, id);
  const upload = rows.get('receiptUploads')!.find((item) => item.key === key)!; upload.state = 'pending'; upload.expiresAt = 0;
  await controller.cleanup(); assert.equal(rows.get('receiptUploads')!.find((item) => item.key === key)!.state, 'attached');
  await collection('receiptUploads').insertOne({ key: 'receipts/unused.jpg', ownerId: user.id, state: 'pending', expiresAt: 0 }); objects.set('receipts/unused.jpg', { size: 100, contentType: 'image/jpeg' });
  await controller.cleanup(); assert.equal(objects.has('receipts/unused.jpg'), false);
});
test('date filters are inclusive and reassignment revokes the previous owner', async () => {
  const excluded = await (await request('/receipts?scope=all&showAll=true&start=2026-11-02&end=2026-11-03', undefined, 'admin')).json(); assert.equal(excluded.receipts.length, 0);
  const included = await (await request('/receipts?scope=all&showAll=true&start=2026-11-01&end=2026-11-01', undefined, 'admin')).json(); assert.equal(included.receipts.length, 1);
  const receipt = (await (await request(`/receipts/${id}`, undefined, 'admin')).json()).receipt;
  const result = await request(`/receipts/${id}`, { userId: other.id, expectedVersion: receipt.version, expectedUpdatedAt: receipt.updatedAt }, 'admin', 'PATCH');
  assert.equal(result.status, 200); const updated = (await result.json()).receipt;
  assert.equal(updated.version, receipt.version + 1); assert.equal(updated.submittedBy, user.id); assert.equal(updated.submittedAt, receipt.submittedAt);
  assert.equal((await request(`/receipts/${id}`)).status, 404); assert.equal((await request(`/receipts/${id}`, undefined, 'other')).status, 200);
});
test('development cleanup cannot claim production upload bookkeeping', async () => {
  const previous = process.env.R2_DEV_BUCKET_NAME, previousMode = process.env.NODE_ENV;
  process.env.NODE_ENV = 'development'; process.env.R2_DEV_BUCKET_NAME = 'soaringeagles-dev';
  try {
    const prodKey = 'receipts/prod-kept.jpg', devKey = 'receipts/dev-expired.jpg';
    await collection('receiptUploads').insertOne({ key: prodKey, ownerId: user.id, state: 'pending', expiresAt: 0 });
    await collection('receiptUploads_dev').insertOne({ key: devKey, ownerId: user.id, state: 'pending', expiresAt: 0 });
    objects.set(prodKey, { size: 100, contentType: 'image/jpeg' }); objects.set(devKey, { size: 100, contentType: 'image/jpeg' });
    await controller.cleanup();
    assert.equal(objects.has(devKey), false); assert.equal(objects.has(prodKey), true);
    assert.ok(rows.get('receiptUploads')!.some((row) => row.key === prodKey));
  } finally { if (previous === undefined) delete process.env.R2_DEV_BUCKET_NAME; else process.env.R2_DEV_BUCKET_NAME = previous; if (previousMode === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = previousMode; }
});
