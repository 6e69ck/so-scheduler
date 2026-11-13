import mongoose from 'mongoose';
import { r2UploadCollection } from '../../scripts/r2-config.cjs';
import type { DemoStore } from './types.js';

export type MediaState = 'pending' | 'ready' | 'deleting' | 'missing';
export type MediaRecord = {
  key: string; ownerId: string; sha256: string; contentType: string; size: number;
  state: MediaState; expiresAt: number; createdAt: number; uploadId?: string;
};
export interface MediaRepository {
  get(key: string): Promise<MediaRecord | null>;
  findReusable(sha256: string, size: number, contentType: string): Promise<MediaRecord | null>;
  insert(record: MediaRecord): Promise<void>;
  update(key: string, patch: Partial<MediaRecord>, states?: MediaState[]): Promise<boolean>;
  expired(now: number): Promise<MediaRecord[]>;
  claimExpired(key: string, now: number): Promise<boolean>;
  referenced(key: string): Promise<boolean>;
  remove(key: string): Promise<void>;
}
export function createMediaRepository(store?: Pick<DemoStore, 'posts'>): MediaRepository {
  const memory = new Map<string, MediaRecord>();
  let indexedDatabase: unknown;
  let indexes: Promise<unknown> | undefined;
  const collection = async () => {
    if (mongoose.connection.readyState !== 1) return null;
    const database = mongoose.connection.db!;
    const records = database.collection<MediaRecord>(r2UploadCollection('mediaUploads'));
    if (indexedDatabase !== database) {
      indexedDatabase = database;
      indexes = records.createIndexes([
        { key: { key: 1 }, unique: true },
        { key: { sha256: 1, size: 1, contentType: 1 }, unique: true, partialFilterExpression: { state: 'ready' } },
        { key: { expiresAt: 1, state: 1 } },
      ]);
    }
    try { await indexes; } catch (error) { indexedDatabase = undefined; throw error; }
    return records;
  };
  return {
    async get(key) { const records = await collection(); return records ? await records.findOne({ key }) : memory.get(key) || null; },
    async findReusable(sha256, size, contentType) {
      const records = await collection();
      return records ? await records.findOne({ sha256, size, contentType, state: 'ready' })
        : [...memory.values()].find((item) => item.sha256 === sha256 && item.size === size && item.contentType === contentType && item.state === 'ready') || null;
    },
    async insert(record) { const records = await collection(); if (records) await records.insertOne(record); else memory.set(record.key, { ...record }); },
    async update(key, patch, states) {
      const records = await collection();
      if (records) return !!(await records.updateOne({ key, ...(states ? { state: { $in: states } } : {}) }, { $set: patch })).matchedCount;
      const item = memory.get(key);
      if (!item || (states && !states.includes(item.state))) return false;
      if (patch.state === 'ready' && [...memory.values()].some((other) => other.key !== key && other.state === 'ready' && other.sha256 === item.sha256 && other.size === item.size && other.contentType === item.contentType)) throw Object.assign(new Error('Duplicate ready media fingerprint'), { code: 11000 });
      Object.assign(item, patch); return true;
    },
    async expired(now) {
      const records = await collection();
      return records ? await records.find({ expiresAt: { $lte: now }, state: { $in: ['pending', 'ready', 'missing', 'deleting'] } }).limit(100).toArray()
        : [...memory.values()].filter((item) => item.expiresAt <= now).slice(0, 100);
    },
    async claimExpired(key, now) {
      const records = await collection();
      if (records) return !!(await records.updateOne({ key, expiresAt: { $lte: now }, state: { $in: ['pending', 'ready', 'missing', 'deleting'] } }, { $set: { state: 'deleting', expiresAt: now + 5 * 60_000 } })).modifiedCount;
      const item = memory.get(key); if (!item || item.expiresAt > now) return false;
      item.state = 'deleting'; item.expiresAt = now + 5 * 60_000; return true;
    },
    async referenced(key) {
      return mongoose.connection.readyState === 1 ? !!await mongoose.connection.db!.collection('posts').findOne({ 'attachments.url': `r2://${key}` }, { projection: { _id: 1 } })
        : !!store?.posts.some((post) => post.attachments.some((attachment) => attachment.url === `r2://${key}`));
    },
    async remove(key) { const records = await collection(); if (records) await records.deleteOne({ key }); else memory.delete(key); },
  };
}
