import { arrivalLead, arrivalTime, selectActiveShow, validArrivalLead } from './active-show.js';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { INVOICE_VIEW_CSP, renderPublicInvoiceHtml } from './invoice-view.js';
import { randomBytes } from 'node:crypto';
import type { Express, Request, Response } from 'express';
import mongoose, { Types } from 'mongoose';
import { EventModel, NotificationModel, PostModel, ShowModel, UserModel } from './db.js';
import type { DemoStore, Event, User } from './types.js';
import { isActiveAccount } from './types.js';

type Raw = Record<string, any>;
const clean = (value: unknown) => typeof value === 'string' ? value.trim() : '';
const staffKey = (value: unknown) => clean(value).replace(/\s+/g, ' ').toLocaleLowerCase('en-CA');
const mongoId = (id: string) => Types.ObjectId.isValid(id) ? new Types.ObjectId(id) : null;
const iso = (value: unknown) => (typeof value === 'string' || value instanceof Date) && !Number.isNaN(new Date(value).getTime()) ? new Date(value).toISOString() : null;
const hexId = () => randomBytes(4).toString('hex');

export type AdminDomainService = {
  syncRsvp: (event: Event) => Promise<void>;
  listShows: () => Promise<Raw[]>;
  listEvents: () => Promise<Event[]>;
  getShow: (id: string) => Promise<Raw | null>;
  getShowByNumber: (eventNumber: number) => Promise<Raw | null>;
  getEvent: (id: string) => Promise<Event | null>;
  getEventBySourceShowId: (sourceShowId: string) => Promise<Event | null>;
  getChildShows: (parentShowId: string) => Promise<Raw[]>;
  createShow: (input: Raw) => Promise<{ ok: true; show: Raw } | { ok: false; status: number; error: string }>;
  updateShow: (id: string, input: Raw) => Promise<{ ok: true; show: Raw } | { ok: false; status: number; error: string }>;
  deleteShow: (id: string, options?: { deleteLinkedHubEvent?: boolean }) => Promise<{ ok: true } | { ok: false; status: number; error: string }>;
  createEvent: (input: Raw) => Promise<{ ok: true; event: Event } | { ok: false; status: number; error: string }>;
  updateEvent: (id: string, input: Raw) => Promise<{ ok: true; event: Event } | { ok: false; status: number; error: string }>;
  deleteEvent: (id: string) => Promise<{ ok: true } | { ok: false; status: number; error: string }>;
  linkedFinancials: (event: Event) => Promise<{ transactions: Raw[]; invoices: Raw[] }>;
  listInvoices: (eventOrShowId?: string) => Promise<Raw[]>;
  findInvoice: (idOrHash: string) => Promise<Raw | null>;
  createInvoice: (input: Raw) => Promise<{ ok: true; invoice: Raw; publicUrl: string } | { ok: false; status: number; error: string }>;
  deleteInvoice: (idOrHash: string) => Promise<boolean>;
  formatPublicInvoice: (raw: Raw) => ReturnType<typeof computePublicInvoice>;
};

export function publicEvent(event: Event, hiddenUserIds: Set<string> = new Set()): Event {
  const visibleResponses = (ids: string[], group: string) => ids.map((id, index) => hiddenUserIds.has(id) ? `legacy:${group}:${index}` : id);
  return {
    id: event.id, title: event.title, description: event.description,
    startsAt: event.startsAt, endsAt: event.endsAt, location: event.location,
    capacity: event.capacity, arrivalLeadMinutes: event.arrivalLeadMinutes ?? null, goingUserIds: visibleResponses(event.goingUserIds || [], 'going'), noUserIds: visibleResponses(event.noUserIds || [], 'no'),
    ...(event.sourceShowId ? { sourceShowId: event.sourceShowId } : {}), status: event.status,
  };
}

const publicUser = (user: User) => ({ id: user.id, displayName: user.displayName });
const torontoParts = (value: string) => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Toronto', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(value));
  const get = (kind: string) => parts.find((part) => part.type === kind)?.value || '00';
  return { date: `${get('year')}-${get('month')}-${get('day')}`, time: `${get('hour')}:${get('minute')}` };
};
const showTimeToIso = (date: unknown, time: unknown) => {
  const day = iso(date)?.slice(0, 10);
  const clock = clean(time);
  if (!day || !/^\d{2}:\d{2}$/.test(clock)) return null;
  const desired = Date.parse(`${day}T${clock}:00Z`);
  let candidate = desired;
  for (let attempt = 0; attempt < 3; attempt++) {
    const actual = torontoParts(new Date(candidate).toISOString());
    const actualAsUtc = Date.parse(`${actual.date}T${actual.time}:00Z`);
    candidate += desired - actualAsUtc;
  }
  const final = torontoParts(new Date(candidate).toISOString());
  return final.date === day && final.time === clock ? new Date(candidate).toISOString() : null;
};

const showEndToIso = (show: Raw): string | null => {
  const startsAt = showTimeToIso(show.date, show.startTime);
  let endsAt = showTimeToIso(show.endDate ?? show.date, show.endTime);
  if (!startsAt || !endsAt) return null;
  if (!show.endDate && endsAt <= startsAt) endsAt = new Date(Date.parse(endsAt) + 86400000).toISOString();
  return endsAt > startsAt ? endsAt : null;
};

const showFields = [
  'show', 'clientName', 'companyName', 'date', 'endDate', 'startTime', 'endTime', 'arrivalLeadMinutes', 'location',
  'billingAddress', 'billingName', 'billingPhone', 'notes', 'status', 'salesAssoc',
  'clientPhone', 'clientEmail', 'totalPrice', 'gear', 'staff', 'neededPeople',
  'eventNumber', 'linkedId', 'surcharges', 'isPublished', 'publishedAt',
] as const;
const sharedShowFields = [
  'clientName', 'companyName', 'clientPhone', 'clientEmail', 'totalPrice', 'salesAssoc',
  'eventNumber', 'billingAddress', 'billingName', 'billingPhone', 'surcharges',
] as const;
const showPatch = (input: Raw) => {
  const patch: Raw = {};
  for (const field of showFields) if (Object.hasOwn(input, field)) patch[field] = input[field];
  return patch;
};
const validShow = (show: Raw) => !!clean(show.show) && !!iso(show.date)
  && /^\d{2}:\d{2}$/.test(clean(show.startTime)) && /^\d{2}:\d{2}$/.test(clean(show.endTime))
  && !!showTimeToIso(show.date, show.startTime) && !!showEndToIso(show)
  && validArrivalLead(show.arrivalLeadMinutes)
  && ['None', 'Planning', 'Confirmed', 'Completed'].includes(show.status || 'None')
  && (show.gear === undefined || Array.isArray(show.gear))
  && (show.staff === undefined || (Array.isArray(show.staff) && show.staff.every((name: unknown) => !!clean(name))));

