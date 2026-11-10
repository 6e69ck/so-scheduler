import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import type { Server } from 'node:http';
import { registerMediaRoutes, MAX_MEDIA_BYTES, MEDIA_PART_SIZE, MEDIA_GRACE_MS, type MediaStorage } from './media-routes.js';
import { createMediaRepository } from './media-store.js';
import type { DemoStore, User } from './types.js';

let server: Server;
let base: string;
let clock = Date.now();
let configured = false;
let multipartCompleted = 0;
const objects = new Map<string, { size: number; contentType: string }>();
const aborted: string[] = [];
const store: Pick<DemoStore, 'posts'> = { posts: [] };
const repository = createMediaRepository(store);
const backend: MediaStorage = {
  async head(key) { const value = objects.get(key); if (!value) throw Object.assign(new Error('Missing'), { name: 'NotFound' }); return value; },
  async signPut(record) { return `https://r2.example/put/${record.key}`; },
  async createMultipart() { return 'multipart-test-id'; },
  async signPart(record, number) { return `https://r2.example/part/${record.key}/${number}`; },
  async complete(record) { multipartCompleted++; objects.set(record.key, { size: record.size, contentType: record.contentType }); },
  async abort(record) { aborted.push(record.key); },
  async delete(key) { objects.delete(key); },
  async signGet(key) { return `https://r2.example/read/${key}`; },
};
let controller: ReturnType<typeof registerMediaRoutes>;
before(async () => {
  const app = express(); app.use(express.json());
  const admin = { id: 'abcdef12', role: 'admin', status: 'active' } as User;
  const member = { id: '123456ab', role: 'member', status: 'active' } as User;
  controller = registerMediaRoutes(app, {
    store,
    async requireAdmin(req, res) { if (req.header('authorization') === 'admin') return admin; res.status(req.header('authorization') ? 403 : 401).json({ error: 'Unauthorized' }); return null; },
    async requireApproved(req, res) { if (req.header('authorization') === 'admin') return admin; if (req.header('authorization') === 'member') return member; res.status(401).json({ error: 'Unauthorized' }); return null; },
  }, { repository, storage: () => configured ? backend : null, now: () => clock, cleanupIntervalMs: 86_400_000 });
  server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
  const address = server.address(); if (!address || typeof address === 'string') throw new Error('Missing server address');
  base = `http://127.0.0.1:${address.port}/api/v2`;
});
after(async () => { controller?.stopCleanup(); if (server) await new Promise<void>((resolve) => server.close(() => resolve())); });
const post = (path: string, body: unknown, authorization = 'admin') => fetch(`${base}${path}`, { method: 'POST', headers: { authorization, 'content-type': 'application/json' }, body: JSON.stringify(body) });
const image = { type: 'image', contentType: 'image/jpeg', size: 1024, sha256: 'a'.repeat(64) };
async function uploadReady(sha256: string) {
  const response = await post('/uploads', { ...image, sha256 });
  assert.equal(response.status, 200);
  const ticket = await response.json() as { key: string; uploadUrl: string };
  objects.set(ticket.key, { size: image.size, contentType: image.contentType });
  assert.equal((await post('/uploads/complete', { ...image, sha256, key: ticket.key })).status, 200);
  return ticket.key;
}

test('media upload authorization, missing config, types, fingerprints and 5 GiB bound', async () => {
  assert.equal((await post('/uploads', image, '')).status, 401);
  assert.equal((await post('/uploads', image, 'member')).status, 403);
  assert.equal((await post('/uploads', image)).status, 503);
  configured = true;
  for (const bad of [{ ...image, contentType: 'image/svg+xml' }, { ...image, contentType: '__proto__' }, { ...image, size: MAX_MEDIA_BYTES + 1 }, { ...image, size: -1 }, { ...image, type: 'video' }, { ...image, sha256: '' }]) assert.equal((await post('/uploads', bad)).status, 400);
});

