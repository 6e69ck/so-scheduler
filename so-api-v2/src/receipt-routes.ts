import { r2UploadCollection } from '../../scripts/r2-config.cjs';
import { analyzeReceipt, receiptAnalysisConfigured } from './receipt-analysis.js';
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import type { Express, Request, Response } from 'express';
import { storage, type MediaStorage } from './media-routes.js';
import type { User } from './types.js';

export type Receipt = {
  id: string; version: number; userId: string; submittedBy: string; amountCents: number; currency: 'CAD';
  submittedAt: string; transactionDate: string | null; description: string; imageKey: string;
  receiptDate: string; reimbursementId?: string; disapproved?: boolean; updatedAt?: string; updatedBy?: string;
  audit: { at: string; by: string; changes: Record<string, unknown> }[];
};
type Upload = { key: string; ownerId: string; size: number; contentType: string; createdAt: number; expiresAt: number; analysisAttempts?: number; state: 'pending' | 'claiming' | 'attached' | 'deleting' };
const MAX_BYTES = 20 * 1024 ** 2;
const HOUR = 3600_000;
export const receiptCalendarDay = (date = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: process.env.TEAM_TIME_ZONE || 'America/Toronto', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
class ReceiptError extends Error { constructor(message: string, public status = 400) { super(message); } }
export function amountInCents(value: unknown) {
  if (!Number.isSafeInteger(value) || (value as number) < 1 || (value as number) > 100_000_000) throw new ReceiptError('Enter an amount greater than zero, up to $1,000,000.');
  return value as number;
}
export function transactionDate(value: unknown): string | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value) throw new ReceiptError('Choose a valid transaction date.');
  return value;
}
const description = (value: unknown) => { if (typeof value !== 'string' || value.length > 2000) throw new ReceiptError('Description must be at most 2,000 characters.'); return value.trim(); };
export function registerReceiptRoutes(app: Express, guards: {
  requireApproved: (req: Request, res: Response) => Promise<User | null>;
  requireAdmin: (req: Request, res: Response) => Promise<User | null>;
}, getStorage: () => MediaStorage | null = storage, getDatabase = () => mongoose.connection.readyState === 1 ? mongoose.connection.db : undefined) {
  let indexed: unknown;
  async function collections() {
    const db = getDatabase();
    if (!db) throw new ReceiptError("Can't reach server", 503);
    if (indexed !== db) {
      await Promise.all([
        db.collection('receipts').createIndex({ id: 1 }, { unique: true }),
        db.collection('receipts').createIndex({ imageKey: 1 }, { unique: true }),
        db.collection('receipts').createIndex({ userId: 1, submittedAt: -1 }),
        db.collection(r2UploadCollection('receiptUploads')).createIndex({ key: 1 }, { unique: true }),
        db.collection(r2UploadCollection('receiptUploads')).createIndex({ state: 1, expiresAt: 1 }),
      ]); indexed = db;
    }
    return { receipts: db.collection<Receipt>('receipts'), uploads: db.collection<Upload>(r2UploadCollection('receiptUploads')), reimbursements: db.collection('reimbursements'), users: db.collection('users') };
  }
  const route = (admin: boolean, work: (req: Request, res: Response, user: User) => Promise<unknown>) => async (req: Request, res: Response) => {
    const user = await (admin ? guards.requireAdmin : guards.requireApproved)(req, res); if (!user) return;
    res.setHeader('Cache-Control', 'no-store');
    try { await work(req, res, user); }
    catch (error) { if (!res.headersSent) res.status(error instanceof ReceiptError ? error.status : 503).json({ error: error instanceof ReceiptError ? error.message : 'Could not complete this request. Please try again.' }); }
  };
  const backend = () => { const result = getStorage(); if (!result) throw new ReceiptError('Receipt storage is not configured. Ask an administrator to configure R2.', 409); return result; };
  app.get('/api/v2/receipts/config', route(false, async (_req, res) => res.json({ storageConfigured: !!getStorage(), analysisConfigured: receiptAnalysisConfigured(), currency: 'CAD', today: receiptCalendarDay() })));
  app.post('/api/v2/receipts/uploads', route(false, async (req, res, user) => {
    const { size, contentType } = req.body || {};
    if (!Number.isSafeInteger(size) || size < 1 || size > MAX_BYTES || contentType !== 'image/jpeg') throw new ReceiptError('Upload a scanned JPEG receipt up to 20 MB.');
    const service = backend(); const { uploads } = await collections();
    const now = Date.now(); const key = `receipts/${user.id}/${randomUUID()}.jpg`;
    await uploads.insertOne({ key, ownerId: user.id, size, contentType, createdAt: now, expiresAt: now + HOUR, state: 'pending' });
    res.status(201).json({ key, uploadUrl: await service.signPut({ key, ownerId: user.id, size, contentType, sha256: '', state: 'pending', createdAt: now, expiresAt: now + HOUR }) });
  }));
  app.post('/api/v2/receipts/analyze', route(false, async (req, res, user) => {
    if (!receiptAnalysisConfigured()) throw new ReceiptError('Automatic reading is not configured. Enter the details manually.', 409);
    if (req.body?.consent !== true) throw new ReceiptError('Confirm that this image may be sent to the configured analysis service.');
    const { uploads } = await collections(); const key = req.body?.imageKey;
    if (typeof key !== 'string') throw new ReceiptError('Upload a scan first.');
    const upload = await uploads.findOneAndUpdate({ key, ownerId: user.id, state: 'pending', expiresAt: { $gt: Date.now() }, $or: [{ analysisAttempts: { $exists: false } }, { analysisAttempts: { $lt: 3 } }] }, { $inc: { analysisAttempts: 1 } }, { returnDocument: 'after' });
    if (!upload) throw new ReceiptError('This scan is unavailable or has reached its reading limit.', 409);
    const service = backend(); const object = await service.head(key);
    if (object.size !== upload.size || object.contentType !== 'image/jpeg') throw new ReceiptError('Upload the complete scan first.');
    try { res.json({ suggestion: await analyzeReceipt(await service.signGet(key)) }); }
    catch { throw new ReceiptError('Automatic reading could not complete. You can enter the details manually.', 422); }
  }));
  app.post('/api/v2/receipts', route(false, async (req, res, user) => {
    const amountCents = amountInCents(req.body?.amountCents), date = transactionDate(req.body?.transactionDate), text = description(req.body?.description ?? '');
    const { receipts, uploads } = await collections(); const service = backend();
    const key = req.body?.imageKey; if (typeof key !== 'string') throw new ReceiptError('Upload a receipt image first.');
    const existing = await receipts.findOne({ imageKey: key, userId: user.id, submittedBy: user.id }, { projection: { _id: 0 } });
    if (existing) return res.json({ receipt: existing });
    // Atomic lease prevents cleanup and duplicate submissions from claiming this image.
    const upload = await uploads.findOneAndUpdate({ key, ownerId: user.id, state: 'pending', expiresAt: { $gt: Date.now() } }, { $set: { state: 'claiming', expiresAt: Date.now() + HOUR } }, { returnDocument: 'after' });
    if (!upload) throw new ReceiptError('This scan is already submitted or expired. Upload the image again.', 409);
    try {
      const object = await service.head(key);
      if (object.size !== upload.size || object.contentType !== 'image/jpeg') throw new ReceiptError('The image is missing or incomplete. Please upload it again.', 410);
      const submittedAt = new Date().toISOString();
      const receipt: Receipt = { id: randomUUID(), version: 0, userId: user.id, submittedBy: user.id, amountCents, currency: 'CAD', submittedAt, transactionDate: date, receiptDate: date || receiptCalendarDay(new Date(submittedAt)), description: text, imageKey: key, audit: [] };
      await receipts.insertOne(receipt);
      await uploads.updateOne({ key }, { $set: { state: 'attached' } });
      res.status(201).json({ receipt });
    } catch (error) { await uploads.updateOne({ key, state: 'claiming' }, { $set: { state: 'pending' } }); throw error; }
  }));
  app.get('/api/v2/receipts', route(false, async (req, res, user) => {
    const { receipts, users } = await collections(); const admin = user.role === 'admin' && req.query.scope === 'all';
    const filter: Record<string, unknown> = admin ? {} : { userId: user.id };
    if (admin && req.query.userId) { if (!/^[a-f0-9]{8}$/.test(String(req.query.userId))) throw new ReceiptError('Invalid user.'); filter.userId = req.query.userId; }
    if (admin && req.query.showAll !== 'true') filter.disapproved = { $ne: true };
    const start = transactionDate(req.query.start), end = transactionDate(req.query.end);
    if (end && !start) throw new ReceiptError('Choose a start date for the range.');
    if (start) { const until = end || receiptCalendarDay(); if (until < start) throw new ReceiptError('End date must be after the start date.'); filter.receiptDate = { $gte: start, $lte: until }; }
    const direction = req.query.order === 'asc' ? 1 : -1;
    const sort: Record<string, -1 | 1> = req.query.sort === 'amount' ? { amountCents: direction, submittedAt: -1 } : { receiptDate: direction, submittedAt: -1 };
    const items = await receipts.find(filter, { projection: { _id: 0, audit: 0 } }).sort(sort).limit(1000).toArray();
    const owners = await users.find({ id: { $in: [...new Set(items.map((item) => item.userId))] } }, { projection: { _id: 0, id: 1, displayName: 1 } }).toArray();
    res.json({ receipts: items.map((item) => ({ ...item, userDisplayName: owners.find((owner) => owner.id === item.userId)?.displayName || 'Unknown user' })), truncated: items.length === 1000 });
  }));
  app.get('/api/v2/receipts/reimbursements', route(false, async (req, res, user) => {
    const { reimbursements } = await collections();
    const filter = user.role === 'admin' && req.query.scope === 'all' ? {} : { userId: user.id };
    res.json({ reimbursements: await reimbursements.find(filter, { projection: { _id: 0 } }).sort({ paidAt: -1 }).limit(1000).toArray() });
  }));
  app.get('/api/v2/receipts/users', route(true, async (_req, res) => {
    const { receipts, reimbursements, users } = await collections();
    const [grouped, payments] = await Promise.all([
      receipts.aggregate([{ $group: { _id: '$userId', pendingCents: { $sum: { $cond: [{ $or: [{ $eq: ['$disapproved', true] }, { $ne: [{ $ifNull: ['$reimbursementId', null] }, null] }] }, 0, '$amountCents'] } } } }]).toArray(),
      reimbursements.aggregate([{ $group: { _id: '$userId', lastPaidAt: { $max: '$paidAt' }, paidCents: { $sum: '$amountCents' } } }]).toArray(),
    ]);
    const directory = await users.find({ id: { $in: grouped.map((item) => item._id) } }, { projection: { _id: 0, id: 1, displayName: 1, creationTime: 1 } }).toArray();
    res.json({ users: grouped.map((item) => { const member = directory.find((u) => u.id === item._id); const paid = payments.find((p) => p._id === item._id); return { id: item._id, displayName: member?.displayName || 'Unknown user', pendingCents: item.pendingCents, lastReimbursementAt: paid?.lastPaidAt || member?.creationTime || null }; }).sort((a, b) => b.pendingCents - a.pendingCents) });
  }));
  app.get('/api/v2/receipts/:id', route(false, async (req, res, user) => {
    const { receipts, users } = await collections(); const receipt = await receipts.findOne({ id: String(req.params.id), ...(user.role === 'admin' ? {} : { userId: user.id }) }, { projection: { _id: 0, ...(user.role === 'admin' ? {} : { audit: 0 }) } });
    if (!receipt) throw new ReceiptError('Receipt not found.', 404);
    let imageUrl: string | null = null;
    try { const service = backend(); await service.head(receipt.imageKey); imageUrl = await service.signGet(receipt.imageKey); } catch { /* Keep the record readable when its image is missing. */ }
    const owner = await users.findOne({ id: receipt.userId }, { projection: { _id: 0, displayName: 1 } });
    res.json({ receipt: { ...receipt, userDisplayName: owner?.displayName || 'Unknown user' }, imageUrl, imageUnavailable: !imageUrl });
  }));
  app.patch('/api/v2/receipts/:id', route(true, async (req, res, admin) => {
    const { receipts, users } = await collections(); const previous = await receipts.findOne({ id: String(req.params.id) });
    if (!previous) throw new ReceiptError('Receipt not found.', 404);
    if (req.body?.expectedVersion !== previous.version || req.body?.expectedUpdatedAt !== (previous.updatedAt || previous.submittedAt)) throw new ReceiptError('This receipt changed. Reopen it before editing.', 409);
    const changes: Partial<Receipt> = {};
    for (const field of Object.keys(req.body || {})) if (!['amountCents', 'transactionDate', 'description', 'userId', 'disapproved', 'expectedUpdatedAt', 'expectedVersion'].includes(field)) throw new ReceiptError('This field cannot be changed.');
    if (req.body.amountCents !== undefined) changes.amountCents = amountInCents(req.body.amountCents);
    if (Object.hasOwn(req.body, 'transactionDate')) { changes.transactionDate = transactionDate(req.body.transactionDate); changes.receiptDate = changes.transactionDate || receiptCalendarDay(new Date(previous.submittedAt)); }
    if (req.body.description !== undefined) changes.description = description(req.body.description);
    if (req.body.disapproved !== undefined) { if (typeof req.body.disapproved !== 'boolean') throw new ReceiptError('Invalid receipt status.'); changes.disapproved = req.body.disapproved; }
    if (req.body.userId !== undefined) { if (typeof req.body.userId !== 'string' || !await users.findOne({ id: req.body.userId })) throw new ReceiptError('Choose an existing user.'); changes.userId = req.body.userId; }
    const at = new Date().toISOString();
    const receipt = await receipts.findOneAndUpdate({ id: previous.id, version: previous.version }, { $set: { ...changes, updatedAt: at, updatedBy: admin.id }, $inc: { version: 1 }, $push: { audit: { at, by: admin.id, changes: { before: Object.fromEntries(Object.keys(changes).map((key) => [key, previous[key as keyof Receipt]])), after: changes } } } }, { returnDocument: 'after', projection: { _id: 0 } });
    if (!receipt) throw new ReceiptError('This receipt changed. Reopen it before editing.', 409);
    res.json({ receipt });
  }));
  // Never use Mongo TTL for unclaimed files: deleting metadata alone would leak R2 objects.
  let cleaning = false;
  const cleanup = async () => {
    if (cleaning || !getDatabase() || !getStorage()) return;
    cleaning = true;
    try {
      const { uploads, receipts } = await collections(); const service = backend();
      const candidates = await uploads.find({ expiresAt: { $lte: Date.now() }, state: { $in: ['pending', 'claiming', 'deleting'] } }).limit(50).toArray();
      for (const item of candidates) {
        const claimed = await uploads.findOneAndUpdate({ key: item.key, expiresAt: { $lte: Date.now() }, state: item.state }, { $set: { state: 'deleting', expiresAt: Date.now() + HOUR } }); if (!claimed) continue;
        if (await receipts.findOne({ imageKey: item.key })) { await uploads.updateOne({ key: item.key }, { $set: { state: 'attached' } }); continue; }
        try { await service.delete(item.key); await uploads.deleteOne({ key: item.key, state: 'deleting' }); } catch { /* Retry after lease expires. */ }
      }
    } finally { cleaning = false; }
  };
  const timer = setInterval(() => { void cleanup().catch(() => {}); }, 60_000); timer.unref();
  return { cleanup, stopCleanup: () => clearInterval(timer) };
}