export function computePublicInvoice(raw: Raw) {
  const source = raw.snapshot || {};
  const snapshot: Raw = {};
  for (const field of ['show', 'eventNumber', 'date', 'endDate', 'startTime', 'endTime', 'location', 'clientName', 'companyName', 'clientEmail', 'billingName', 'billingAddress', 'billingPhone', 'totalPrice', 'surcharges']) {
    if (source[field] !== undefined) snapshot[field] = source[field];
  }
  const base = Number(source.totalPrice) || 0;
  const surchargeItems = Array.isArray(source.surcharges) ? source.surcharges.map((item: Raw) => {
    const value = clean(item.value);
    const numeric = Number.parseFloat(value) || 0;
    return { description: `${clean(item.name)} Surcharge${value.endsWith('%') ? ` (${value})` : ''}`,
      amount: value.endsWith('%') ? base * numeric / 100 : numeric };
  }) : [];
  const contractTotal = base + surchargeItems.reduce((sum: number, item: Raw) => sum + item.amount, 0);
  const customItems = Array.isArray(raw.customLineItems)
    ? raw.customLineItems.map((item: Raw) => ({ description: clean(item.description), amount: Number(item.amount) || 0 })) : [];
  const lineItems = raw.type === 'custom'
    ? customItems
    : [{ description: 'Agreed Performance Contract Amount', amount: base }, ...surchargeItems];
  const customTotal = Number.isFinite(raw.customTotal) ? Number(raw.customTotal) : null;
  const totalDue = raw.type === 'deposit' ? contractTotal * 0.25
    : raw.type === 'remaining' ? contractTotal * 0.75
    : customTotal || customItems.reduce((sum: number, item: Raw) => sum + item.amount, 0);
  return {
    type: raw.type, shortHash: raw.shortHash || null, snapshot,
    lineItems, contractTotal, totalDue,
    customLineItems: customItems,
    customTotal,
    createdAt: raw.createdAt || null,
  };
}