test('ready uploads deduplicate by SHA-256 and missing objects require a fresh upload', async () => {
  const key = await uploadReady('b'.repeat(64));
  const reused = await post('/uploads', { ...image, sha256: 'b'.repeat(64) });
  assert.deepEqual(await reused.json(), { key, url: `r2://${key}`, reused: true });
  const read = await fetch(`${base}/uploads/read?key=${encodeURIComponent(key)}`, { headers: { authorization: 'member' } });
  assert.equal(read.status, 200);
  assert.ok(((await read.json()) as { url: string }).url.includes(key));
  objects.delete(key);
  assert.equal((await fetch(`${base}/uploads/read?key=${encodeURIComponent(key)}`, { headers: { authorization: 'member' } })).status, 404);
  const replacement = await post('/uploads', { ...image, sha256: 'b'.repeat(64) });
  const next = await replacement.json() as { key: string; reused: boolean };
  assert.equal(next.reused, false); assert.notEqual(next.key, key);
});

test('5 GiB multipart uploads enforce ordered parts, ownership and exact metadata', async () => {
  const body = { type: 'video', contentType: 'video/mp4', size: MAX_MEDIA_BYTES, sha256: 'c'.repeat(64) };
  const created = await post('/uploads', body); assert.equal(created.status, 200);
  const ticket = await created.json() as { key: string; partSize: number; uploadId: string };
  assert.equal(ticket.partSize, MEDIA_PART_SIZE); assert.equal(ticket.uploadId, 'multipart-test-id');
  assert.equal((await post('/uploads/part', { ...ticket, partNumber: 1 })).status, 200);
  assert.equal((await post('/uploads/part', { ...ticket, partNumber: 0 })).status, 400);
  assert.equal((await post('/uploads/part', { ...ticket, uploadId: 'wrong', partNumber: 1 })).status, 410);
  assert.equal((await post('/uploads/complete', { ...body, ...ticket, parts: [] })).status, 400);
  const parts = Array.from({ length: Math.ceil(body.size / ticket.partSize) }, (_, index) => ({ PartNumber: index + 1, ETag: `"part-${index + 1}"` }));
  assert.equal((await post('/uploads/complete', { ...body, ...ticket, parts })).status, 200);
  assert.equal(multipartCompleted, 1);
});

test('one-hour cleanup deletes abandoned objects but retains posts referencing shared media', async () => {
  const referenced = await uploadReady('d'.repeat(64));
  const abandoned = await uploadReady('e'.repeat(64));
  const pending = await post('/uploads', { ...image, sha256: 'f'.repeat(64), size: MEDIA_PART_SIZE + 1 });
  const pendingKey = ((await pending.json()) as { key: string }).key;
  const attachment = { type: 'image' as const, url: `r2://${referenced}` };
  assert.equal(await controller.claimAttachments([attachment]), null);
  store.posts.push({ id: 'first', attachments: [attachment] } as DemoStore['posts'][number], { id: 'second', attachments: [attachment] } as DemoStore['posts'][number]);
  clock += MEDIA_GRACE_MS + 1;
  await controller.cleanup();
  assert.ok(objects.has(referenced)); assert.equal(await repository.get(abandoned), null); assert.equal(objects.has(abandoned), false);
  assert.equal(await repository.get(pendingKey), null); assert.ok(aborted.includes(pendingKey));
  store.posts.splice(0, 1);
  clock += MEDIA_GRACE_MS + 1; await controller.cleanup(); assert.ok(objects.has(referenced));
  store.posts.splice(0);
  clock += MEDIA_GRACE_MS + 1; await controller.cleanup(); assert.equal(objects.has(referenced), false);
});

test('cleanup deletion claims prevent a post writer from acquiring an upload', async () => {
  const key = await uploadReady('1'.repeat(64));
  clock += MEDIA_GRACE_MS + 1;
  assert.equal(await repository.claimExpired(key, clock), true);
  assert.match((await controller.claimAttachments([{ type: 'image', url: `r2://${key}` }])) || '', /expired|unavailable|available/);
  assert.equal((await post('/uploads/complete', { ...image, key, sha256: '1'.repeat(64) })).status, 410);
});

