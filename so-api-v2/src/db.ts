import mongoose, { Schema } from 'mongoose';
import { createDemoStore } from './demo-data.js';
import { hashPassword } from './auth.js';
import type { Event, Notification, Post, User } from './types.js';

const UserSchema = new Schema<User>({
  id: { type: String, required: true, unique: true, index: true },
  email: { type: String, required: true, unique: true, index: true, lowercase: true, trim: true },
  passwordHash: { type: String, default: null },
  legacyImportId: { type: String },
  username: { type: String, required: true, unique: true, lowercase: true, trim: true },
  displayName: { type: String, required: true, trim: true },
  fullName: { type: String, required: true, trim: true },
  description: { type: String, default: '' },
  birthdate: { type: String, default: null },
  gender: { type: String, default: null },
  phone: { type: String, default: null },
  pfp: { type: String, default: null },
  creationTime: { type: String, required: true },
  lastActiveTime: { type: String, required: true },
  role: { type: String, enum: ['member', 'admin'], default: 'member' },
  status: { type: String, enum: ['inactive', 'active', 'suspended', 'pending', 'approved', 'rejected'], default: 'active' },
}, { timestamps: false, versionKey: false });

// Administrator roles are monotonic: Mongoose query and document updates
// protect existing admins, even if a future profile form accidentally includes role.
UserSchema.pre(['updateOne', 'updateMany', 'findOneAndUpdate', 'replaceOne', 'findOneAndReplace'], async function () {
  const update = this.getUpdate() as Record<string, any> | null;
  const nextRole = update?.role ?? update?.$set?.role;
  if (nextRole !== 'member') return;
  const existing = await this.model.findOne({ $and: [this.getQuery(), { role: 'admin' }] }).select({ role: 1 }).lean();
  if (existing?.role === 'admin') throw new Error('Administrator roles cannot be removed');
});
UserSchema.pre('save', async function () {
  if (this.isNew || !this.isModified('role') || this.role !== 'member') return;
  const model = this.constructor as mongoose.Model<User>;
  const existing = await model.findOne({ _id: this._id }).select({ role: 1 }).lean();
  if (existing?.role === 'admin') throw new Error('Administrator roles cannot be removed');
});

const EventSchema = new Schema<Event>({
  id: { type: String, required: true, unique: true, index: true },
  title: { type: String, required: true },
  description: { type: String, default: '' },
  startsAt: { type: String, required: true, index: true },
  endsAt: { type: String, required: true },
  location: { type: String, default: '' },
  capacity: { type: Number, default: null },
  arrivalLeadMinutes: { type: Number, default: null, min: 0, max: 1440, validate: { validator: (value: number | null) => value === null || Number.isInteger(value), message: 'Arrival lead must be a whole number' } },
  goingUserIds: { type: [String], default: [] },
  noUserIds: { type: [String], default: [] },
  sourceShowId: { type: String },
  status: { type: String, enum: ['published', 'draft'], default: 'published' },
}, { timestamps: false, versionKey: false });

const PostSchema = new Schema<Post>({
  id: { type: String, required: true, unique: true, index: true },
  type: { type: String, enum: ['event', 'info'], required: true },
  title: { type: String, required: true },
  description: { type: String, default: '' },
  body: { type: String, required: true },
  createdAt: { type: String, required: true, index: true },
  authorId: { type: String, required: true, index: true },
  eventId: { type: String },
  attachments: { type: [{ type: { type: String }, url: String, title: String }], default: [] },
  mentionedUserIds: { type: [String], default: [] },
  mentionEveryone: { type: Boolean, default: false },
  editedAt: String, editedBy: String, editedByUsername: String,
}, { timestamps: false, versionKey: false });

const NotificationSchema = new Schema<Notification>({
  id: { type: String, required: true, unique: true, index: true },
  userId: { type: String, required: true, index: true },
  type: { type: String, enum: ['mention', 'event', 'info'], required: true },
  priority: { type: String, enum: ['high', 'normal'], default: 'normal' },
  title: { type: String, required: true },
  body: { type: String, default: '' },
  createdAt: { type: String, required: true, index: true },
  readAt: { type: String, default: null },
  postId: { type: String, default: '' },
  eventId: { type: String, default: '' },
}, { timestamps: false, versionKey: false });