export function registerAdminRoutes(app: Express, context: {
  store: DemoStore;
  isMongoActive: () => boolean;
  requireApproved: (req: Request, res: Response) => Promise<User | null>;
  requireAdmin: (req: Request, res: Response) => Promise<User | null>;
}): AdminDomainService {
  const { store, isMongoActive, requireApproved, requireAdmin } = context;
  const localShows = new Map<string, Raw>();
  const localTransactions = new Map<string, Raw>();
  const localInvoices = new Map<string, Raw>();
  const allUsers = async (): Promise<User[]> => isMongoActive()
    ? await UserModel.find({}).lean() as User[]
    : store.users;
  const staffAliases = (user: User) => [user.displayName, user.fullName, user.username].map(staffKey).filter(Boolean);
  const resolveStaff = (staff: unknown, users: User[]) => {
    if (!Array.isArray(staff)) return { ids: [] as string[], error: 'staff must be a list of member names' };
    const ids: string[] = [];
    for (const rawName of staff) {
      const name = clean(rawName);
      if (!name) return { ids, error: 'Staff names must be nonempty strings' };
      const matches = users.filter((user) => staffAliases(user).includes(staffKey(name)));
      if (matches.length !== 1) return { ids, error: matches.length ? `Ambiguous staff member: ${name}` : `Unknown staff member: ${name}` };
      const match = matches[0]!;
      if (!ids.includes(match.id)) ids.push(match.id);
    }
    return { ids, error: null };
  };
  const staffForRoster = (goingIds: string[], existingStaff: unknown, users: User[]) => {
    const oldNames = Array.isArray(existingStaff) ? existingStaff.filter((name): name is string => typeof name === 'string') : [];
    return goingIds.map((id) => {
      const user = users.find((item) => item.id === id);
      if (!user) return null;
      return oldNames.find((name) => staffAliases(user).includes(staffKey(name))) || user.fullName || user.displayName || user.username;
    }).filter((name): name is string => !!name);
  };
  const sampleLegacyInvoiceId = new Types.ObjectId();
  localInvoices.set(String(sampleLegacyInvoiceId), {
    _id: sampleLegacyInvoiceId, hash: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb', type: 'remaining',
    snapshot: { show: 'Legacy demo invoice', totalPrice: 100, surcharges: [], notes: 'private legacy note' },
    customLineItems: [], createdAt: new Date('2026-01-01T00:00:00.000Z'),
  });
  const db = () => mongoose.connection.db!;
  const nextShowNumber = async () => {
    if (!isMongoActive()) return Math.max(0, ...[...localShows.values()].map((show) => Number(show.eventNumber) || 0)) + 1;
    const maxShow = await ShowModel.findOne({ eventNumber: { $type: 'number' } }).sort({ eventNumber: -1 }).select('eventNumber').lean() as Raw | null;
    const floor = Number(maxShow?.eventNumber) || 0;
    const counter = await db().collection('misc').findOneAndUpdate(
      { _id: 'eventNumber' as any },
      [{ $set: { seq: { $add: [{ $max: [{ $ifNull: ['$seq', 0] }, { $ifNull: ['$value', 0] }, floor] }, 1] }, type: 'counter' } }],
      { upsert: true, returnDocument: 'after' },
    );
    return Number(counter?.seq) || floor + 1;
  };

  const getEvent = async (id: string): Promise<Event | null> => isMongoActive()
    ? await EventModel.findOne({ id }).lean() as Event | null
    : store.events.find((event) => event.id === id) || null;
  const getShow = async (id: string): Promise<Raw | null> => {
    if (isMongoActive()) {
      const objectId = mongoId(id);
      return objectId ? await ShowModel.findById(objectId).lean() as Raw | null : null;
    }
    return localShows.get(id) || null;
  };
  app.get('/api/v2/active-show', async (req, res) => {
    if (!await requireApproved(req, res)) return;
    const now = new Date();
    const today = torontoParts(now.toISOString()).date;
    const rangeStart = new Date(`${today}T00:00:00Z`);
    rangeStart.setUTCDate(rangeStart.getUTCDate() - 1);
    const rangeEnd = new Date(`${today}T00:00:00Z`);
    rangeEnd.setUTCDate(rangeEnd.getUTCDate() + 2);
    const [shows, events, users] = await Promise.all([
      isMongoActive()
        ? ShowModel.find({ date: { $lt: rangeEnd }, $or: [{ date: { $gte: rangeStart } }, { endDate: { $gte: rangeStart } }] }).lean() as Promise<Raw[]>
        : Promise.resolve([...localShows.values()].filter((show) => { const date = iso(show.date); return date && date < rangeEnd.toISOString() && (date >= rangeStart.toISOString() || (iso(show.endDate) || '') >= rangeStart.toISOString()); })),
      isMongoActive()
        ? EventModel.find({ status: 'published', endsAt: { $gt: now.toISOString() }, startsAt: { $lt: rangeEnd.toISOString() } }).lean() as unknown as Promise<Event[]>
        : Promise.resolve(store.events.filter((event) => event.status === 'published' && event.endsAt > now.toISOString() && event.startsAt < rangeEnd.toISOString())),
      allUsers(),
    ]);
    const candidates: (Raw & { startsAt: string; endsAt: string; arrivalAt: string })[] = [];
    // Draft Hub visibility must also suppress fallback scheduling records.
    const allLinks = isMongoActive()
      ? await EventModel.find({ sourceShowId: { $in: shows.map((show) => String(show._id)) } }).select('sourceShowId').lean()
      : store.events;
    const linkedIds = new Set(allLinks.flatMap((event) => event.sourceShowId ? [event.sourceShowId] : []));
    for (const event of events) {
      const source = event.sourceShowId ? shows.find((show) => String(show._id) === event.sourceShowId) || await getShow(event.sourceShowId) : null;
      if (source?.status === 'Completed') continue;
      const lead = arrivalLead(event.arrivalLeadMinutes ?? source?.arrivalLeadMinutes);
      candidates.push({
        id: event.id, title: event.title, startsAt: event.startsAt, endsAt: event.endsAt,
        arrivalAt: arrivalTime(event.startsAt, lead), arrivalLeadMinutes: lead,
        status: source?.status || 'Published', location: event.location,
        clientName: clean(source?.clientName), clientPhone: clean(source?.clientPhone), clientEmail: clean(source?.clientEmail),
        notes: event.description || '', gear: Array.isArray(source?.gear) ? source.gear : [],
        staff: event.goingUserIds.map((id) => users.find((user) => user.id === id && isActiveAccount(user.status))?.displayName).filter(Boolean),
        neededPeople: event.capacity || 0,
      });
    }
    for (const show of shows) {
      if (linkedIds.has(String(show._id)) || show.status === 'Completed' || (!show.isPublished && show.status !== 'Confirmed')) continue;
      const startsAt = showTimeToIso(show.date, show.startTime);
      const endsAt = showEndToIso(show);
      if (!startsAt || !endsAt) continue;
      const lead = arrivalLead(show.arrivalLeadMinutes);
      candidates.push({
        id: String(show._id), title: clean(show.show), startsAt, endsAt, arrivalAt: arrivalTime(startsAt, lead), arrivalLeadMinutes: lead,
        status: clean(show.status), location: clean(show.location),
        clientName: clean(show.clientName), clientPhone: clean(show.clientPhone), clientEmail: clean(show.clientEmail),
        // Scheduling notes can contain private billing details; only public Hub
        // descriptions are exposed to the team through the active card.
        notes: '', gear: Array.isArray(show.gear) ? show.gear : [], staff: Array.isArray(show.staff) ? show.staff : [], neededPeople: Number(show.neededPeople) || 0,
      });
    }
    return res.json({ show: selectActiveShow(candidates, now) });
  });
  const linkedFinancials = async (event: Event) => {
    const sourceId = event.sourceShowId;
    if (!sourceId) return { transactions: [], invoices: [] };
    const show = await getShow(sourceId);
    const financialId = String(show?.linkedId || sourceId);
    if (isMongoActive()) {
      const objectId = mongoId(financialId);
      const ids = objectId ? [objectId, financialId] : [financialId];
      const [transactions, invoices] = await Promise.all([
        db().collection('transactions').find({ eventId: { $in: ids } }).toArray(),
        db().collection('invoices').find({ eventId: { $in: ids } }).toArray(),
      ]);
      return { transactions, invoices };
    }
    return {
      transactions: [...localTransactions.values()].filter((item) => String(item.eventId) === financialId),
      invoices: [...localInvoices.values()].filter((item) => String(item.eventId) === financialId),
    };
  };
  const updateLinkedShow = async (event: Event) => {
    if (!event.sourceShowId) return;
    const existingShow = await getShow(event.sourceShowId);
    if (!existingShow) return;
    const staff = staffForRoster(event.goingUserIds, existingShow.staff, await allUsers());
    const start = torontoParts(event.startsAt);
    const end = torontoParts(event.endsAt);
    const patch = {
      show: event.title, date: new Date(`${start.date}T00:00:00Z`),
      startTime: start.time, endTime: end.time, endDate: end.date === start.date ? null : new Date(`${end.date}T00:00:00Z`), location: event.location,
      neededPeople: event.capacity ?? 0, arrivalLeadMinutes: event.arrivalLeadMinutes ?? null, v2EventId: event.id,
      staff, v2GoingUserIds: event.goingUserIds, v2NoUserIds: event.noUserIds,
    };
    if (isMongoActive()) {
      const id = mongoId(event.sourceShowId);
      if (id) await ShowModel.updateOne({ _id: id }, { $set: patch });
    } else {
      const show = localShows.get(event.sourceShowId);
      if (show) Object.assign(show, patch);
    }
  };
  const syncRsvp = async (event: Event) => {
    if (!event.sourceShowId) return;
    const show = await getShow(event.sourceShowId);
    if (!show) return;
    const staff = staffForRoster(event.goingUserIds, show.staff, await allUsers());
    const patch = { staff, v2GoingUserIds: event.goingUserIds, v2NoUserIds: event.noUserIds };
    if (isMongoActive()) await ShowModel.updateOne({ _id: mongoId(event.sourceShowId) }, { $set: patch });
    else Object.assign(show, patch);
  };
  const updateLinkedEvent = async (show: Raw, staffIds?: string[]) => {
    const showId = String(show._id);
    const startsAt = showTimeToIso(show.date, show.startTime);
    const endsAt = showEndToIso(show);
    if (!startsAt || !endsAt) return;
    const patch = {
      title: show.show, startsAt, endsAt, location: show.location || '',
      arrivalLeadMinutes: show.arrivalLeadMinutes ?? null,
      capacity: Number.isInteger(show.neededPeople) && show.neededPeople > 0 ? show.neededPeople : null,
      ...(staffIds ? { goingUserIds: staffIds, noUserIds: (show.v2NoUserIds || []).filter((id: string) => !staffIds.includes(id)) } : {}),
    };
    if (isMongoActive()) {
      await EventModel.updateMany({ sourceShowId: showId }, { $set: patch });
    } else {
      for (const event of store.events.filter((item) => item.sourceShowId === showId)) Object.assign(event, patch);
    }
  };

  app.get('/api/v2/events/:id', async (req, res) => {
    const user = await requireApproved(req, res);
    if (!user) return;
    const event = await getEvent(req.params.id);
    if (!event || (event.status !== 'published' && user.role !== 'admin')) return res.status(404).json({ error: 'Event not found' });
    const rosterIds = [...event.goingUserIds, ...event.noUserIds];
    const users = isMongoActive()
      ? await UserModel.find({ $or: [{ status: { $in: ['active', 'approved'] } }, { id: { $in: rosterIds } }] }).lean() as User[]
      : store.users.filter((item) => isActiveAccount(item.status) || rosterIds.includes(item.id));
    const inactiveIds = new Set(users.filter((item) => !isActiveAccount(item.status)).map((item) => item.id));
    const eventForView = { ...event, goingUserIds: event.goingUserIds.filter((id) => !inactiveIds.has(id)), noUserIds: event.noUserIds.filter((id) => !inactiveIds.has(id)) };
    const member = (id: string, index: number) => {
      const profile = users.find((item) => item.id === id);
      if (!profile || (!isActiveAccount(profile.status) && user.role !== 'admin')) {
        const legacyLabel = /^[a-f0-9]{8}$/i.test(id) ? 'N/A' : id;
        return { id: `legacy:${index}`, username: '', displayName: profile ? 'N/A' : legacyLabel, pfp: null, isRegistered: false };
      }
      return { ...publicUser(profile), isRegistered: true };
    };
    const roster = {
      going: eventForView.goingUserIds.map(member),
      notGoing: eventForView.noUserIds.map(member),
      pending: users.filter((item) => isActiveAccount(item.status) && !eventForView.goingUserIds.includes(item.id) && !eventForView.noUserIds.includes(item.id)).map(publicUser),
    };
    const hiddenUserIds = user.role === 'admin' ? new Set<string>() : new Set(users.filter((item) => !isActiveAccount(item.status)).map((item) => item.id));
    if (user.role !== 'admin') {
      for (const id of rosterIds) if (/^[a-f0-9]{8}$/i.test(id) && !users.some((item) => item.id === id)) hiddenUserIds.add(id);
    }
    if (user.role !== 'admin') return res.json({ event: publicEvent(eventForView, hiddenUserIds), roster });
    const show = event.sourceShowId ? await getShow(event.sourceShowId) : null;
    const finance = await linkedFinancials(event);
    return res.json({ event: publicEvent(eventForView), roster, admin: { show, ...finance } });
  });

  const createEventRecord = async (rawInput: Raw): Promise<{ ok: true; event: Event } | { ok: false; status: number; error: string }> => {
    const sourceShowId = clean(rawInput?.sourceShowId);
    const linkedShow = sourceShowId ? await getShow(sourceShowId) : null;
    if (sourceShowId && !linkedShow) return { ok: false, status: 404, error: 'Linked show not found' };
    if (sourceShowId) {
      const existingLink = isMongoActive()
        ? await EventModel.exists({ sourceShowId })
        : store.events.some((item) => item.sourceShowId === sourceShowId);
      if (existingLink) return { ok: false, status: 409, error: 'Show already has a Hub event' };
    }
    const linkedStaff = linkedShow ? resolveStaff(linkedShow.staff || [], await allUsers()) : null;
    if (linkedStaff?.error) return { ok: false, status: 400, error: linkedStaff.error };
    if (!validArrivalLead(rawInput?.arrivalLeadMinutes)) return { ok: false, status: 400, error: 'Arrival lead must be a whole number from 0 to 1440 minutes' };
    const title = linkedShow ? clean(linkedShow.show) : clean(rawInput?.title);
    const startsAt = linkedShow ? showTimeToIso(linkedShow.date, linkedShow.startTime) : iso(rawInput?.startsAt);
    const endsAt = linkedShow ? showEndToIso(linkedShow) : iso(rawInput?.endsAt);
    if (!title || !startsAt || !endsAt || endsAt <= startsAt) return { ok: false, status: 400, error: 'Valid title, startsAt and endsAt required' };
    const event: Event = {
      id: hexId(), title, description: clean(rawInput?.description), startsAt, endsAt,
      location: linkedShow ? clean(linkedShow.location) : clean(rawInput?.location),
      arrivalLeadMinutes: linkedShow ? linkedShow.arrivalLeadMinutes ?? null : rawInput?.arrivalLeadMinutes ?? null,
      capacity: linkedShow ? Number.isInteger(linkedShow.neededPeople) && linkedShow.neededPeople > 0 ? linkedShow.neededPeople : null
        : Number.isInteger(rawInput?.capacity) && rawInput.capacity > 0 ? rawInput.capacity : null,
      goingUserIds: linkedStaff?.ids || [], noUserIds: [], status: rawInput?.status === 'draft' ? 'draft' : 'published',
      ...(sourceShowId ? { sourceShowId } : {}),
    };
    if (isMongoActive()) await EventModel.create(event);
    else store.events.push(event);
    if (sourceShowId) {
      if (isMongoActive()) await ShowModel.updateOne({ _id: mongoId(sourceShowId) }, { $set: { v2EventId: event.id } });
      else Object.assign(linkedShow!, { v2EventId: event.id });
    }
    return { ok: true, event };
  };

  app.post('/api/v2/events', async (req, res) => {
    if (!await requireAdmin(req, res)) return;
    const result = await createEventRecord(req.body || {});
    if (!result.ok) return res.status(result.status).json({ error: result.error });
    return res.status(201).json({ event: publicEvent(result.event) });
  });

  const updateEventRecord = async (id: string, rawInput: Raw): Promise<{ ok: true; event: Event } | { ok: false; status: number; error: string }> => {
    const event = await getEvent(id);
    if (!event) return { ok: false, status: 404, error: 'Event not found' };
    const oldSourceShowId = event.sourceShowId;
    const patch: Partial<Event> = {};
    let newlyLinkedShow: Raw | null = null;
    if (rawInput?.title !== undefined) patch.title = clean(rawInput.title);
    if (rawInput?.description !== undefined) patch.description = clean(rawInput.description);
    if (rawInput?.location !== undefined) patch.location = clean(rawInput.location);
    if (rawInput?.startsAt !== undefined) patch.startsAt = iso(rawInput.startsAt) || '';
    if (rawInput?.endsAt !== undefined) patch.endsAt = iso(rawInput.endsAt) || '';
    if (Object.hasOwn(rawInput || {}, 'arrivalLeadMinutes')) {
      if (!validArrivalLead(rawInput.arrivalLeadMinutes)) return { ok: false, status: 400, error: 'Arrival lead must be a whole number from 0 to 1440 minutes' };
      patch.arrivalLeadMinutes = rawInput.arrivalLeadMinutes;
    }
    if (rawInput?.capacity !== undefined) patch.capacity = rawInput.capacity === null ? null : rawInput.capacity;
    if (rawInput?.status !== undefined) patch.status = rawInput.status;
    if (rawInput?.sourceShowId !== undefined) {
      const linkId = clean(rawInput.sourceShowId);
      if (linkId && !await getShow(linkId)) return { ok: false, status: 404, error: 'Linked show not found' };
      if (linkId && linkId !== event.sourceShowId) {
        const existingLink = isMongoActive()
          ? await EventModel.exists({ sourceShowId: linkId, id: { $ne: event.id } })
          : store.events.some((item) => item.id !== event.id && item.sourceShowId === linkId);
        if (existingLink) return { ok: false, status: 409, error: 'Show already has a Hub event' };
        newlyLinkedShow = await getShow(linkId);
        if (!newlyLinkedShow) return { ok: false, status: 404, error: 'Linked show not found' };
        patch.title = clean(newlyLinkedShow?.show);
        const inheritedStart = showTimeToIso(newlyLinkedShow?.date, newlyLinkedShow?.startTime);
        const inheritedEnd = showEndToIso(newlyLinkedShow);
        patch.startsAt = inheritedStart || '';
        patch.endsAt = inheritedEnd || '';
        patch.location = clean(newlyLinkedShow?.location);
        patch.arrivalLeadMinutes = newlyLinkedShow.arrivalLeadMinutes ?? null;
        patch.capacity = Number.isInteger(newlyLinkedShow?.neededPeople) && newlyLinkedShow.neededPeople > 0 ? newlyLinkedShow.neededPeople : null;
        const staff = resolveStaff(newlyLinkedShow.staff || [], await allUsers());
        if (staff.error) return { ok: false, status: 400, error: staff.error };
        patch.goingUserIds = rawInput?.preserveResponses === true ? [...new Set([...event.goingUserIds, ...staff.ids])] : staff.ids;
        patch.noUserIds = rawInput?.preserveResponses === true ? event.noUserIds.filter((uid) => !patch.goingUserIds!.includes(uid)) : [];
      }
      patch.sourceShowId = linkId || undefined;
    }
    const next = { ...event, ...patch };
    if (!next.title || !iso(next.startsAt) || !iso(next.endsAt) || next.endsAt <= next.startsAt
      || !['draft', 'published'].includes(next.status)
      || (next.capacity !== null && (!Number.isInteger(next.capacity) || next.capacity < 1))) {
      return { ok: false, status: 400, error: 'Invalid event fields' };
    }
    if (isMongoActive()) await EventModel.updateOne({ id: event.id }, { $set: patch, ...(rawInput?.sourceShowId === '' ? { $unset: { sourceShowId: 1 } } : {}) });
    else Object.assign(event, patch);
    if (oldSourceShowId && oldSourceShowId !== next.sourceShowId) {
      if (isMongoActive()) await ShowModel.updateOne({ _id: mongoId(oldSourceShowId) }, { $unset: { v2EventId: 1 } });
      else {
        const oldShow = localShows.get(oldSourceShowId);
        if (oldShow) delete oldShow.v2EventId;
      }
    }
    if (newlyLinkedShow) {
      if (isMongoActive()) await ShowModel.updateOne({ _id: mongoId(next.sourceShowId!) }, { $set: { v2EventId: next.id } });
      else newlyLinkedShow.v2EventId = next.id;
      if (rawInput?.preserveResponses === true) await updateLinkedShow(next);
    } else await updateLinkedShow(next);
    return { ok: true, event: next };
  };

  app.patch('/api/v2/events/:id', async (req, res) => {
    if (!await requireAdmin(req, res)) return;
    const result = await updateEventRecord(req.params.id, req.body || {});
    if (!result.ok) return res.status(result.status).json({ error: result.error });
    return res.json({ event: publicEvent(result.event) });
  });

  const deleteEventRecord = async (id: string): Promise<{ ok: true } | { ok: false; status: number; error: string }> => {
    const event = await getEvent(id);
    if (!event) return { ok: false, status: 404, error: 'Event not found' };
    if (isMongoActive()) {
      const posts = await PostModel.find({ type: 'event', eventId: event.id }).select('id').lean();
      const postIds = posts.map((post) => post.id);
      if (postIds.length) {
        await NotificationModel.deleteMany({ postId: { $in: postIds } });
        await PostModel.deleteMany({ id: { $in: postIds } });
      }
      await EventModel.deleteOne({ id: event.id });
    } else {
      const postIds = new Set(store.posts.filter((post) => post.type === 'event' && post.eventId === event.id).map((post) => post.id));
      store.notifications = store.notifications.filter((notification) => (!notification.postId || !postIds.has(notification.postId)));
      store.posts = store.posts.filter((post) => !postIds.has(post.id));
      store.events.splice(store.events.findIndex((item) => item.id === event.id), 1);
    }
    if (event.sourceShowId) {
      if (isMongoActive()) await ShowModel.updateOne({ _id: mongoId(event.sourceShowId) }, { $unset: { v2EventId: 1 } });
      else {
        const show = localShows.get(event.sourceShowId);
        if (show) delete show.v2EventId;
      }
    }
    return { ok: true };
  };

  app.delete('/api/v2/events/:id', async (req, res) => {
    if (!await requireAdmin(req, res)) return;
    const result = await deleteEventRecord(req.params.id);
    if (!result.ok) return res.status(result.status).json({ error: result.error });
    return res.json({ success: true });
  });

  const listShows = async () => isMongoActive() ? await ShowModel.find({}).sort({ date: 1 }).lean() : [...localShows.values()];
  const listEvents = async (): Promise<Event[]> => isMongoActive() ? await EventModel.find({}).lean() as unknown as Event[] : [...store.events];
  const getShowByNumber = async (eventNumber: number): Promise<Raw | null> => isMongoActive()
    ? await ShowModel.findOne({ eventNumber }).lean() as Raw | null
    : [...localShows.values()].find((show) => show.eventNumber === eventNumber) || null;
  const getEventBySourceShowId = async (sourceShowId: string): Promise<Event | null> => isMongoActive()
    ? await EventModel.findOne({ sourceShowId }).lean() as Event | null
    : store.events.find((event) => event.sourceShowId === sourceShowId) || null;
  const getChildShows = async (parentShowId: string): Promise<Raw[]> => isMongoActive()
    ? await ShowModel.find({ linkedId: parentShowId }).sort({ date: 1 }).lean() as Raw[]
    : [...localShows.values()].filter((show) => String(show.linkedId) === parentShowId);

  const createShowRecord = async (rawInput: Raw): Promise<{ ok: true; show: Raw } | { ok: false; status: number; error: string }> => {
    const input = showPatch(rawInput || {});
    if (!validShow(input)) return { ok: false, status: 400, error: 'Valid show, date, startTime and endTime required' };
    if (input.staff !== undefined) {
      const staff = resolveStaff(input.staff, await allUsers());
      if (staff.error) return { ok: false, status: 400, error: staff.error };
      input.v2GoingUserIds = staff.ids;
      input.v2NoUserIds = [];
    }
    if (input.linkedId) {
      const parent = await getShow(String(input.linkedId));
      if (!parent) return { ok: false, status: 404, error: 'Parent show not found' };
      if (parent.linkedId || String(parent._id) === String(input._id)) return { ok: false, status: 400, error: 'Choose a top-level parent show' };
      for (const field of sharedShowFields) input[field] = parent[field];
    } else input.eventNumber = await nextShowNumber();
    input.date = new Date(input.date);
    if (input.endDate) input.endDate = new Date(input.endDate);
    input._id = new Types.ObjectId();
    input.status ||= 'None';
    input.isPublished ||= false;
    const show = isMongoActive() ? (await ShowModel.create(input)).toObject() : input;
    if (!isMongoActive()) localShows.set(String(input._id), show);
    return { ok: true, show };
  };

  const updateShowRecord = async (id: string, rawInput: Raw): Promise<{ ok: true; show: Raw } | { ok: false; status: number; error: string }> => {
    const current = await getShow(id);
    if (!current) return { ok: false, status: 404, error: 'Show not found' };
    const patch = showPatch(rawInput || {});
    let staffIds: string[] | undefined;
    if (patch.staff !== undefined) {
      const linked = isMongoActive()
        ? await EventModel.findOne({ sourceShowId: String(current._id) }).lean() as Event | null
        : store.events.find((event) => event.sourceShowId === String(current._id));
      const unchanged = Array.isArray(patch.staff) && JSON.stringify(patch.staff) === JSON.stringify(current.staff || []);
      if (unchanged && (Array.isArray(current.v2GoingUserIds) || linked)) {
        // Full-form saves include staff even for a billing-only edit. Preserve
        // legacy RSVP entries which cannot be represented by registered names.
        staffIds = current.v2GoingUserIds || linked?.goingUserIds || [];
      } else {
        const staff = resolveStaff(patch.staff, await allUsers());
        if (staff.error) return { ok: false, status: 400, error: staff.error };
        staffIds = staff.ids;
      }
      patch.v2GoingUserIds = staffIds;
      patch.v2NoUserIds = (current.v2NoUserIds || linked?.noUserIds || []).filter((uid: string) => !staffIds!.includes(uid));
    }
    const currentParentId = clean(current.linkedId);
    const requestedParentId = patch.linkedId === undefined ? currentParentId : clean(patch.linkedId);
    let parent: Raw | null = null;
    if (requestedParentId) {
      parent = await getShow(requestedParentId);
      if (!parent || String(parent._id) === String(current._id) || parent.linkedId) return { ok: false, status: 400, error: 'Choose a top-level parent show' };
    }
    const linkChanged = requestedParentId !== currentParentId;
    if (linkChanged && requestedParentId) {
      const financials = isMongoActive()
        ? await db().collection('transactions').countDocuments({ eventId: { $in: [current._id, String(current._id)] } })
        : [...localTransactions.values()].filter((item) => String(item.eventId) === String(current._id)).length;
      if (financials) return { ok: false, status: 409, error: 'Cannot link show with transactions' };
    }
    if (requestedParentId && parent) {
      patch.linkedId = requestedParentId;
    } else if (currentParentId && !requestedParentId) {
      delete patch.linkedId;
      patch.eventNumber = await nextShowNumber();
    }
    // A linked child always takes shared billing/contact values from its parent,
    // even if a stale client submits old values for disabled fields.
    if (requestedParentId && parent) for (const field of sharedShowFields) patch[field] = parent[field];
    const next: Raw = { ...current, ...patch };
    if (currentParentId && !requestedParentId) delete next.linkedId;
    if (!validShow(next)) return { ok: false, status: 400, error: 'Invalid show fields' };
    if (patch.date !== undefined) patch.date = new Date(patch.date);
    if (patch.endDate) patch.endDate = new Date(patch.endDate);
    const update: Raw = { $set: patch };
    if (currentParentId && !requestedParentId) update.$unset = { linkedId: 1 };
    const show = isMongoActive()
      ? await ShowModel.findByIdAndUpdate(current._id, update, { returnDocument: 'after', runValidators: true }).lean() as Raw
      : Object.assign(current, patch);
    if (!isMongoActive() && currentParentId && !requestedParentId) delete show.linkedId;
    if (!show.linkedId) {
      const shared: Raw = {};
      for (const field of sharedShowFields) shared[field] = show[field];
      if (isMongoActive()) {
        const parentObjectId = mongoId(String(show._id));
        if (parentObjectId) await ShowModel.updateMany({ $or: [{ _id: parentObjectId }, { linkedId: String(show._id) }] }, { $set: shared });
      } else {
        for (const linked of localShows.values()) if (String(linked._id) === String(show._id) || String(linked.linkedId) === String(show._id)) Object.assign(linked, shared);
      }
    }
    await updateLinkedEvent(show, staffIds);
    return { ok: true, show };
  };

  const deleteShowRecord = async (id: string, options: { deleteLinkedHubEvent?: boolean } = {}): Promise<{ ok: true } | { ok: false; status: number; error: string }> => {
    const show = await getShow(id);
    if (!show) return { ok: false, status: 404, error: 'Show not found' };
    const linkedEvents = isMongoActive()
      ? await EventModel.find({ sourceShowId: String(show._id) }).select('id').lean() as Array<{ id: string }>
      : store.events.filter((event) => event.sourceShowId === String(show._id));
    if (linkedEvents.length) {
      if (!options.deleteLinkedHubEvent) {
        return { ok: false, status: 409, error: 'Unlink or delete the associated Hub event first' };
      }
      for (const linked of linkedEvents) {
        await deleteEventRecord(linked.id);
      }
    }
    if (isMongoActive()) await ShowModel.deleteOne({ _id: show._id });
    else localShows.delete(String(show._id));
    return { ok: true };
  };

  app.get('/api/v2/shows', async (req, res) => {
    if (!await requireAdmin(req, res)) return;
    return res.json({ shows: await listShows() });
  });
  app.get('/api/v2/shows/:id', async (req, res) => {
    if (!await requireAdmin(req, res)) return;
    const show = await getShow(req.params.id);
    return show ? res.json({ show }) : res.status(404).json({ error: 'Show not found' });
  });
  app.post('/api/v2/shows', async (req, res) => {
    if (!await requireAdmin(req, res)) return;
    const result = await createShowRecord(req.body || {});
    if (!result.ok) return res.status(result.status).json({ error: result.error });
    return res.status(201).json({ show: result.show });
  });
  app.patch('/api/v2/shows/:id', async (req, res) => {
    if (!await requireAdmin(req, res)) return;
    const result = await updateShowRecord(req.params.id, req.body || {});
    if (!result.ok) return res.status(result.status).json({ error: result.error });
    return res.json({ show: result.show });
  });
  app.delete('/api/v2/shows/:id', async (req, res) => {
    if (!await requireAdmin(req, res)) return;
    const result = await deleteShowRecord(req.params.id);
    if (!result.ok) return res.status(result.status).json({ error: result.error });
    return res.json({ success: true });
  });

  const financialCollection = (name: 'transactions' | 'invoices') => db().collection(name);
  const localCollection = (name: 'transactions' | 'invoices') => name === 'transactions' ? localTransactions : localInvoices;
  const publicInvoice = computePublicInvoice;
  const findPublicInvoice = async (hash: string): Promise<Raw | null> => {
    if (!/^[a-f0-9]{32}$/.test(hash)) return null;
    return isMongoActive()
      ? await financialCollection('invoices').findOne({ hash }) as Raw | null
      : [...localInvoices.values()].find((invoice) => invoice.hash === hash) || null;
  };
  const logoPath = [
    path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../so-scheduling/public/logo.jpg'),
    path.resolve(process.cwd(), '../so-scheduling/public/logo.jpg'),
    path.resolve(process.cwd(), 'so-scheduling/public/logo.jpg'),
  ].find((candidate) => existsSync(candidate)) || null;
  app.get('/api/v2/invoices/public/logo.jpg', (_req, res) => {
    if (!logoPath) return res.status(404).send('Logo not found');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.sendFile(logoPath);
  });
  app.get('/api/v2/invoices/public/:hash', async (req, res) => {
    const invoice = await findPublicInvoice(req.params.hash);
    return invoice ? res.json({ invoice: publicInvoice(invoice) }) : res.status(404).json({ error: 'Invoice not found' });
  });
  app.get('/api/v2/invoices/public/:hash/view', async (req, res) => {
    const raw = await findPublicInvoice(req.params.hash);
    if (!raw) return res.status(404).send('Invoice not found');
    const invoice = publicInvoice(raw);
    res.setHeader('Content-Security-Policy', INVOICE_VIEW_CSP);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.type('html').send(renderPublicInvoiceHtml(invoice));
  });
  const resolveFinancialShow = async (value: unknown) => {
    const id = clean(value);
    if (!id) return null;
    const event = await getEvent(id);
    const showId = event?.sourceShowId || id;
    const show = await getShow(showId);
    return show ? String(show.linkedId || showId) : showId;
  };
  for (const kind of ['transactions', 'invoices'] as const) {
    app.get(`/api/v2/${kind}`, async (req, res) => {
      if (!await requireAdmin(req, res)) return;
      const showId = req.query.eventId ? await resolveFinancialShow(req.query.eventId) : null;
      const filter = showId ? { eventId: { $in: [showId, ...(mongoId(showId) ? [mongoId(showId)] : [])] } } : {};
      const items = isMongoActive()
        ? await financialCollection(kind).find(filter).sort({ date: -1, createdAt: -1 }).toArray()
        : [...localCollection(kind).values()].filter((item) => !showId || String(item.eventId) === showId);
      return res.json({ [kind]: items });
    });
    app.get(`/api/v2/${kind}/:id`, async (req, res) => {
      if (!await requireAdmin(req, res)) return;
      const id = req.params.id;
      const objectId = mongoId(id);
      const item = isMongoActive()
        ? await financialCollection(kind).findOne((kind === 'invoices'
          ? { $or: [...(objectId ? [{ _id: objectId }] : []), { hash: id }, { shortHash: id }] }
          : objectId ? { _id: objectId } : { _id: null }) as any)
        : localCollection(kind).get(id) || null;
      return item ? res.json({ [kind === 'invoices' ? 'invoice' : 'transaction']: item }) : res.status(404).json({ error: 'Record not found' });
    });
  }
  const transactionFields = ['amount', 'type', 'category', 'account', 'intent', 'date', 'notes', 'receiptUrl', 'eventId'] as const;
  const transactionPatch = (input: Raw) => {
    const patch: Raw = {};
    for (const field of transactionFields) if (Object.hasOwn(input, field)) patch[field] = input[field];
    return patch;
  };
  const validTransaction = (item: Raw) => Number.isFinite(item.amount)
    && ['cash', 'cheque', 'e-transfer', 'credit'].includes(item.type)
    && ['revenue', 'reimbursement'].includes(item.category)
    && ['Bank', 'Member Reimbursements', 'Fees', 'Tips'].includes(item.account)
    && ['payment', 'tip', 'fee', 'reimbursement'].includes(item.intent) && !!iso(item.date);
  app.post('/api/v2/transactions', async (req, res) => {
    if (!await requireAdmin(req, res)) return;
    const transaction = transactionPatch(req.body || {});
    if (!validTransaction(transaction)) return res.status(400).json({ error: 'Invalid transaction fields' });
    transaction.date = new Date(transaction.date);
    if (transaction.eventId) {
      const showId = await resolveFinancialShow(transaction.eventId);
      if (!showId || !await getShow(showId)) return res.status(404).json({ error: 'Show not found' });
      transaction.eventId = mongoId(showId) || showId;
    }
    transaction._id = new Types.ObjectId();
    transaction.createdAt = new Date();
    const saved = isMongoActive() ? (await financialCollection('transactions').insertOne(transaction), transaction) : transaction;
    if (!isMongoActive()) localTransactions.set(String(transaction._id), saved);
    return res.status(201).json({ transaction: saved });
  });
  app.patch('/api/v2/transactions/:id', async (req, res) => {
    if (!await requireAdmin(req, res)) return;
    const id = req.params.id;
    const objectId = mongoId(id);
    const current = isMongoActive() && objectId
      ? await financialCollection('transactions').findOne({ _id: objectId })
      : localTransactions.get(id);
    if (!current) return res.status(404).json({ error: 'Transaction not found' });
    const patch = transactionPatch(req.body || {});
    if (patch.eventId) {
      const showId = await resolveFinancialShow(patch.eventId);
      if (!showId || !await getShow(showId)) return res.status(404).json({ error: 'Show not found' });
      patch.eventId = mongoId(showId) || showId;
    }
    const next = { ...current, ...patch };
    if (!validTransaction(next)) return res.status(400).json({ error: 'Invalid transaction fields' });
    if (patch.date !== undefined) patch.date = new Date(patch.date);
    if (isMongoActive()) await financialCollection('transactions').updateOne({ _id: objectId! }, { $set: patch });
    else Object.assign(current, patch);
    return res.json({ transaction: { ...current, ...patch } });
  });
  app.delete('/api/v2/transactions/:id', async (req, res) => {
    if (!await requireAdmin(req, res)) return;
    const id = req.params.id;
    const objectId = mongoId(id);
    const deleted = isMongoActive() && objectId
      ? (await financialCollection('transactions').deleteOne({ _id: objectId })).deletedCount
      : localTransactions.delete(id) ? 1 : 0;
    return deleted ? res.json({ success: true }) : res.status(404).json({ error: 'Transaction not found' });
  });
  const createInvoiceRecord = async (rawInput: Raw): Promise<{ ok: true; invoice: Raw; publicUrl: string } | { ok: false; status: number; error: string }> => {
    const requestedId = clean(rawInput?.eventId);
    const requestedEvent = requestedId ? await getEvent(requestedId) : null;
    const selectedShow = requestedId ? await getShow(requestedEvent?.sourceShowId || requestedId) : null;
    const showId = requestedId ? await resolveFinancialShow(requestedId) : null;
    const show = showId ? await getShow(showId) : null;
    if (showId && !show) return { ok: false, status: 404, error: 'Show not found' };
    if (!show && (!rawInput?.details || typeof rawInput.details !== 'object')) return { ok: false, status: 400, error: 'eventId or details required' };
    const type = rawInput?.type || 'custom';
    if (!['deposit', 'remaining', 'custom'].includes(type)) return { ok: false, status: 400, error: 'Invalid invoice type' };
    const snapshot: Raw = selectedShow ? { ...selectedShow } : show ? { ...show } : { ...rawInput.details, eventNumber: 0 };
    if (showId && show) {
      const related = isMongoActive()
        ? await ShowModel.find({ $or: [{ _id: mongoId(showId) }, { linkedId: showId }] }).sort({ date: 1 }).lean() as Raw[]
        : [...localShows.values()].filter((item) => String(item._id) === showId || String(item.linkedId) === showId)
          .sort((a, b) => String(a.date).localeCompare(String(b.date)));
      if (related.length > 1) snapshot.show = related.map((item) => item.show).join(', ');
    }
    let shortHash = '';
    for (let attempt = 0; attempt < 20; attempt++) {
      const candidate = randomBytes(4).toString('hex').slice(0, 5).toUpperCase();
      const taken = isMongoActive()
        ? !!await financialCollection('invoices').findOne({ shortHash: candidate }, { projection: { _id: 1 } })
        : [...localInvoices.values()].some((item) => item.shortHash === candidate);
      if (!taken) { shortHash = candidate; break; }
    }
    if (!shortHash) return { ok: false, status: 503, error: 'Could not allocate invoice code' };
    const invoice = {
      _id: new Types.ObjectId(), hash: randomBytes(16).toString('hex'), shortHash, v2Generated: true,
      eventId: showId ? mongoId(showId) || showId : null, type,
      snapshot,
      customLineItems: Array.isArray(rawInput?.customLineItems) ? rawInput.customLineItems : [],
      customTotal: Number.isFinite(rawInput?.customTotal) ? rawInput.customTotal : undefined,
      createdAt: new Date(), updatedAt: new Date(),
    };
    if (isMongoActive()) await financialCollection('invoices').insertOne(invoice);
    else localInvoices.set(String(invoice._id), invoice);
    return { ok: true, invoice, publicUrl: `/api/v2/invoices/public/${invoice.hash}/view` };
  };

  const listInvoices = async (eventOrShowId?: string): Promise<Raw[]> => {
    const showId = eventOrShowId ? await resolveFinancialShow(eventOrShowId) : null;
    const filter = showId ? { eventId: { $in: [showId, ...(mongoId(showId) ? [mongoId(showId)] : [])] } } : {};
    return isMongoActive()
      ? await financialCollection('invoices').find(filter).sort({ date: -1, createdAt: -1 }).toArray()
      : [...localInvoices.values()].filter((item) => !showId || String(item.eventId) === showId);
  };

  const findInvoice = async (idOrHash: string): Promise<Raw | null> => {
    const objectId = mongoId(idOrHash);
    if (isMongoActive()) {
      return await financialCollection('invoices').findOne({
        $or: [...(objectId ? [{ _id: objectId }] : []), { hash: idOrHash }, { shortHash: idOrHash }],
      } as any);
    }
    return localInvoices.get(idOrHash)
      || [...localInvoices.values()].find((item) => item.hash === idOrHash || item.shortHash === idOrHash)
      || null;
  };

  const deleteInvoice = async (idOrHash: string): Promise<boolean> => {
    const objectId = mongoId(idOrHash);
    if (isMongoActive()) {
      const result = await financialCollection('invoices').deleteOne({
        $or: [...(objectId ? [{ _id: objectId }] : []), { hash: idOrHash }, { shortHash: idOrHash }],
      } as any);
      return result.deletedCount > 0;
    }
    if (localInvoices.delete(idOrHash)) return true;
    const match = [...localInvoices.entries()].find(([, item]) => item.hash === idOrHash || item.shortHash === idOrHash);
    if (!match) return false;
    localInvoices.delete(match[0]);
    return true;
  };

  app.post('/api/v2/invoices', async (req, res) => {
    if (!await requireAdmin(req, res)) return;
    const result = await createInvoiceRecord(req.body || {});
    if (!result.ok) return res.status(result.status).json({ error: result.error });
    return res.status(201).json({ invoice: result.invoice, publicUrl: result.publicUrl });
  });
  app.delete('/api/v2/invoices/:id', async (req, res) => {
    if (!await requireAdmin(req, res)) return;
    const deleted = await deleteInvoice(req.params.id);
    return deleted ? res.json({ success: true }) : res.status(404).json({ error: 'Invoice not found' });
  });
  return {
    syncRsvp,
    listShows,
    listEvents,
    getShow,
    getShowByNumber,
    getEvent,
    getEventBySourceShowId,
    getChildShows,
    createShow: createShowRecord,
    updateShow: updateShowRecord,
    deleteShow: deleteShowRecord,
    createEvent: createEventRecord,
    updateEvent: updateEventRecord,
    deleteEvent: deleteEventRecord,
    linkedFinancials,
    listInvoices,
    findInvoice,
    createInvoice: createInvoiceRecord,
    deleteInvoice,
    formatPublicInvoice: publicInvoice,
  };
}
