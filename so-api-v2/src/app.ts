import { registerReceiptRoutes } from './receipt-routes.js';
import { isAttachmentUrl, registerMediaRoutes } from './media-routes.js';
import { randomBytes } from 'node:crypto';
import express, { type Request, type Response } from 'express';
import mongoose from 'mongoose';
import { createDemoStore } from './demo-data.js';
import { createAuthToken, hashPassword, verifyAuthToken, verifyPassword } from './auth.js';
import { EventModel, NotificationModel, PostModel, PushTokenModel, UserModel } from './db.js';
import { publicEvent, registerAdminRoutes } from './admin-routes.js';
import { createMcpAuthStore } from './mcp-auth.js';
import { registerMcpOAuthRoutes } from './mcp-oauth.js';
import { registerMcpRoutes } from './mcp-routes.js';
import { isActiveAccount, normalizeAccountStatus, type Attachment, type DemoStore, type Event, type Notification, type Post, type User } from './types.js';

const hexId = () => randomBytes(4).toString('hex');
const clean = (value: unknown) => typeof value === 'string' ? value.trim() : '';
const isIso = (value: unknown): value is string => typeof value === 'string'
  && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(value)
  && !Number.isNaN(Date.parse(value));

function sanitizeUser(user: User): Omit<User, 'passwordHash'> {
  const { passwordHash: _, ...safe } = user;
  return { ...safe, status: normalizeAccountStatus(user.status) };
}
function directoryUser(target: User, viewer: User) {
  if (viewer.role !== 'admin') return { id: target.id, username: target.username, displayName: target.displayName };
  const { pfp: _profileImage, ...directory } = sanitizeUser(target);
  return directory;
}