export const UserModel: mongoose.Model<User> =
  (mongoose.models.UserV2 as mongoose.Model<User>) || mongoose.model<User>('UserV2', UserSchema, 'users');
export const EventModel: mongoose.Model<Event> =
  (mongoose.models.EventV2 as mongoose.Model<Event>) || mongoose.model<Event>('EventV2', EventSchema, 'events');
export const PostModel: mongoose.Model<Post> =
  (mongoose.models.PostV2 as mongoose.Model<Post>) || mongoose.model<Post>('PostV2', PostSchema, 'posts');
export const NotificationModel: mongoose.Model<Notification> =
  (mongoose.models.NotificationV2 as mongoose.Model<Notification>) || mongoose.model<Notification>('NotificationV2', NotificationSchema, 'notifications');

const PushTokenSchema = new Schema({
  userId: { type: String, required: true, index: true },
  token: { type: String, required: true, unique: true },
  platform: { type: String, enum: ['ios', 'android'], required: true },
  updatedAt: { type: String, required: true },
}, { timestamps: false, versionKey: false });
export const PushTokenModel = (mongoose.models.PushTokenV2 as mongoose.Model<any>)
  || mongoose.model<any>('PushTokenV2', PushTokenSchema, 'pushTokens');

// V1 calls these documents Event, but V2 keeps the imported copies in `shows` so
// the normalized Hub events can occupy `events`. Preserve every V1 field and
// default while allowing V2 metadata and any imported legacy extension fields.
const ShowSchema = new Schema({
  show: { type: String, required: true },
  clientName: { type: String, default: '' }, companyName: { type: String, default: '' },
  date: { type: Date, required: true }, endDate: { type: Date, default: null }, startTime: { type: String, required: true }, endTime: { type: String, required: true },
  location: { type: String, default: '' }, billingAddress: { type: String, default: '' },
  billingName: { type: String, default: '' }, billingPhone: { type: String, default: '' },
  notes: { type: String, default: '' }, status: { type: String, enum: ['None', 'Planning', 'Confirmed', 'Completed'], default: 'None' },
  salesAssoc: { type: String, default: '' }, clientPhone: { type: String, default: '' },
  clientEmail: { type: String, default: '' }, totalPrice: { type: Number, default: 0 },
  gear: { type: [String], default: [] }, staff: { type: [String], default: [] },
  neededPeople: { type: Number, default: 0 }, eventNumber: Number,
  arrivalLeadMinutes: { type: Number, default: null, min: 0, max: 1440, validate: { validator: (value: number | null) => value === null || Number.isInteger(value), message: 'Arrival lead must be a whole number' } },
  linkedId: { type: String, default: null },
  surcharges: { type: [{ name: String, value: String }], default: [] },
  isPublished: { type: Boolean, default: false }, publishedAt: Date,
  v2EventId: String, v2GoingUserIds: [String], v2NoUserIds: [String],
}, { strict: false, timestamps: true });

export const ShowModel: mongoose.Model<any> =
  (mongoose.models.ShowV2 as mongoose.Model<any>) || mongoose.model<any>('ShowV2', ShowSchema, 'shows');

// The financial and misc collections are read through the MongoDB driver in
// the API to preserve imported BSON exactly. These V2 schemas declare the V1
// contract plus optional V2 fields for any future model-backed operations.
const TransactionSchema = new Schema({
  amount: { type: Number, required: true },
  type: { type: String, enum: ['cash', 'cheque', 'e-transfer', 'credit'], required: true },
  category: { type: String, enum: ['revenue', 'reimbursement'], required: true },
  account: { type: String, enum: ['Bank', 'Member Reimbursements', 'Fees', 'Tips'], required: true },
  intent: { type: String, enum: ['payment', 'tip', 'fee', 'reimbursement'], required: true },
  date: { type: Date, required: true }, notes: { type: String, default: '' },
  receiptUrl: { type: String, default: '' },
  eventId: { type: Schema.Types.ObjectId, ref: 'ShowV2', default: null },
}, { strict: false, timestamps: true, autoIndex: false });
export const TransactionModel = (mongoose.models.TransactionV2 as mongoose.Model<any>)
  || mongoose.model('TransactionV2', TransactionSchema, 'transactions');