test('production signer binds file type and length without an empty-body checksum', async () => {
  const keys = ['R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET_NAME'];
  const previous = keys.map((key) => process.env[key]);
  Object.assign(process.env, { R2_ACCOUNT_ID: '00000000000000000000000000000000', R2_ACCESS_KEY_ID: 'test-access-key', R2_SECRET_ACCESS_KEY: 'test-secret-only', R2_BUCKET_NAME: 'test-private-media' });
  const app = express(); app.use(express.json());
  const admin = { id: 'abcdef12', role: 'admin', status: 'active' } as User;
  const signer = registerMediaRoutes(app, { requireAdmin: async () => admin, requireApproved: async () => admin, store: { posts: [] } });
  const listener = app.listen(0, '127.0.0.1');
  try {
    await new Promise<void>((resolve, reject) => { listener.once('listening', resolve); listener.once('error', reject); });
    const address = listener.address(); if (!address || typeof address === 'string') throw new Error('Missing address');
    const response = await fetch(`http://127.0.0.1:${address.port}/api/v2/uploads`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(image) });
    assert.equal(response.status, 200);
    const ticket = await response.json() as { uploadUrl: string };
    const url = new URL(ticket.uploadUrl);
    assert.equal(url.hostname, '00000000000000000000000000000000.r2.cloudflarestorage.com');
    assert.ok(url.searchParams.get('X-Amz-Signature'));
    assert.ok(url.searchParams.get('X-Amz-SignedHeaders')?.includes('content-length'));
    assert.ok(url.searchParams.get('X-Amz-SignedHeaders')?.includes('content-type'));
    assert.equal(url.searchParams.get('x-amz-checksum-crc32'), null);
  } finally {
    signer.stopCleanup(); await new Promise<void>((resolve) => listener.close(() => resolve()));
    keys.forEach((key, index) => { if (previous[index] === undefined) delete process.env[key]; else process.env[key] = previous[index]; });
  }
});

test('concurrent duplicate uploads converge to one ready object at completion', async () => {
  const body = { ...image, sha256: '2'.repeat(64) };
  const first = await (await post('/uploads', body)).json() as { key: string };
  const second = await (await post('/uploads', body)).json() as { key: string };
  assert.notEqual(first.key, second.key);
  objects.set(first.key, { size: body.size, contentType: body.contentType });
  objects.set(second.key, { size: body.size, contentType: body.contentType });
  assert.equal((await post('/uploads/complete', { ...body, key: first.key })).status, 200);
  const finished = await post('/uploads/complete', { ...body, key: second.key });
  assert.equal(finished.status, 200);
  assert.deepEqual(await finished.json(), { url: `r2://${first.key}`, reused: true });
  assert.equal(objects.has(second.key), false); assert.equal(await repository.get(second.key), null);
});

test('active multipart progress renews the pending inactivity deadline', async () => {
  const response = await post('/uploads', { type: 'video', contentType: 'video/mp4', size: MEDIA_PART_SIZE + 1, sha256: '3'.repeat(64) });
  const ticket = await response.json() as { key: string; uploadId: string };
  clock += 50 * 60_000;
  assert.equal((await post('/uploads/part', { ...ticket, partNumber: 1 })).status, 200);
  clock += 20 * 60_000; await controller.cleanup();
  assert.equal((await repository.get(ticket.key))?.state, 'pending');
  clock += MEDIA_GRACE_MS + 1; await controller.cleanup();
  assert.equal(await repository.get(ticket.key), null);
});

test('an exact 64 MiB file uses the multipart contract expected by the app', async () => {
  const response = await post('/uploads', { type: 'video', contentType: 'video/mp4', size: MEDIA_PART_SIZE, sha256: '4'.repeat(64) });
  assert.equal(response.status, 200);
  const ticket = await response.json() as { uploadId?: string; partSize?: number; uploadUrl?: string };
  assert.equal(ticket.uploadId, 'multipart-test-id');
  assert.equal(ticket.partSize, MEDIA_PART_SIZE);
  assert.equal(ticket.uploadUrl, undefined);
});