export function createApp(store: DemoStore = createDemoStore(), options: { requireMongo?: boolean; disableMediaCleanup?: boolean } = {}) {
  const isMongoActive = () => mongoose.connection.readyState === 1;
  const demoPushTokens = new Map<string, { userId: string; platform: 'ios' | 'android' }>();

  async function findUserById(id: string): Promise<User | null> {
    if (isMongoActive()) {
      const doc = await UserModel.findOne({ id }).lean();
      return (doc as unknown as User) || null;
    }
    return store.users.find((u) => u.id === id) || null;
  }

  async function findUserByEmail(identifier: string): Promise<User | null> {
    const key = clean(identifier).toLowerCase();
    if (!key) return null;
    if (isMongoActive()) {
      const doc = await UserModel.findOne({ $or: [{ email: key }, { username: key }] }).lean();
      return (doc as unknown as User) || null;
    }
    return store.users.find((u) => u.email === key || u.username === key) || null;
  }

  async function hiddenEventUserIds(viewer: User, events: Event[] = []): Promise<Set<string>> {
    if (viewer.role === 'admin') return new Set();
    const [approved, unapproved] = isMongoActive()
      ? await Promise.all([
        UserModel.find({ status: { $in: ['active', 'approved'] } }).select('id').lean() as unknown as Promise<Pick<User, 'id'>[]>,
        UserModel.find({ status: { $nin: ['active', 'approved'] } }).select('id').lean() as unknown as Promise<Pick<User, 'id'>[]>,
      ])
      : [store.users.filter((item) => isActiveAccount(item.status)), store.users.filter((item) => !isActiveAccount(item.status))];
    const approvedIds = new Set(approved.map((item) => item.id));
    const hiddenIds = new Set(unapproved.map((item) => item.id));
    for (const event of events) {
      for (const id of [...event.goingUserIds, ...event.noUserIds]) {
        if (/^[a-f0-9]{8}$/i.test(id) && !approvedIds.has(id)) hiddenIds.add(id);
      }
    }
    return hiddenIds;
  }

  async function resolveViewer(req: Request): Promise<User | null> {
    const authHeader = req.header('authorization');
    if (authHeader !== undefined) {
      if (!authHeader.toLowerCase().startsWith('bearer ')) return null;
      const token = authHeader.slice(7).trim();
      if (!token) return null;
      const payload = await verifyAuthToken(token);
      if (payload?.sub) {
        const user = await findUserById(payload.sub);
        if (user) return user;
      }
      return null;
    }

    // Explicit local prototype opt-in only. Never use a caller-controlled ID as production authentication.
    if (process.env.NODE_ENV !== 'production' && process.env.SO_V2_ALLOW_DEMO_AUTH === 'true') {
      const demoId = req.header('x-demo-user-id');
      if (demoId) return await findUserById(demoId);
    }
    return null;
  }

  async function requireApproved(req: Request, res: Response): Promise<User | null> {
    const user = await resolveViewer(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required' });
      return null;
    }
    if (!isActiveAccount(user.status)) {
      res.status(403).json({ error: 'Active team membership required' });
      return null;
    }
    return user;
  }

  async function requireAdmin(req: Request, res: Response): Promise<User | null> {
    const user = await requireApproved(req, res);
    if (!user) return null;
    if (user.role !== 'admin') {
      res.status(403).json({ error: 'Admin role required' });
      return null;
    }
    return user;
  }

  async function mentions(body: string) {
    const mentionEveryone = /(^|\s)@everyone\b/i.test(body);
    const usernames = [...body.matchAll(/(?:^|[^a-zA-Z0-9_])@([a-zA-Z0-9_]+)/g)].map((match) => match[1]?.toLowerCase());
    let users: User[] = [];
    if (isMongoActive()) {
      users = (await UserModel.find({}).lean()) as unknown as User[];
    } else {
      users = store.users;
    }
    const mentionedUserIds = users.filter((user) => usernames.includes(user.username.toLowerCase())).map((user) => user.id);
    return { mentionEveryone, mentionedUserIds };
  }

  async function notifyForPost(post: Post, author: User) {
    let approved: User[] = [];
    if (isMongoActive()) {
      approved = (await UserModel.find({ status: { $in: ['active', 'approved'] }, id: { $ne: author.id } }).lean()) as unknown as User[];
    } else {
      approved = store.users.filter((user) => isActiveAccount(user.status) && user.id !== author.id);
    }

    const createdNotifications: Notification[] = [];
    for (const user of approved) {
      const isMentioned = post.mentionEveryone || post.mentionedUserIds.includes(user.id);
      const notification: Notification = {
        id: hexId(),
        userId: user.id,
        type: isMentioned ? 'mention' : post.type,
        priority: isMentioned ? 'high' : 'normal',
        title: isMentioned ? `${author.displayName} mentioned you` : post.type === 'event' ? `New event: ${post.title}` : post.title,
        body: post.description || post.body.slice(0, 140),
        createdAt: post.createdAt,
        readAt: null,
        postId: post.id,
      };
      createdNotifications.push(notification);
      if (!isMongoActive()) {
        store.notifications.unshift(notification);
      }
    }

    if (isMongoActive() && createdNotifications.length > 0) {
      await NotificationModel.insertMany(createdNotifications);
    }
    const notificationByUser = new Map(createdNotifications.map((item) => [item.userId, item]));
    const tokens = isMongoActive()
      ? await PushTokenModel.find({ userId: { $in: approved.map((item) => item.id) } }).lean()
      : [...demoPushTokens.entries()].filter(([, item]) => notificationByUser.has(item.userId)).map(([token, item]) => ({ token, userId: item.userId }));
    const messages = tokens.flatMap((entry: any) => {
      const notification = notificationByUser.get(entry.userId);
      return notification ? [{ to: entry.token, title: notification.title, body: notification.body,
        priority: notification.priority === 'high' ? 'high' : 'default', channelId: 'default',
        data: { url: `/post/${post.id}`, postId: post.id, notificationId: notification.id, priority: notification.priority } }] : [];
    });
    await sendExpoPush(messages);
  }

  async function sendExpoPush(messages: any[]) {
    for (let offset = 0; offset < messages.length; offset += 100) {
      const batch = messages.slice(offset, offset + 100);
      try {
        const response = await fetch('https://exp.host/--/api/v2/push/send', { method: 'POST', headers: { accept: 'application/json', 'content-type': 'application/json' }, body: JSON.stringify(batch) });
        if (!response.ok) throw new Error(`Expo push returned ${response.status}`);
        const result = await response.json() as { data?: { status?: string; details?: { error?: string } }[] };
        const invalid = (result.data || []).flatMap((ticket, index) => ticket.status === 'error' && ticket.details?.error === 'DeviceNotRegistered' ? [batch[index]?.to] : []).filter((token): token is string => typeof token === 'string');
        if (invalid.length && isMongoActive()) await PushTokenModel.deleteMany({ token: { $in: invalid } });
        else if (invalid.length) for (const token of invalid) demoPushTokens.delete(token);
      } catch (error) {
        console.warn('[so-api-v2] Push delivery failed:', error instanceof Error ? error.message : error);
      }
    }
  }

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));
  app.use((req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization, x-demo-user-id, Mcp-Session-Id, MCP-Protocol-Version');
    res.header('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });
  // The prototype store is useful in tests, but a live API must never silently
  // switch to temporary memory data after MongoDB disconnects.
  if (options.requireMongo) {
    const requireDb = (_req: Request, res: Response, next: () => void) => {
      if (!isMongoActive()) return res.status(503).json({ error: "Can't reach server" });
      next();
    };
    app.use('/api/v2', requireDb);
    app.use('/mcp', requireDb);
    app.use('/oauth', requireDb);
  }

  const media = registerMediaRoutes(app, { requireAdmin, requireApproved, store }, { disableCleanup: options.disableMediaCleanup });
  registerReceiptRoutes(app, { requireAdmin, requireApproved });

  app.get('/health', (_req, res) => {
    const mongo = isMongoActive();
    res.status(mongo ? 200 : 503).json({ ok: mongo, mode: mongo ? 'mongodb' : 'unavailable', ...(!mongo ? { error: "Can't reach server" } : {}) });
  });

  // ==========================================
  // AUTHENTICATION & ONBOARDING ENDPOINTS
  // ==========================================

  app.post('/api/v2/auth/register', async (req, res) => {
    const email = clean(req.body?.email).toLowerCase();
    const password = req.body?.password;
    const fullName = clean(req.body?.fullName || req.body?.name);
    const gender = clean(req.body?.gender);
    const birthdate = clean(req.body?.birthdate || req.body?.dateOfBirth);
    let username = clean(req.body?.username).toLowerCase();
    let displayName = clean(req.body?.displayName) || fullName;

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'A valid email is required' });
    }
    if (typeof password !== 'string' || password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }
    if (!fullName) {
      return res.status(400).json({ error: 'Full name is required' });
    }
    if (!gender) {
      return res.status(400).json({ error: 'Gender is required' });
    }
    if (!birthdate) {
      return res.status(400).json({ error: 'Date of birth is required' });
    }
    if (username && !/^[a-z0-9_]{3,24}$/.test(username)) {
      return res.status(400).json({ error: 'Username must be 3–24 characters using letters, numbers, or underscores' });
    }

    if (!username) {
      const emailBase = (email.split('@')[0] || '').replace(/[^a-z0-9_]/g, '');
      username = emailBase.length >= 3 ? emailBase : `user_${hexId().slice(0, 4)}`;
    }

    // Check email & username collisions
    if (isMongoActive()) {
      const existing = await UserModel.findOne({ $or: [{ email }, { username }] });
      if (existing) {
        return res.status(409).json({ error: 'An account with that email or username already exists' });
      }
    } else {
      const existing = store.users.find((u) => u.email === email || u.username === username);
      if (existing) {
        return res.status(409).json({ error: 'An account with that email or username already exists' });
      }
    }

    const timestamp = new Date().toISOString();
    const newUser: User = {
      id: hexId(),
      email,
      passwordHash: hashPassword(password),
      username,
      displayName,
      fullName,
      description: '',
      birthdate,
      gender,
      phone: null,
      pfp: null,
      creationTime: timestamp,
      lastActiveTime: timestamp,
      role: 'member',
      status: 'inactive',
    };

    if (isMongoActive()) {
      await UserModel.create(newUser);
    } else {
      store.users.push(newUser);
    }

    const token = await createAuthToken(newUser);
    return res.status(201).json({ user: sanitizeUser(newUser), token });
  });

  app.post('/api/v2/auth/login', async (req, res) => {
    const identifier = clean(req.body?.email || req.body?.identifier || req.body?.username).toLowerCase();
    const password = req.body?.password;

    if (!identifier || typeof password !== 'string') {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    let user: User | null = null;
    if (isMongoActive()) {
      user = (await UserModel.findOne({
        $or: [{ email: identifier }, { username: identifier }],
      }).lean()) as unknown as User | null;
    } else {
      user = store.users.find((u) => u.email === identifier || u.username === identifier) || null;
    }

    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const isValid = !!user.passwordHash && verifyPassword(password, user.passwordHash);

    if (!isValid) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const timestamp = new Date().toISOString();
    if (isMongoActive()) {
      await UserModel.updateOne({ id: user.id }, { lastActiveTime: timestamp });
    } else {
      user.lastActiveTime = timestamp;
    }

    const token = await createAuthToken(user);
    return res.json({ user: sanitizeUser(user), token });
  });

  app.get('/api/v2/auth/me', async (req, res) => {
    const user = await resolveViewer(req);
    if (!user) {
      return res.status(401).json({ error: 'Not authenticated' });
    }
    return res.json({ user: sanitizeUser(user) });
  });

  app.get('/api/v2/users/:id/profile', async (req, res) => {
    const viewer = await requireApproved(req, res);
    if (!viewer) return;
    const target = await findUserById(req.params.id);
    if (!target || (!isActiveAccount(target.status) && viewer.role !== 'admin')) return res.status(404).json({ error: 'User not found' });
    return res.json({ user: { id: target.id, username: target.username, displayName: target.displayName, description: target.description || '', pfp: target.pfp || null } });
  });

  app.patch('/api/v2/users/me', async (req, res) => {
    const user = await requireApproved(req, res);
    if (!user) return;
    const allowed = ['displayName', 'fullName', 'description', 'birthdate', 'gender', 'phone', 'pfp'] as const;
    const patch: Partial<User> = {};
    for (const key of allowed) {
      if (!Object.hasOwn(req.body || {}, key)) continue;
      const value = req.body[key];
      if (value !== null && typeof value !== 'string') return res.status(400).json({ error: `Invalid ${key}` });
      if (key === 'pfp' && typeof value === 'string' && value.length > 850_000) return res.status(413).json({ error: 'Profile photo is too large' });
      if (key === 'pfp' && typeof value === 'string' && value && !/^https?:\/\//i.test(value) && !/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(value)) return res.status(400).json({ error: 'Profile photo must be an HTTPS URL or a supported image' });
      if (key === 'birthdate' && typeof value === 'string' && value && !/^\d{4}-\d{2}-\d{2}$/.test(value)) return res.status(400).json({ error: 'Birthdate must use YYYY-MM-DD' });
      if (['displayName', 'fullName'].includes(key) && (typeof value !== 'string' || !value.trim())) return res.status(400).json({ error: `${key} cannot be empty` });
      patch[key] = typeof value === 'string' && key !== 'pfp' ? value.trim() as never : value as never;
    }
    if (!Object.keys(patch).length) return res.status(400).json({ error: 'No profile fields provided' });
    const updated = isMongoActive()
      ? await UserModel.findOneAndUpdate({ id: user.id }, { $set: patch }, { returnDocument: 'after', runValidators: true }).lean() as User
      : Object.assign(user, patch);
    return res.json({ user: sanitizeUser(updated) });
  });

  // ==========================================
  // CORE APP DATA ENDPOINTS
  // ==========================================

  app.get('/api/v2/bootstrap', async (req, res) => {
    const user = await requireApproved(req, res);
    if (!user) return;

    if (isMongoActive()) {
      const [allApprovedUsers, allPosts, allEvents, userNotifications] = await Promise.all([
        UserModel.find({ status: { $in: ['active', 'approved'] } }).lean(),
        PostModel.find({}).sort({ createdAt: -1 }).lean(),
        EventModel.find(user.role === 'admin' ? {} : { status: 'published' }).sort({ startsAt: 1 }).lean(),
        NotificationModel.find({ userId: user.id }).sort({ createdAt: -1 }).lean(),
      ]);
      const hiddenIds = await hiddenEventUserIds(user, allEvents as Event[]);

      return res.json({
        currentUser: sanitizeUser(user),
        users: (allApprovedUsers as unknown as User[]).map((target) => directoryUser(target, user)),
        posts: allPosts,
        events: (allEvents as Event[]).map((event) => publicEvent(event, hiddenIds)),
        notifications: userNotifications,
      });
    }

    const visibleEvents = store.events.filter((event) => user.role === 'admin' || event.status === 'published');
    const hiddenIds = await hiddenEventUserIds(user, visibleEvents);
    return res.json({
      currentUser: sanitizeUser(user),
      users: store.users.filter((item) => isActiveAccount(item.status)).map((target) => directoryUser(target, user)),
      posts: [...store.posts].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      events: visibleEvents.sort((a, b) => a.startsAt.localeCompare(b.startsAt)).map((event) => publicEvent(event, hiddenIds)),
      notifications: store.notifications.filter((item) => item.userId === user.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    });
  });

  app.get('/api/v2/posts', async (req, res) => {
    if (!await requireApproved(req, res)) return;
    if (isMongoActive()) {
      const posts = await PostModel.find({}).sort({ createdAt: -1 }).lean();
      return res.json({ posts });
    }
    res.json({ posts: [...store.posts].sort((a, b) => b.createdAt.localeCompare(a.createdAt)) });
  });

  app.get('/api/v2/posts/:id', async (req, res) => {
    if (!await requireApproved(req, res)) return;
    const post = isMongoActive()
      ? await PostModel.findOne({ id: req.params.id }).lean()
      : store.posts.find((item) => item.id === req.params.id);
    return post ? res.json({ post }) : res.status(404).json({ error: 'Post not found' });
  });

  app.delete('/api/v2/posts/:id', async (req, res) => {
    if (!await requireAdmin(req, res)) return;
    if (isMongoActive()) {
      const result = await PostModel.deleteOne({ id: req.params.id });
      if (!result.deletedCount) return res.status(404).json({ error: 'Post not found' });
      await NotificationModel.deleteMany({ postId: req.params.id });
    } else {
      const index = store.posts.findIndex((post) => post.id === req.params.id);
      if (index < 0) return res.status(404).json({ error: 'Post not found' });
      store.posts.splice(index, 1);
      store.notifications = store.notifications.filter((item) => item.postId !== req.params.id);
    }
    return res.json({ success: true });
  });

  app.patch('/api/v2/posts/:id', async (req, res) => {
    const editor = await requireAdmin(req, res);
    if (!editor) return;
    const postId = req.params.id;
    const current = isMongoActive()
      ? await PostModel.findOne({ id: postId }).lean() as Post | null
      : store.posts.find((item) => item.id === postId) || null;
    if (!current) return res.status(404).json({ error: 'Post not found' });
    const patch: Partial<Post> = {};
    for (const key of ['title', 'description', 'body'] as const) {
      if (Object.hasOwn(req.body || {}, key)) {
        if (typeof req.body[key] !== 'string' || (key !== 'description' && !req.body[key].trim())) {
          return res.status(400).json({ error: `Invalid post ${key}` });
        }
        patch[key] = key === 'title' || key === 'description' ? req.body[key].trim() : req.body[key];
      }
    }
    if (Object.hasOwn(req.body || {}, 'attachments')) {
      if (!Array.isArray(req.body.attachments) || req.body.attachments.length > 20
        || req.body.attachments.some((item: unknown) => !item || typeof item !== 'object'
          || !['link', 'image', 'video'].includes((item as Attachment).type)
          || !isAttachmentUrl((item as Attachment).url))) {
        return res.status(400).json({ error: 'Invalid post attachments' });
      }
      patch.attachments = req.body.attachments as Attachment[];
    }
    if (!Object.keys(patch).length) return res.status(400).json({ error: 'No editable post fields provided' });
    if (patch.attachments) {
      const mediaError = await media.claimAttachments(patch.attachments);
      if (mediaError) return res.status(400).json({ error: mediaError });
    }
    const nextText = `${patch.description ?? current.description} ${patch.body ?? current.body}`;
    const mentionData = await mentions(nextText);
    const editedAt = new Date().toISOString();
    const update = { ...patch, ...mentionData, editedAt, editedBy: editor.id, editedByUsername: editor.username };
    const post = isMongoActive()
      ? await PostModel.findOneAndUpdate({ id: postId }, { $set: update }, { returnDocument: 'after' }).lean() as Post
      : Object.assign(current, update);
    return res.json({ post });
  });

  app.get('/api/v2/events', async (req, res) => {
    const user = await requireApproved(req, res);
    if (!user) return;
    if (isMongoActive()) {
      const events = await EventModel.find(user.role === 'admin' ? {} : { status: 'published' }).sort({ startsAt: 1 }).lean();
      const hiddenIds = await hiddenEventUserIds(user, events as Event[]);
      return res.json({ events: (events as Event[]).map((event) => publicEvent(event, hiddenIds)) });
    }
    const events = store.events.filter((event) => user.role === 'admin' || event.status === 'published').sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    const hiddenIds = await hiddenEventUserIds(user, events);
    res.json({ events: events.map((event) => publicEvent(event, hiddenIds)) });
  });

  app.get('/api/v2/notifications', async (req, res) => {
    const user = await requireApproved(req, res);
    if (!user) return;
    if (isMongoActive()) {
      const notifications = await NotificationModel.find({ userId: user.id }).sort({ createdAt: -1 }).lean();
      return res.json({ notifications });
    }
    res.json({ notifications: store.notifications.filter((item) => item.userId === user.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)) });
  });

  app.post('/api/v2/push-tokens', async (req, res) => {
    const user = await requireApproved(req, res);
    if (!user) return;
    const token = clean(req.body?.token);
    const platform = req.body?.platform;
    if (!/^Expo(?:nent)?PushToken\[[^\]]+\]$/.test(token) || !['ios', 'android'].includes(platform)) return res.status(400).json({ error: 'Valid Expo push token and platform required' });
    const updatedAt = new Date().toISOString();
    if (isMongoActive()) await PushTokenModel.updateOne({ token }, { $set: { token, userId: user.id, platform, updatedAt } }, { upsert: true });
    else demoPushTokens.set(token, { userId: user.id, platform });
    return res.json({ success: true });
  });

  app.delete('/api/v2/push-tokens', async (req, res) => {
    const user = await requireApproved(req, res);
    if (!user) return;
    const token = clean(req.body?.token);
    if (isMongoActive()) await PushTokenModel.deleteOne({ userId: user.id, token });
    else if (demoPushTokens.get(token)?.userId === user.id) demoPushTokens.delete(token);
    return res.json({ success: true });
  });

  app.patch('/api/v2/notifications/:id/read', async (req, res) => {
    const user = await requireApproved(req, res);
    if (!user) return;
    const readTimestamp = new Date().toISOString();

    if (isMongoActive()) {
      const updated = await NotificationModel.findOneAndUpdate(
        { id: req.params.id, userId: user.id },
        { readAt: readTimestamp },
        { returnDocument: 'after' }
      ).lean();
      if (!updated) return res.status(404).json({ error: 'Notification not found' });
      return res.json({ notification: updated });
    }

    const notification = store.notifications.find((item) => item.id === req.params.id && item.userId === user.id);
    if (!notification) return res.status(404).json({ error: 'Notification not found' });
    notification.readAt = readTimestamp;
    return res.json({ notification });
  });

  const adminRoutes = registerAdminRoutes(app, { store, isMongoActive, requireApproved, requireAdmin });
  const mcpAuth = createMcpAuthStore(isMongoActive);
  registerMcpOAuthRoutes(app, { mcpAuth, findUserByEmail, findUserById });
  registerMcpRoutes(app, { mcpAuth, adminDomain: adminRoutes, findUserById, requireAdmin });

  app.post('/api/v2/events/:id/rsvp', async (req, res) => {
    const user = await requireApproved(req, res);
    if (!user) return;

    const response = req.body?.response;
    if (response !== 'going' && response !== 'no') return res.status(400).json({ error: 'response must be going or no' });

    if (isMongoActive()) {
      const event = await EventModel.findOne(user.role === 'admin' ? { id: req.params.id } : { id: req.params.id, status: 'published' });
      if (!event) return res.status(404).json({ error: 'Event not found' });


      event.goingUserIds = event.goingUserIds.filter((id) => id !== user.id);
      event.noUserIds = event.noUserIds.filter((id) => id !== user.id);
      if (response === 'going') event.goingUserIds.push(user.id);
      else event.noUserIds.push(user.id);

      await event.save();
      await adminRoutes.syncRsvp(event as Event);
      return res.json({ event: publicEvent(event as Event, await hiddenEventUserIds(user, [event as Event])) });
    }

    const event = store.events.find((item) => item.id === req.params.id && (user.role === 'admin' || item.status === 'published'));
    if (!event) return res.status(404).json({ error: 'Event not found' });

    event.goingUserIds = event.goingUserIds.filter((id) => id !== user.id);
    event.noUserIds = event.noUserIds.filter((id) => id !== user.id);
    if (response === 'going') event.goingUserIds.push(user.id);
    else event.noUserIds.push(user.id);
    await adminRoutes.syncRsvp(event);
    return res.json({ event: publicEvent(event, await hiddenEventUserIds(user, [event])) });
  });

  const handleReNotifyEvent = async (req: Request, res: Response) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;

    let event: Event | null = null;
    if (isMongoActive()) {
      event = (await EventModel.findOne({ id: req.params.id }).lean()) as Event | null;
    } else {
      event = store.events.find((item) => item.id === req.params.id) || null;
    }
    if (!event) return res.status(404).json({ error: 'Event not found' });

    const starts = new Date(event.startsAt);
    const hasValidStarts = !Number.isNaN(starts.getTime());
    const dateStr = hasValidStarts
      ? starts.toLocaleDateString('en-CA', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'America/Toronto' })
      : '';
    const timeStr = hasValidStarts
      ? starts.toLocaleTimeString('en-CA', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Toronto' })
      : '';
    const locationStr = event.location ? ` · ${event.location}` : '';
    const whenStr = dateStr && timeStr ? ` (${dateStr} at ${timeStr}${locationStr})` : locationStr ? ` (${event.location})` : '';

    const title = clean(req.body?.title) || `Show reminder: ${event.title}`;
    const body = clean(req.body?.body) || `Show reminder: ${event.title}${whenStr}. Please check details and confirm your RSVP.`;

    let post: Post | null = null;
    if (isMongoActive()) {
      post = (await PostModel.findOne({ eventId: event.id }).lean()) as Post | null;
    } else {
      post = store.posts.find((item) => item.eventId === event.id) || null;
    }
    const postId = post?.id || '';

    let approved: User[] = [];
    if (isMongoActive()) {
      approved = (await UserModel.find({ status: { $in: ['active', 'approved'] } }).lean()) as unknown as User[];
    } else {
      approved = store.users.filter((user) => isActiveAccount(user.status));
    }

    const timestamp = new Date().toISOString();
    const createdNotifications: Notification[] = approved.map((user) => ({
      id: hexId(),
      userId: user.id,
      type: 'event',
      priority: 'high',
      title,
      body,
      createdAt: timestamp,
      readAt: null,
      postId,
      eventId: event!.id,
    }));

    if (isMongoActive() && createdNotifications.length > 0) {
      await NotificationModel.insertMany(createdNotifications);
    } else if (!isMongoActive()) {
      for (const notification of createdNotifications) {
        store.notifications.unshift(notification);
      }
    }

    const notificationByUser = new Map(createdNotifications.map((item) => [item.userId, item]));
    const tokens = isMongoActive()
      ? await PushTokenModel.find({ userId: { $in: approved.map((item) => item.id) } }).lean()
      : [...demoPushTokens.entries()].filter(([, item]) => notificationByUser.has(item.userId)).map(([token, item]) => ({ token, userId: item.userId }));

    const messages = tokens.flatMap((entry: any) => {
      const notification = notificationByUser.get(entry.userId);
      return notification ? [{
        to: entry.token,
        title: notification.title,
        body: notification.body,
        priority: 'high',
        channelId: 'default',
        data: {
          url: `/event/${event!.id}`,
          eventId: event!.id,
          postId: postId || undefined,
          notificationId: notification.id,
          priority: notification.priority,
        },
      }] : [];
    });

    await sendExpoPush(messages);

    return res.json({
      success: true,
      notifiedCount: tokens.length,
      inAppCount: createdNotifications.length,
      title,
      body,
    });
  };

  app.post('/api/v2/events/:id/re-notify', handleReNotifyEvent);
  app.post('/api/v2/events/:id/notify', handleReNotifyEvent);

  app.post('/api/v2/users', async (req, res) => {
    if (!await requireAdmin(req, res)) return;
    const username = clean(req.body?.username).toLowerCase();
    const displayName = clean(req.body?.displayName);
    const fullName = clean(req.body?.fullName);
    if (!/^[a-z0-9_]{3,24}$/.test(username) || !displayName || !fullName) {
      return res.status(400).json({ error: 'username, displayName and fullName are required' });
    }

    if (isMongoActive()) {
      const exists = await UserModel.findOne({ username }).lean();
      if (exists) return res.status(409).json({ error: 'Username already exists' });
    } else {
      if (store.users.some((u) => u.username === username)) return res.status(409).json({ error: 'Username already exists' });
    }

    const timestamp = new Date().toISOString();
    const user: User = {
      id: hexId(),
      email: clean(req.body?.email) || `${username}@soaringeagles.ca`,
      passwordHash: hashPassword(randomBytes(32).toString('hex')),
      username,
      displayName,
      fullName,
      description: '',
      birthdate: null,
      gender: null,
      phone: null,
      pfp: null,
      creationTime: timestamp,
      lastActiveTime: timestamp,
      role: 'member',
      status: 'inactive',
    };

    if (isMongoActive()) {
      await UserModel.create(user);
    } else {
      store.users.push(user);
    }
    return res.status(201).json({ user: sanitizeUser(user) });
  });

  // Admin directory and lifecycle controls. Legacy statuses are normalized on output,
  // while old v1 documents remain readable without a database migration.
  app.get('/api/v2/management/users', async (req, res) => {
    if (!await requireAdmin(req, res)) return;
    const users = isMongoActive() ? await UserModel.find({}).sort({ creationTime: -1 }).lean() as unknown as User[] : store.users;
    return res.json({ users: users.map(sanitizeUser) });
  });

  app.patch('/api/v2/management/users/:id', async (req, res) => {
    const administrator = await requireAdmin(req, res);
    if (!administrator) return;
    if (Object.hasOwn(req.body || {}, 'role') || Object.hasOwn(req.body || {}, 'status')) {
      return res.status(400).json({ error: 'Use the separate access settings action to change role or account status' });
    }
    const fields = ['email', 'username', 'displayName', 'fullName', 'description', 'birthdate', 'gender', 'phone', 'pfp'] as const;
    const patch: Partial<User> = {};
    for (const field of fields) {
      if (!Object.hasOwn(req.body || {}, field)) continue;
      let value = req.body[field];
      if (field === 'email') {
        if (typeof value !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())) return res.status(400).json({ error: 'A valid email is required' });
        value = value.trim().toLowerCase();
      } else if (field === 'username') {
        if (typeof value !== 'string' || !/^[a-z0-9_]{3,24}$/i.test(value.trim())) return res.status(400).json({ error: 'Username must be 3–24 characters using letters, numbers, or underscores' });
        value = value.trim().toLowerCase();
      } else if (field === 'pfp' && typeof value === 'string') {
        if (value.length > 850_000) return res.status(413).json({ error: 'Profile photo is too large' });
        if (value && !/^https?:\/\//i.test(value) && !/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(value)) return res.status(400).json({ error: 'Profile photo must be an HTTPS URL or a supported image' });
      } else if (value !== null && typeof value !== 'string') return res.status(400).json({ error: `Invalid ${field}` });
      if (['displayName', 'fullName'].includes(field) && (typeof value !== 'string' || !value.trim())) return res.status(400).json({ error: `${field} cannot be empty` });
      if (field === 'birthdate' && typeof value === 'string' && value && !/^\d{4}-\d{2}-\d{2}$/.test(value)) return res.status(400).json({ error: 'Birthdate must use YYYY-MM-DD' });
      (patch as Record<string, unknown>)[field] = typeof value === 'string' && !['pfp'].includes(field) ? value.trim() : value;
    }
    if (!Object.keys(patch).length) return res.status(400).json({ error: 'No user fields provided' });
    const duplicate = patch.email || patch.username ? (isMongoActive()
      ? await UserModel.findOne({ id: { $ne: req.params.id }, $or: [...(patch.email ? [{ email: patch.email }] : []), ...(patch.username ? [{ username: patch.username }] : [])] }).lean()
      : store.users.find((item) => item.id !== req.params.id && ((patch.email && item.email === patch.email) || (patch.username && item.username === patch.username)))) : null;
    if (duplicate) return res.status(409).json({ error: 'Email or username already exists' });
    const updated = isMongoActive()
      ? await UserModel.findOneAndUpdate({ id: req.params.id }, { $set: patch }, { returnDocument: 'after', runValidators: true }).lean() as unknown as User | null
      : (() => { const existing = store.users.find((item) => item.id === req.params.id); return existing ? Object.assign(existing, patch) : null; })();
    if (!updated || !updated.id) return res.status(404).json({ error: 'User not found' });
    return res.json({ user: sanitizeUser(updated) });
  });

  app.patch('/api/v2/management/users/:id/access', async (req, res) => {
    const administrator = await requireAdmin(req, res);
    if (!administrator) return;
    const { role, status, expectedRole, expectedStatus } = req.body || {};
    if (!['member', 'admin'].includes(role) || !['active', 'inactive', 'suspended', 'approved', 'pending', 'rejected'].includes(status)
      || !['member', 'admin'].includes(expectedRole) || typeof expectedStatus !== 'string') {
      return res.status(400).json({ error: 'Current and new role and status are required' });
    }
    const current = isMongoActive()
      ? await UserModel.findOne({ id: req.params.id }).lean() as unknown as User | null
      : store.users.find((item) => item.id === req.params.id) || null;
    if (!current) return res.status(404).json({ error: 'User not found' });
    if (current.role !== expectedRole || normalizeAccountStatus(current.status) !== normalizeAccountStatus(expectedStatus)) {
      return res.status(409).json({ error: 'Access settings changed. Refresh the user and try again.' });
    }
    if (current.role === 'admin' && role !== 'admin') {
      return res.status(409).json({ error: 'Administrator roles cannot be removed. Suspend the account to restrict access.' });
    }
    if (req.params.id === administrator.id && (role !== current.role || normalizeAccountStatus(status) !== normalizeAccountStatus(current.status))) {
      return res.status(400).json({ error: 'Administrators cannot change their own access settings' });
    }
    const patch = { role, status: normalizeAccountStatus(status) };
    const updated = isMongoActive()
      ? await UserModel.findOneAndUpdate({ id: req.params.id, role: current.role, status: current.status }, { $set: patch }, { returnDocument: 'after', runValidators: true }).lean() as unknown as User | null
      : (() => { Object.assign(current, patch); return current; })();
    if (!updated) return res.status(409).json({ error: 'Access settings changed. Refresh the user and try again.' });
    return res.json({ user: sanitizeUser(updated) });
  });

  app.get('/api/v2/users/pending', async (req, res) => {
    if (!await requireAdmin(req, res)) return;
    if (isMongoActive()) {
      const users = await UserModel.find({ status: { $in: ['inactive', 'pending'] } }).lean();
      return res.json({ users: (users as unknown as User[]).map(sanitizeUser) });
    }
    res.json({ users: store.users.filter((user) => normalizeAccountStatus(user.status) === 'inactive').map(sanitizeUser) });
  });

  app.patch('/api/v2/users/:id/status', async (req, res) => {
    if (!await requireAdmin(req, res)) return;
    const nextStatus = req.body?.status;
    if (!['active', 'inactive', 'suspended', 'approved', 'pending', 'rejected'].includes(nextStatus)) return res.status(400).json({ error: 'Invalid status' });
    const canonicalStatus = normalizeAccountStatus(nextStatus);

    if (isMongoActive()) {
      const user = await UserModel.findOneAndUpdate({ id: req.params.id }, { status: canonicalStatus }, { returnDocument: 'after' }).lean();
      if (!user) return res.status(404).json({ error: 'User not found' });
      return res.json({ user: sanitizeUser(user as unknown as User) });
    }

    const user = store.users.find((item) => item.id === req.params.id);
    if (!user) return res.status(404).json({ error: 'User not found' });
    user.status = canonicalStatus;
    return res.json({ user: sanitizeUser(user) });
  });

  app.post('/api/v2/posts', async (req, res) => {
    const author = await requireAdmin(req, res);
    if (!author) return;
    const type = req.body?.type;
    const title = clean(req.body?.title);
    const description = clean(req.body?.description);
    const body = clean(req.body?.body);
    if ((type !== 'info' && type !== 'event') || !title || !body) return res.status(400).json({ error: 'type, title and body are required' });
    const attachments: Attachment[] = Array.isArray(req.body?.attachments) ? req.body.attachments : [];
    if (attachments.length > 20 || attachments.some((attachment) => !['link', 'image', 'video'].includes(attachment?.type) || typeof attachment.url !== 'string' || !isAttachmentUrl(attachment.url))) {
      return res.status(400).json({ error: 'Invalid attachment' });
    }

    const mediaError = await media.claimAttachments(attachments);
    if (mediaError) return res.status(400).json({ error: mediaError });

    let eventId: string | undefined;
    let createdEvent: Event | undefined;

    if (type === 'event') {
      const existingId = clean(req.body?.eventId);
      if (existingId) {
        const existing = isMongoActive() ? await EventModel.findOne({ id: existingId }).lean() : store.events.find((event) => event.id === existingId);
        if (!existing) return res.status(404).json({ error: 'Event not found' });
        if (existing.status !== 'published') return res.status(409).json({ error: 'Publish event before posting to feed' });
        eventId = existingId;
      } else {
        const input = req.body?.event;
        const startsAt = input?.startsAt;
        const endsAt = input?.endsAt;
        if (!isIso(startsAt) || !isIso(endsAt) || Date.parse(endsAt) <= Date.parse(startsAt)) {
          return res.status(400).json({ error: 'Event requires eventId or ISO8601 startsAt and endsAt' });
        }
        const arrivalLeadMinutes = input?.arrivalLeadMinutes ?? null;
        if (arrivalLeadMinutes !== null && (!Number.isInteger(arrivalLeadMinutes) || arrivalLeadMinutes < 0 || arrivalLeadMinutes > 1440)) return res.status(400).json({ error: 'Arrival lead time must be 0–1440 minutes' });
        createdEvent = {
          id: hexId(), title, description, startsAt, endsAt, arrivalLeadMinutes,
          location: clean(input?.location),
          capacity: Number.isInteger(input?.capacity) && input.capacity > 0 ? input.capacity : null,
          goingUserIds: [], noUserIds: [], status: 'published',
          ...(clean(input?.sourceShowId) ? { sourceShowId: clean(input.sourceShowId) } : {}),
        };
        eventId = createdEvent.id;
        if (isMongoActive()) await EventModel.create(createdEvent);
        else store.events.push(createdEvent);
      }
    }

    const mentionData = await mentions(`${description} ${body}`);
    const post: Post = {
      id: hexId(),
      type,
      title,
      description,
      body,
      createdAt: new Date().toISOString(),
      authorId: author.id,
      eventId,
      attachments,
      ...mentionData,
    };

    if (isMongoActive()) {
      await PostModel.create(post);
    } else {
      store.posts.unshift(post);
    }

    await notifyForPost(post, author);
    return res.status(201).json({ post, ...(createdEvent ? { event: createdEvent } : {}) });
  });

  return app;
}