const InvoiceSchema = new Schema({
  hash: { type: String, required: true, unique: true },
  // Some imported V1 invoices predate shortHash. New V2 invoices are assigned
  // one and indexed only when v2Generated is true.
  shortHash: String,
  eventId: { type: Schema.Types.ObjectId, ref: 'ShowV2' },
  type: { type: String, enum: ['deposit', 'remaining', 'custom'], required: true },
  snapshot: { type: Schema.Types.Mixed, required: true },
  customLineItems: [{ description: { type: String, required: true }, amount: { type: Number, required: true } }],
  customTotal: Number, v2Generated: Boolean,
}, { strict: false, timestamps: true, autoIndex: false });
export const InvoiceModel = (mongoose.models.InvoiceV2 as mongoose.Model<any>)
  || mongoose.model('InvoiceV2', InvoiceSchema, 'invoices');

const MiscSchema = new Schema({
  _id: { type: String, required: true }, value: Schema.Types.Mixed, seq: Number,
  type: { type: String, enum: ['config', 'counter'], required: true },
}, { _id: false, strict: false, timestamps: true, autoIndex: false });
export const MiscModel = (mongoose.models.MiscV2 as mongoose.Model<any>)
  || mongoose.model('MiscV2', MiscSchema, 'misc');

export function resolveMongoUri(): string {
  if (process.env.V2_MONGODB_URI) return process.env.V2_MONGODB_URI;
  const baseUri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/soaringeagles-v2';
  // If the base URI specifies the v1 'prod' database, reroute to 'v2' so collections never collide
  if (baseUri.includes('/prod?')) {
    return baseUri.replace('/prod?', '/v2?');
  }
  if (baseUri.endsWith('/prod')) {
    return baseUri.slice(0, -5) + '/v2';
  }
  return baseUri;
}

let isConnected = false;

export async function connectMongo(): Promise<boolean> {
  if (isConnected && mongoose.connection.readyState === 1) return true;
  const uri = resolveMongoUri();
  try {
    await mongoose.connect(uri, {
      dbName: 'v2',
      serverSelectionTimeoutMS: 5000,
    });
    isConnected = true;
    console.log(`[so-api-v2] Connected to MongoDB database "v2"`);
    // Legacy invoices may lack shortHash; constrain newly generated v2 links only.
    await mongoose.connection.db!.collection('invoices').createIndex(
      { shortHash: 1 },
      { unique: true, partialFilterExpression: { v2Generated: true } },
    );
    await seedMongoIfEmpty();
    return true;
  } catch (error) {
    console.warn(`[so-api-v2] MongoDB connection failed or timed out: ${(error as Error).message}. API actions will return 503 until the database reconnects.`);
    return false;
  }
}

export async function seedMongoIfEmpty() {
  try {
    const userCount = await UserModel.countDocuments();
    if (userCount > 0) return;

    console.log('[so-api-v2] Seeding initial database records for V2...');
    const demo = createDemoStore();
    const defaultPassword = hashPassword('password123');

    const usersToInsert = demo.users.map((u) => ({
      ...u,
      passwordHash: defaultPassword,
    }));

    await UserModel.insertMany(usersToInsert);
    await EventModel.insertMany(demo.events);
    await PostModel.insertMany(demo.posts);
    await NotificationModel.insertMany(demo.notifications);
    console.log('[so-api-v2] Database seeded successfully.');
  } catch (error) {
    console.error('[so-api-v2] Failed to seed database:', error);
  }
}
