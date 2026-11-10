import { randomBytes } from 'node:crypto';
import express, { type Request, type Response } from 'express';
import mongoose from 'mongoose';
import { createDemoStore } from './demo-data.js';
import { createAuthToken, hashPassword, verifyAuthToken, verifyPassword } from './auth.js';
import { EventModel, NotificationModel, PostModel, UserModel } from './db.js';
import { publicEvent, registerAdminRoutes } from './admin-routes.js';
import type { Attachment, DemoStore, Event, Notification, Post, User } from './types.js';

const hexId = () => randomBytes(4).toString('hex');
const clean = (value: unknown) => typeof value === 'string' ? value.trim() : '';
const isIso = (value: unknown): value is string => typeof value === 'string'
  && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(value)
  && !Number.isNaN(Date.parse(value));

function sanitizeUser(user: User): Omit<User, 'passwordHash'> {
  const { passwordHash: _, ...safe } = user;
  return safe;
}
function directoryUser(target: User, viewer: User) {
  return viewer.role === 'admin'
    ? sanitizeUser(target)
    : { id: target.id, displayName: target.displayName, pfp: target.pfp };
}

export function createApp(store: DemoStore = createDemoStore()) {
  const isMongoActive = () => mongoose.connection.readyState === 1;

  async function findUserById(id: string): Promise<User | null> {
    if (isMongoActive()) {
      const doc = await UserModel.findOne({ id }).lean();
      return (doc as unknown as User) || null;
    }
    return store.users.find((u) => u.id === id) || null;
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
    if (user.status !== 'approved') {
      res.status(403).json({ error: 'Approved membership required' });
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
    const usernames = [...body.matchAll(/(?:^|\s)@([a-zA-Z0-9_]+)/g)].map((match) => match[1]?.toLowerCase());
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
      approved = (await UserModel.find({ status: 'approved', id: { $ne: author.id } }).lean()) as unknown as User[];
    } else {
      approved = store.users.filter((user) => user.status === 'approved' && user.id !== author.id);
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
  }

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));
  app.use((req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization, x-demo-user-id');
    res.header('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });

  app.get('/health', (_req, res) => {
    const mongo = isMongoActive();
    res.json({ ok: true, mode: mongo ? 'mongodb' : 'demo-memory' });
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
      status: 'approved',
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

  // ==========================================
  // CORE APP DATA ENDPOINTS
  // ==========================================

  app.get('/api/v2/bootstrap', async (req, res) => {
    const user = await requireApproved(req, res);
    if (!user) return;

    if (isMongoActive()) {
      const [allApprovedUsers, allPosts, allEvents, userNotifications] = await Promise.all([
        UserModel.find({ status: 'approved' }).lean(),
        PostModel.find({}).sort({ createdAt: -1 }).lean(),
        EventModel.find(user.role === 'admin' ? {} : { status: 'published' }).sort({ startsAt: 1 }).lean(),
        NotificationModel.find({ userId: user.id }).sort({ createdAt: -1 }).lean(),
      ]);

      return res.json({
        currentUser: sanitizeUser(user),
        users: (allApprovedUsers as unknown as User[]).map((target) => directoryUser(target, user)),
        posts: allPosts,
        events: (allEvents as Event[]).map(publicEvent),
        notifications: userNotifications,
      });
    }

    return res.json({
      currentUser: sanitizeUser(user),
      users: store.users.filter((item) => item.status === 'approved').map((target) => directoryUser(target, user)),
      posts: [...store.posts].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      events: store.events.filter((event) => user.role === 'admin' || event.status === 'published').sort((a, b) => a.startsAt.localeCompare(b.startsAt)).map(publicEvent),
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

  app.get('/api/v2/events', async (req, res) => {
    const user = await requireApproved(req, res);
    if (!user) return;
    if (isMongoActive()) {
      const events = await EventModel.find(user.role === 'admin' ? {} : { status: 'published' }).sort({ startsAt: 1 }).lean();
      return res.json({ events: (events as Event[]).map(publicEvent) });
    }
    res.json({ events: store.events.filter((event) => user.role === 'admin' || event.status === 'published').sort((a, b) => a.startsAt.localeCompare(b.startsAt)).map(publicEvent) });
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

  app.patch('/api/v2/notifications/:id/read', async (req, res) => {
    const user = await requireApproved(req, res);
    if (!user) return;
    const readTimestamp = new Date().toISOString();

    if (isMongoActive()) {
      const updated = await NotificationModel.findOneAndUpdate(
        { id: req.params.id, userId: user.id },
        { readAt: readTimestamp },
        { new: true }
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

  app.post('/api/v2/events/:id/rsvp', async (req, res) => {
    const user = await requireApproved(req, res);
    if (!user) return;

    const response = req.body?.response;
    if (response !== 'going' && response !== 'no') return res.status(400).json({ error: 'response must be going or no' });

    if (isMongoActive()) {
      const event = await EventModel.findOne({ id: req.params.id, status: 'published' });
      if (!event) return res.status(404).json({ error: 'Event not found' });

      if (response === 'going' && event.capacity !== null && event.goingUserIds.length >= event.capacity && !event.goingUserIds.includes(user.id)) {
        return res.status(409).json({ error: 'Event is full' });
      }

      event.goingUserIds = event.goingUserIds.filter((id) => id !== user.id);
      event.noUserIds = event.noUserIds.filter((id) => id !== user.id);
      if (response === 'going') event.goingUserIds.push(user.id);
      else event.noUserIds.push(user.id);

      await event.save();
      await adminRoutes.syncRsvp(event as Event);
      return res.json({ event: publicEvent(event as Event) });
    }

    const event = store.events.find((item) => item.id === req.params.id && item.status === 'published');
    if (!event) return res.status(404).json({ error: 'Event not found' });

    if (response === 'going' && event.capacity !== null && event.goingUserIds.length >= event.capacity && !event.goingUserIds.includes(user.id)) {
      return res.status(409).json({ error: 'Event is full' });
    }
    event.goingUserIds = event.goingUserIds.filter((id) => id !== user.id);
    event.noUserIds = event.noUserIds.filter((id) => id !== user.id);
    if (response === 'going') event.goingUserIds.push(user.id);
    else event.noUserIds.push(user.id);
    await adminRoutes.syncRsvp(event);
    return res.json({ event: publicEvent(event) });
  });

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
      status: 'pending',
    };

    if (isMongoActive()) {
      await UserModel.create(user);
    } else {
      store.users.push(user);
    }
    return res.status(201).json({ user: sanitizeUser(user) });
  });

  app.get('/api/v2/users/pending', async (req, res) => {
    if (!await requireAdmin(req, res)) return;
    if (isMongoActive()) {
      const users = await UserModel.find({ status: 'pending' }).lean();
      return res.json({ users: (users as unknown as User[]).map(sanitizeUser) });
    }
    res.json({ users: store.users.filter((user) => user.status === 'pending').map(sanitizeUser) });
  });

  app.patch('/api/v2/users/:id/status', async (req, res) => {
    if (!await requireAdmin(req, res)) return;
    const nextStatus = req.body?.status;
    if (nextStatus !== 'approved' && nextStatus !== 'rejected') return res.status(400).json({ error: 'Invalid status' });

    if (isMongoActive()) {
      const user = await UserModel.findOneAndUpdate({ id: req.params.id }, { status: nextStatus }, { new: true }).lean();
      if (!user) return res.status(404).json({ error: 'User not found' });
      return res.json({ user: sanitizeUser(user as unknown as User) });
    }

    const user = store.users.find((item) => item.id === req.params.id);
    if (!user) return res.status(404).json({ error: 'User not found' });
    user.status = nextStatus;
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
    if (attachments.some((attachment) => !['link', 'image', 'video'].includes(attachment?.type) || typeof attachment.url !== 'string' || !/^https?:\/\//.test(attachment.url))) {
      return res.status(400).json({ error: 'Invalid attachment' });
    }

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
        createdEvent = {
          id: hexId(), title, description, startsAt, endsAt,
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
