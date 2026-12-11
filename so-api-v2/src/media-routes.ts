import { r2BucketName } from '../../scripts/r2-config.cjs';
import { randomUUID } from 'node:crypto';
import { S3Client, PutObjectCommand, HeadObjectCommand, GetObjectCommand, DeleteObjectCommand, CreateMultipartUploadCommand, UploadPartCommand, CompleteMultipartUploadCommand, AbortMultipartUploadCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { Express, Request, Response } from 'express';
import type { Attachment, DemoStore, User } from './types.js';
import { createMediaRepository, type MediaRecord, type MediaRepository } from './media-store.js';

export const MAX_MEDIA_BYTES = 5 * 1024 ** 3;
export const MEDIA_PART_SIZE = 64 * 1024 ** 2;
export const MEDIA_GRACE_MS = 60 * 60_000;
const formats: Record<string, { extension: string; type: 'image' | 'video' }> = {
  'image/jpeg': { extension: 'jpg', type: 'image' }, 'image/png': { extension: 'png', type: 'image' },
  'image/webp': { extension: 'webp', type: 'image' }, 'image/gif': { extension: 'gif', type: 'image' },
  'video/mp4': { extension: 'mp4', type: 'video' }, 'video/quicktime': { extension: 'mov', type: 'video' }, 'video/webm': { extension: 'webm', type: 'video' },
};
export const isMediaKey = (key: unknown): key is string => typeof key === 'string' && /^post-media\/[a-f0-9]{8}\/[a-f0-9-]{36}\.(jpg|png|webp|gif|mp4|mov|webm)$/.test(key);
export const isAttachmentUrl = (url: unknown) => typeof url === 'string' && (/^https?:\/\//i.test(url) || (url.startsWith('r2://') && isMediaKey(url.slice(5))));
const missing = (error: unknown) => !!error && typeof error === 'object' && ((error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode === 404 || ['NoSuchKey', 'NotFound'].includes((error as { name?: string }).name || ''));
export type CompletedPart = { ETag: string; PartNumber: number };
export interface MediaStorage {
  head(key: string): Promise<{ size: number; contentType: string }>;
  signPut(record: MediaRecord): Promise<string>;
  createMultipart(record: MediaRecord): Promise<string>;
  signPart(record: MediaRecord, partNumber: number): Promise<string>;
  complete(record: MediaRecord, parts: CompletedPart[]): Promise<void>;
  abort(record: MediaRecord): Promise<void>;
  delete(key: string): Promise<void>;
  signGet(key: string): Promise<string>;
}
let cachedStorage: MediaStorage | undefined;
let cachedBucket: string | undefined;
export function storage(): MediaStorage | null {
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY } = process.env;
  const R2_BUCKET_NAME = r2BucketName();
  if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET_NAME) return null;
  if (cachedStorage && cachedBucket === R2_BUCKET_NAME) return cachedStorage;
  cachedBucket = R2_BUCKET_NAME;
  const client = new S3Client({ region: 'auto', forcePathStyle: true, requestChecksumCalculation: 'WHEN_REQUIRED', endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`, credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY } });
  const object = (key: string) => ({ Bucket: R2_BUCKET_NAME, Key: key });
  cachedStorage = {
    async head(key) { const result = await client.send(new HeadObjectCommand(object(key))); return { size: result.ContentLength || 0, contentType: result.ContentType || '' }; },
    signPut: (record) => getSignedUrl(client, new PutObjectCommand({ ...object(record.key), ContentLength: record.size, ContentType: record.contentType }), { expiresIn: 900, signableHeaders: new Set(['content-type', 'content-length']) }),
    async createMultipart(record) { const result = await client.send(new CreateMultipartUploadCommand({ ...object(record.key), ContentType: record.contentType })); if (!result.UploadId) throw new Error('Missing upload ID'); return result.UploadId; },
    signPart: (record, partNumber) => getSignedUrl(client, new UploadPartCommand({ ...object(record.key), UploadId: record.uploadId, PartNumber: partNumber, ContentLength: Math.min(MEDIA_PART_SIZE, record.size - (partNumber - 1) * MEDIA_PART_SIZE) }), { expiresIn: 900, signableHeaders: new Set(['content-length']) }),
    async complete(record, parts) { await client.send(new CompleteMultipartUploadCommand({ ...object(record.key), UploadId: record.uploadId, MultipartUpload: { Parts: parts } })); },
    async abort(record) { if (record.uploadId) { try { await client.send(new AbortMultipartUploadCommand({ ...object(record.key), UploadId: record.uploadId })); } catch (error) { if ((error as { name?: string }).name !== 'NoSuchUpload' && !missing(error)) throw error; } } },
    async delete(key) { await client.send(new DeleteObjectCommand(object(key))); },
    signGet: (key) => getSignedUrl(client, new GetObjectCommand(object(key)), { expiresIn: 3600 }),
  };
  return cachedStorage;
}
class MediaError extends Error { constructor(message: string, public status: number) { super(message); } }
export function registerMediaRoutes(app: Express, guards: {
  requireAdmin: (req: Request, res: Response) => Promise<User | null>;
  requireApproved: (req: Request, res: Response) => Promise<User | null>;
  store?: Pick<DemoStore, 'posts'>;
}, options: { repository?: MediaRepository; storage?: () => MediaStorage | null; now?: () => number; cleanupIntervalMs?: number; disableCleanup?: boolean } = {}) {
  const repository = options.repository || createMediaRepository(guards.store);
  const getStorage = options.storage || storage;
  const now = options.now || Date.now;
  let cleaning = false;
  async function exists(record: MediaRecord, backend: MediaStorage) {
    try {
      const object = await backend.head(record.key);
      return object.size === record.size && object.contentType === record.contentType;
    } catch (error) { if (!missing(error)) throw error; return false; }
  }
  async function cleanup() {
    const backend = getStorage();
    if (!backend || cleaning) return;
    cleaning = true;
    try {
      for (const candidate of await repository.expired(now())) {
        // Keep referenced records canonical while checking; dropping ready state
        // first would let a concurrent duplicate become the canonical object.
        if (await repository.referenced(candidate.key) && candidate.state !== 'deleting') {
          await repository.update(candidate.key, { expiresAt: now() + MEDIA_GRACE_MS }, [candidate.state]);
          continue;
        }
        if (!await repository.claimExpired(candidate.key, now())) continue;
        try {
          if (await repository.referenced(candidate.key)) {
            await repository.update(candidate.key, { state: candidate.state === 'missing' ? 'missing' : 'ready', expiresAt: now() + MEDIA_GRACE_MS }, ['deleting']);
            continue;
          }
          await backend.abort(candidate);
          await backend.delete(candidate.key);
          await repository.remove(candidate.key);
        } catch { /* Keep the deleting lease so a later cleanup retries. */ }
      }
    } finally { cleaning = false; }
  }
  const interval = options.disableCleanup
    ? null
    : setInterval(() => { void cleanup().catch(() => {}); }, options.cleanupIntervalMs ?? 60_000);
  if (interval) {
    interval.unref();
    void cleanup().catch(() => {});
  }
  const route = (admin: boolean, work: (req: Request, res: Response, user: User, backend: MediaStorage) => Promise<unknown>) => async (req: Request, res: Response) => {
    const user = await (admin ? guards.requireAdmin : guards.requireApproved)(req, res);
    if (!user) return;
    const backend = getStorage();
    if (!backend) return res.status(503).json({ error: 'Media uploads are not configured yet. Please contact an administrator.' });
    try { await work(req, res, user, backend); }
    catch (error) { if (!res.headersSent) res.status(error instanceof MediaError ? error.status : 502).json({ error: error instanceof MediaError ? error.message : 'Media storage could not complete this request. Please try again.' }); }
  };
  const ownedPending = async (key: unknown, user: User, uploadId?: unknown) => {
    if (!isMediaKey(key)) throw new MediaError('Invalid media upload', 400);
    const record = await repository.get(key);
    if (!record || record.ownerId !== user.id || record.state !== 'pending' || record.expiresAt <= now() || (uploadId !== undefined && uploadId !== record.uploadId)) throw new MediaError('This upload is unavailable or has expired. Please upload again.', 410);
    return record;
  };
  app.post('/api/v2/uploads', route(true, async (req, res, user, backend) => {
    const { size, contentType, sha256, type } = req.body || {};
    const format = typeof contentType === 'string' && Object.hasOwn(formats, contentType) ? formats[contentType] : undefined;
    if (!format || type !== format.type || !Number.isSafeInteger(size) || size < 1 || size > MAX_MEDIA_BYTES || typeof sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(sha256)) throw new MediaError('Choose a supported image or video up to 5 GB with a valid SHA-256 fingerprint.', 400);
    const reusable = await repository.findReusable(sha256, size, contentType);
    if (reusable) {
      if (await exists(reusable, backend)) {
        if (await repository.update(reusable.key, { expiresAt: now() + MEDIA_GRACE_MS }, ['ready'])) return res.json({ key: reusable.key, url: `r2://${reusable.key}`, reused: true });
      } else await repository.update(reusable.key, { state: 'missing' }, ['ready']);
    }
    const record: MediaRecord = { key: `post-media/${user.id}/${randomUUID()}.${format.extension}`, ownerId: user.id, sha256, size, contentType, state: 'pending', createdAt: now(), expiresAt: now() + MEDIA_GRACE_MS };
    await repository.insert(record);
    if (size >= MEDIA_PART_SIZE) {
      const uploadId = await backend.createMultipart(record);
      try {
        if (!await repository.update(record.key, { uploadId }, ['pending'])) throw new Error('Upload record is unavailable');
      } catch (error) { await backend.abort({ ...record, uploadId }); throw error; }
      return res.json({ key: record.key, uploadId, partSize: MEDIA_PART_SIZE, reused: false });
    }
    res.json({ key: record.key, uploadUrl: await backend.signPut(record), reused: false });
  }));
  app.post('/api/v2/uploads/part', route(true, async (req, res, user, backend) => {
    const record = await ownedPending(req.body?.key, user, req.body?.uploadId);
    const number = req.body?.partNumber;
    if (!record.uploadId || !Number.isInteger(number) || number < 1 || number > Math.ceil(record.size / MEDIA_PART_SIZE)) throw new MediaError('Invalid upload part', 400);
    if (!await repository.update(record.key, { expiresAt: now() + MEDIA_GRACE_MS }, ['pending'])) throw new MediaError('This upload expired. Please upload again.', 410);
    res.json({ uploadUrl: await backend.signPart(record, number) });
  }));
  app.post('/api/v2/uploads/complete', route(true, async (req, res, user, backend) => {
    const { key, size, contentType, sha256, uploadId, parts } = req.body || {};
    const record = await ownedPending(key, user, uploadId);
    if (size !== record.size || contentType !== record.contentType || sha256 !== record.sha256) throw new MediaError('Upload metadata does not match the selected file', 400);
    if (record.uploadId) {
      const expected = Math.ceil(record.size / MEDIA_PART_SIZE);
      if (!Array.isArray(parts) || parts.length !== expected || parts.some((part, index) => !part || part.PartNumber !== index + 1 || typeof part.ETag !== 'string' || !part.ETag || part.ETag.length > 200)) throw new MediaError('Upload all file parts before finishing', 400);
      await backend.complete(record, parts);
    }
    if (!await exists(record, backend)) throw new MediaError('The uploaded file is missing or incomplete. Please upload again.', 410);
    try {
      if (!await repository.update(record.key, { state: 'ready', expiresAt: now() + MEDIA_GRACE_MS }, ['pending'])) throw new MediaError('This upload expired. Please upload again.', 410);
    } catch (error) {
      if ((error as { code?: number }).code !== 11000) throw error;
      // Another matching upload completed while this file was transferring.
      const existing = await repository.findReusable(record.sha256, record.size, record.contentType);
      if (!existing || !await exists(existing, backend) || !await repository.update(existing.key, { expiresAt: now() + MEDIA_GRACE_MS }, ['ready'])) throw new MediaError('Could not reuse the matching attachment. Please try again.', 409);
      try { await backend.delete(record.key); await repository.remove(record.key); } catch { /* The unused duplicate remains eligible for garbage collection. */ }
      return res.json({ url: `r2://${existing.key}`, reused: true });
    }
    res.json({ url: `r2://${record.key}` });
  }));
  app.post('/api/v2/uploads/abort', route(true, async (req, res, user, backend) => {
    const record = await ownedPending(req.body?.key, user, req.body?.uploadId);
    await backend.abort(record); await backend.delete(record.key); await repository.remove(record.key);
    res.json({ success: true });
  }));
  app.get('/api/v2/uploads/read', route(false, async (req, res, _user, backend) => {
    const key = req.query.key;
    if (!isMediaKey(key)) throw new MediaError('Invalid media reference', 400);
    const record = await repository.get(key);
    if (!record || record.state !== 'ready' || !await exists(record, backend)) {
      if (record?.state === 'ready') await repository.update(key, { state: 'missing' }, ['ready']);
      throw new MediaError('This attachment is no longer available.', 404);
    }
    res.setHeader('Cache-Control', 'no-store'); res.json({ url: await backend.signGet(key) });
  }));
  return {
    cleanup,
    stopCleanup: () => { if (interval) clearInterval(interval); },
    async claimAttachments(attachments: Attachment[]): Promise<string | null> {
      const keys = [...new Set(attachments.filter((attachment) => attachment.url.startsWith('r2://')).map((attachment) => attachment.url.slice(5)))];
      if (!keys.length) return null;
      const backend = getStorage();
      if (!backend) return 'Media storage is not configured.';
      try {
        for (const key of keys) {
          const record = isMediaKey(key) ? await repository.get(key) : null;
          if (!record || record.state !== 'ready' || (record.expiresAt <= now() && !await repository.referenced(key))) return 'An attachment has expired or is no longer available. Please upload it again.';
          // Extend the lease before inspecting or writing posts; cleanup can only
          // claim expired records, and a cleanup claim prevents this ready update.
          if (!await repository.update(key, { expiresAt: now() + MEDIA_GRACE_MS }, ['ready'])) return 'An attachment is no longer available. Please upload it again.';
          if (!await exists(record, backend)) { await repository.update(key, { state: 'missing' }, ['ready']); return 'An attachment is missing from storage. Please upload it again.'; }
        }
        return null;
      } catch { return 'Media storage is temporarily unavailable. Please try again.'; }
    },
  };
}
