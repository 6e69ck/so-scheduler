import { createHash } from 'node:crypto';
import mongoose from 'mongoose';

const { EJSON } = mongoose.mongo.BSON;

export const legacyId = (kind: string, id: string) =>
  createHash('sha256').update(`prod:${kind}:${id}`).digest('hex').slice(0, 8);

export const normalizeName = (value: string) =>
  value.trim().replace(/\s+/g, ' ').toLowerCase();

const torontoParts = (isoValue: string) => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Toronto',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(isoValue));
  const get = (kind: string) => parts.find((part) => part.type === kind)?.value || '00';
  return { date: `${get('year')}-${get('month')}-${get('day')}`, time: `${get('hour')}:${get('minute')}` };
};

export function torontoWallClockToIso(
  dayValue: unknown,
  timeValue: unknown,
  fallbackTime: string,
  contextLabel: string,
): string {
  const dayDate = new Date(dayValue as string | number | Date);
  if (!Number.isFinite(dayDate.getTime())) throw new Error(`Invalid source date for ${contextLabel}`);
  const day = dayDate.toISOString().slice(0, 10);
  const rawTime = typeof timeValue === 'string' && timeValue.trim() ? timeValue.trim() : fallbackTime;
  if (!/^\d{1,2}:\d{2}$/.test(rawTime)) throw new Error(`Invalid time for ${contextLabel}`);
  const [hourStr, minuteStr] = rawTime.split(':');
  const hour = Number(hourStr);
  const minute = Number(minuteStr);
  if (hour > 23 || minute > 59) throw new Error(`Out-of-range time for ${contextLabel}`);
  const clock = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  const desired = Date.parse(`${day}T${clock}:00Z`);
  let candidate = desired;
  for (let attempt = 0; attempt < 3; attempt++) {
    const actual = torontoParts(new Date(candidate).toISOString());
    const actualAsUtc = Date.parse(`${actual.date}T${actual.time}:00Z`);
    candidate += desired - actualAsUtc;
  }
  const iso = new Date(candidate).toISOString();
  const final = torontoParts(iso);
  if (final.date !== day || final.time !== clock) {
    throw new Error(`Unresolvable Toronto local time for ${contextLabel}`);
  }
  return iso;
}

export function legacyEventToV2(show: Record<string, any>, roster: Map<string, string>) {
  const sourceShowId = String(show._id);
  const startsAt = torontoWallClockToIso(show.date, show.startTime, '00:00', `show ${sourceShowId}`);

  let endsAt: string;
  if (show.endDate !== undefined && show.endDate !== null) {
    endsAt = torontoWallClockToIso(show.endDate, show.endTime, '23:59', `show ${sourceShowId} endDate`);
    if (Date.parse(endsAt) <= Date.parse(startsAt)) {
      throw new Error(`endDate/endTime is not after start for show ${sourceShowId}`);
    }
  } else {
    endsAt = torontoWallClockToIso(show.date, show.endTime, '23:59', `show ${sourceShowId} endTime`);
    if (Date.parse(endsAt) <= Date.parse(startsAt)) {
      const nextDay = new Date(show.date);
      nextDay.setUTCDate(nextDay.getUTCDate() + 1);
      endsAt = torontoWallClockToIso(nextDay, show.endTime, '23:59', `show ${sourceShowId} next-day endTime`);
    }
  }

  let arrivalLeadMinutes: number | null = null;
  if (show.arrivalLeadMinutes !== undefined && show.arrivalLeadMinutes !== null) {
    if (!Number.isInteger(show.arrivalLeadMinutes) || show.arrivalLeadMinutes < 0 || show.arrivalLeadMinutes > 1440) {
      throw new Error(`Invalid arrivalLeadMinutes for show ${sourceShowId}`);
    }
    arrivalLeadMinutes = show.arrivalLeadMinutes;
  }

  const goingUserIds = [...new Set((Array.isArray(show.staff) ? show.staff : [])
    .filter((name: unknown): name is string => typeof name === 'string' && Boolean(name.trim()))
    .map((name: string) => {
      const id = roster.get(normalizeName(name));
      if (!id) throw new Error(`Unmapped staff record for show ${sourceShowId}`);
      return id;
    }))];

  return {
    id: legacyId('event', sourceShowId),
    title: String(show.show || 'Untitled show'),
    description: '',
    startsAt,
    endsAt,
    location: String(show.location || ''),
    capacity: Number(show.neededPeople) > 0 ? Number(show.neededPeople) : null,
    arrivalLeadMinutes,
    goingUserIds,
    noUserIds: [] as string[],
    sourceShowId,
    status: show.isPublished || ['Confirmed', 'Completed'].includes(show.status) ? 'published' : 'draft',
  };
}

export const ALLOWED_PROD_COMMANDS = new Set([
  'listCollections',
  'find',
  'getMore',
  'killCursors',
  'ping',
  'hello',
  'isMaster',
  'endSessions',
  'saslStart',
  'saslContinue',
]);

export const KNOWN_PROD_COLLECTIONS = new Set([
  'events',
  'transactions',
  'invoices',
  'misc',
  'pushsubscriptions',
]);

export const RAW_TARGET_COLLECTIONS = {
  events: 'shows',
  transactions: 'transactions',
  invoices: 'invoices',
  misc: 'misc',
  pushsubscriptions: 'pushsubscriptions',
} as const;

export type RawCollectionSource = keyof typeof RAW_TARGET_COLLECTIONS;

export interface ProdCommandAuditEntry {
  databaseName: string;
  commandName: string;
}

export interface SyncPlanOperation {
  collection: string;
  kind: 'insert' | 'update';
  filter: Record<string, any>;
  doc?: Record<string, any>;
  set?: Record<string, any>;
}

export interface PreservedLocalEdit {
  showId: string;
  eventNumber: number | null;
  prodUpdatedAt: string | null;
  v2UpdatedAt: string | null;
  differingFields: string[];
  backfilledFields: string[];
}

export interface RawSyncCounters {
  inserted: number;
  updated: number;
  skippedUnchanged: number;
  preservedLocalEdits: number;
}

export interface SyncPlan {
  syncRunId: string;
  dryRun: boolean;
  preferProdShows: boolean;
  operations: SyncPlanOperation[];
  preservedLocalEdits: PreservedLocalEdit[];
  protectedPreExistingDocs: Record<string, Array<{ _id: any; snapshot: string }>>;
  expectedPostSyncRawChecks: Array<{
    sourceCollection: RawCollectionSource;
    targetCollection: string;
    _id: any;
    mode: 'exact-prod-fields' | 'counter-monotonic' | 'preserved-local-edit';
    prodRecord: Record<string, any>;
  }>;
  report: {
    syncRunId: string;
    source: string;
    destination: string;
    dryRun: boolean;
    preferProdShows: boolean;
    sourceCounts: Record<string, number>;
    rawSync: Record<RawCollectionSource, RawSyncCounters>;
    newLegacyUsers: number;
    preservedExistingUsers: number;
    newMappedEvents: number;
    updatedMappedEvents: number;
    linkedOrphans: number;
    financialOrphans: number;
    preservedLocalEdits: PreservedLocalEdit[];
    timezone: 'America/Toronto';
  };
}

export function serializeSnapshotPayload(payload: {
  exportedAt: string;
  database: string;
  commandAudit?: ProdCommandAuditEntry[];
  collections: Record<string, Record<string, any>[]>;
}): string {
  return EJSON.stringify(payload, { relaxed: false }, 2);
}

export function parseSnapshotPayload(rawJson: string): {
  exportedAt: string;
  database: string;
  commandAudit?: ProdCommandAuditEntry[];
  collections: Record<string, Record<string, any>[]>;
} {
  return EJSON.parse(rawJson, { relaxed: false }) as any;
}

export function assertProdCommandAllowed(entry: ProdCommandAuditEntry): void {
  if (!ALLOWED_PROD_COMMANDS.has(entry.commandName)) {
    throw new Error(`Disallowed MongoDB command on prod: ${entry.databaseName}.${entry.commandName}`);
  }
}

export function assertDistinctNamespaces(sourceDbName: string, targetDbName: string): void {
  if (sourceDbName === targetDbName) {
    throw new Error('Source and target database namespaces must differ');
  }
  if (sourceDbName !== 'prod') {
    throw new Error(`Source database must be "prod", got "${sourceDbName}"`);
  }
  if (targetDbName !== 'v2') {
    throw new Error(`Target database must be "v2", got "${targetDbName}"`);
  }
}

function toMs(value: unknown): number | null {
  if (value instanceof Date) {
    const ms = value.getTime();
    return Number.isFinite(ms) ? ms : null;
  }
  if (typeof value === 'string' || typeof value === 'number') {
    const ms = new Date(value).getTime();
    return Number.isFinite(ms) ? ms : null;
  }
  return null;
}

function isoOrNull(value: unknown): string | null {
  const ms = toMs(value);
  return ms === null ? null : new Date(ms).toISOString();
}

function ejsonEqual(a: unknown, b: unknown): boolean {
  return EJSON.stringify(a, { relaxed: false }) === EJSON.stringify(b, { relaxed: false });
}

function isProdNewer(prodDoc: Record<string, any>, v2Doc: Record<string, any>): boolean {
  const prodMs = toMs(prodDoc.updatedAt) ?? toMs(prodDoc.createdAt);
  const v2Ms = toMs(v2Doc.updatedAt) ?? toMs(v2Doc.createdAt);
  if (prodMs === null || v2Ms === null) return false;
  return prodMs > v2Ms;
}

function prodFieldDiffs(prodDoc: Record<string, any>, v2Doc: Record<string, any>): string[] {
  const diffs: string[] = [];
  for (const key of Object.keys(prodDoc)) {
    if (!ejsonEqual(prodDoc[key], v2Doc[key])) {
      diffs.push(key);
    }
  }
  return diffs;
}

export function planProdToV2Sync(params: {
  prodCollections: Record<string, Record<string, any>[]>;
  v2Collections: Record<string, Record<string, any>[]>;
  syncRunId: string;
  dryRun: boolean;
  preferProdShows?: boolean;
  nowIso?: string;
}): SyncPlan {
  const {
    prodCollections,
    v2Collections,
    syncRunId,
    dryRun,
    preferProdShows = false,
    nowIso = new Date().toISOString(),
  } = params;

  for (const collectionName of Object.keys(prodCollections)) {
    if (!KNOWN_PROD_COLLECTIONS.has(collectionName)) {
      throw new Error(`Unknown prod collection "${collectionName}" has no explicit V2 sync mapping`);
    }
  }

  const prodEvents = prodCollections.events || [];
  const prodTransactions = prodCollections.transactions || [];
  const prodInvoices = prodCollections.invoices || [];
  const prodMisc = prodCollections.misc || [];
  const prodPush = prodCollections.pushsubscriptions || [];

  const v2Users = v2Collections.users || [];
  const v2Shows = v2Collections.shows || [];
  const v2Events = v2Collections.events || [];
  const v2Transactions = v2Collections.transactions || [];
  const v2Invoices = v2Collections.invoices || [];
  const v2Misc = v2Collections.misc || [];
  const v2Push = v2Collections.pushsubscriptions || [];
  const v2Posts = v2Collections.posts || [];
  const v2Notifications = v2Collections.notifications || [];
  const v2Receipts = v2Collections.receipts || [];

  const operations: SyncPlanOperation[] = [];
  const preservedLocalEdits: PreservedLocalEdit[] = [];
  const expectedPostSyncRawChecks: SyncPlan['expectedPostSyncRawChecks'] = [];

  const prodShowIdSet = new Set(prodEvents.map((doc) => String(doc._id)));
  const prodInvoiceIdSet = new Set(prodInvoices.map((doc) => String(doc._id)));
  const prodTransactionIdSet = new Set(prodTransactions.map((doc) => String(doc._id)));
  const prodMiscIdSet = new Set(prodMisc.map((doc) => String(doc._id)));
  const prodPushIdSet = new Set(prodPush.map((doc) => String(doc._id)));

  const protectedPreExistingDocs: Record<string, Array<{ _id: any; snapshot: string }>> = {
    users: v2Users.map((doc) => ({ _id: doc._id, snapshot: EJSON.stringify(doc, { relaxed: false }) })),
    posts: v2Posts.map((doc) => ({ _id: doc._id, snapshot: EJSON.stringify(doc, { relaxed: false }) })),
    notifications: v2Notifications.map((doc) => ({ _id: doc._id, snapshot: EJSON.stringify(doc, { relaxed: false }) })),
    receipts: v2Receipts.map((doc) => ({ _id: doc._id, snapshot: EJSON.stringify(doc, { relaxed: false }) })),
    events: v2Events
      .filter((doc) => !doc.sourceShowId || !prodShowIdSet.has(String(doc.sourceShowId)))
      .map((doc) => ({ _id: doc._id, snapshot: EJSON.stringify(doc, { relaxed: false }) })),
    invoices: v2Invoices
      .filter((doc) => !prodInvoiceIdSet.has(String(doc._id)))
      .map((doc) => ({ _id: doc._id, snapshot: EJSON.stringify(doc, { relaxed: false }) })),
    transactions: v2Transactions
      .filter((doc) => !prodTransactionIdSet.has(String(doc._id)))
      .map((doc) => ({ _id: doc._id, snapshot: EJSON.stringify(doc, { relaxed: false }) })),
    misc: v2Misc
      .filter((doc) => !prodMiscIdSet.has(String(doc._id)))
      .map((doc) => ({ _id: doc._id, snapshot: EJSON.stringify(doc, { relaxed: false }) })),
    pushsubscriptions: v2Push
      .filter((doc) => !prodPushIdSet.has(String(doc._id)))
      .map((doc) => ({ _id: doc._id, snapshot: EJSON.stringify(doc, { relaxed: false }) })),
  };

  const rosterCandidates = new Map<string, Set<string>>();
  for (const user of v2Users) {
    for (const name of [user.fullName, user.displayName, user.username]) {
      if (typeof name === 'string' && name.trim()) {
        const key = normalizeName(name);
        if (!rosterCandidates.has(key)) rosterCandidates.set(key, new Set());
        rosterCandidates.get(key)!.add(user.id);
      }
    }
  }
  const roster = new Map<string, string>();
  const ambiguousKeys = new Set<string>();
  for (const [key, ids] of rosterCandidates.entries()) {
    if (ids.size === 1) roster.set(key, [...ids][0]!);
    else ambiguousKeys.add(key);
  }

  const sourceNames = new Set<string>();
  for (const show of prodEvents) {
    for (const name of Array.isArray(show.staff) ? show.staff : []) {
      if (typeof name === 'string' && name.trim()) sourceNames.add(name.trim());
    }
  }
  for (const setting of prodMisc) {
    if (['allowedTeamMembers', 'salesAssociates'].includes(String(setting._id)) && Array.isArray(setting.value)) {
      for (const name of setting.value) {
        if (typeof name === 'string' && name.trim()) sourceNames.add(name.trim());
      }
    }
  }

  const usedUserIds = new Set(v2Users.map((user) => user.id));
  let newLegacyUsers = 0;
  for (const name of sourceNames) {
    const key = normalizeName(name);
    if (ambiguousKeys.has(key)) {
      throw new Error(`Ambiguous existing user name "${name}"; explicit mapping required`);
    }
    if (roster.has(key)) continue;
    const id = legacyId('user', key);
    if (usedUserIds.has(id)) {
      throw new Error(`Legacy user ID collision for "${name}"`);
    }
    usedUserIds.add(id);
    roster.set(key, id);
    newLegacyUsers++;
    operations.push({
      collection: 'users',
      kind: 'insert',
      filter: { id },
      doc: {
        id,
        username: `legacy_${id}`,
        email: `legacy-${id}@invalid.example`,
        displayName: name,
        fullName: name,
        description: '',
        birthdate: null,
        gender: null,
        phone: null,
        pfp: null,
        passwordHash: null,
        creationTime: nowIso,
        lastActiveTime: nowIso,
        role: 'member',
        status: 'pending',
        legacyImportId: syncRunId,
      },
    });
  }

  const rawSync: Record<RawCollectionSource, RawSyncCounters> = {
    events: { inserted: 0, updated: 0, skippedUnchanged: 0, preservedLocalEdits: 0 },
    transactions: { inserted: 0, updated: 0, skippedUnchanged: 0, preservedLocalEdits: 0 },
    invoices: { inserted: 0, updated: 0, skippedUnchanged: 0, preservedLocalEdits: 0 },
    misc: { inserted: 0, updated: 0, skippedUnchanged: 0, preservedLocalEdits: 0 },
    pushsubscriptions: { inserted: 0, updated: 0, skippedUnchanged: 0, preservedLocalEdits: 0 },
  };

  const v2InvoicesById = new Map(v2Invoices.map((doc) => [String(doc._id), doc]));
  for (const prodInv of prodInvoices) {
    const prodId = String(prodInv._id);
    for (const targetInv of v2Invoices) {
      if (String(targetInv._id) === prodId) continue;
      if (prodInv.hash && targetInv.hash === prodInv.hash) {
        throw new Error(`Invoice hash collision for prod invoice ${prodId}`);
      }
      if (prodInv.shortHash && targetInv.shortHash === prodInv.shortHash) {
        throw new Error(`Invoice shortHash collision for prod invoice ${prodId}`);
      }
    }
  }

  const v2ShowsById = new Map(v2Shows.map((doc) => [String(doc._id), doc]));
  const v2EventsBySourceShowId = new Map<string, Record<string, any>>();
  for (const event of v2Events) {
    if (event.sourceShowId) v2EventsBySourceShowId.set(String(event.sourceShowId), event);
  }
  const v2EventIds = new Set(v2Events.map((event) => event.id));

  let newMappedEvents = 0;
  let updatedMappedEvents = 0;

  for (const prodShow of prodEvents) {
    const showIdStr = String(prodShow._id);
    const existingShow = v2ShowsById.get(showIdStr);
    const existingHubEvent = v2EventsBySourceShowId.get(showIdStr)
      || v2Events.find((event) => String(event._id) === showIdStr);
    const mapped = legacyEventToV2(prodShow, roster);
    let showRefreshedFromProd = false;

    if (!existingShow) {
      rawSync.events.inserted++;
      const insertDoc = {
        ...prodShow,
        legacyImportId: syncRunId,
        v2EventId: existingHubEvent ? existingHubEvent.id : mapped.id,
      };
      operations.push({
        collection: 'shows',
        kind: 'insert',
        filter: { _id: prodShow._id },
        doc: insertDoc,
      });
      expectedPostSyncRawChecks.push({
        sourceCollection: 'events',
        targetCollection: 'shows',
        _id: prodShow._id,
        mode: 'exact-prod-fields',
        prodRecord: prodShow,
      });
    } else {
      const diffs = prodFieldDiffs(prodShow, existingShow);
      if (diffs.length === 0) {
        rawSync.events.skippedUnchanged++;
        expectedPostSyncRawChecks.push({
          sourceCollection: 'events',
          targetCollection: 'shows',
          _id: prodShow._id,
          mode: 'exact-prod-fields',
          prodRecord: prodShow,
        });
      } else if (preferProdShows || isProdNewer(prodShow, existingShow)) {
        rawSync.events.updated++;
        showRefreshedFromProd = true;
        const setPatch: Record<string, any> = { ...prodShow };
        if ((prodShow.endDate === undefined || prodShow.endDate === null) && existingShow.endDate !== undefined && existingShow.endDate !== null) {
          setPatch.endDate = existingShow.endDate;
        }
        if ((prodShow.arrivalLeadMinutes === undefined || prodShow.arrivalLeadMinutes === null) && existingShow.arrivalLeadMinutes !== undefined && existingShow.arrivalLeadMinutes !== null) {
          setPatch.arrivalLeadMinutes = existingShow.arrivalLeadMinutes;
        }
        if (existingShow.v2EventId) setPatch.v2EventId = existingShow.v2EventId;
        if (existingShow.v2GoingUserIds !== undefined) setPatch.v2GoingUserIds = existingShow.v2GoingUserIds;
        if (existingShow.v2NoUserIds !== undefined) setPatch.v2NoUserIds = existingShow.v2NoUserIds;
        if (existingShow.legacyImportId) setPatch.legacyImportId = existingShow.legacyImportId;
        const effectiveShow = { ...prodShow, ...setPatch };
        const effectiveMapped = legacyEventToV2(effectiveShow, roster);
        operations.push({
          collection: 'shows',
          kind: 'update',
          filter: { _id: prodShow._id },
          set: setPatch,
        });
        expectedPostSyncRawChecks.push({
          sourceCollection: 'events',
          targetCollection: 'shows',
          _id: prodShow._id,
          mode: 'exact-prod-fields',
          prodRecord: setPatch,
        });
        if (existingHubEvent) {
          const eventPatch: Record<string, any> = {};
          for (const field of ['title', 'startsAt', 'endsAt', 'location', 'capacity', 'arrivalLeadMinutes'] as const) {
            if (!ejsonEqual(existingHubEvent[field], effectiveMapped[field])) {
              eventPatch[field] = effectiveMapped[field];
            }
          }
          if (Object.keys(eventPatch).length > 0) {
            updatedMappedEvents++;
            operations.push({
              collection: 'events',
              kind: 'update',
              filter: { _id: existingHubEvent._id },
              set: eventPatch,
            });
          }
        }
        showRefreshedFromProd = true;
      } else {
        rawSync.events.preservedLocalEdits++;
        const backfilledFields: string[] = [];
        const backfillPatch: Record<string, any> = {};
        for (const key of Object.keys(prodShow)) {
          if (existingShow[key] === undefined) {
            backfillPatch[key] = prodShow[key];
            backfilledFields.push(key);
          }
        }
        if (!existingShow.v2EventId) {
          backfillPatch.v2EventId = existingHubEvent ? existingHubEvent.id : mapped.id;
        }
        if (Object.keys(backfillPatch).length > 0) {
          operations.push({
            collection: 'shows',
            kind: 'update',
            filter: { _id: prodShow._id },
            set: backfillPatch,
          });
        }
        preservedLocalEdits.push({
          showId: showIdStr,
          eventNumber: typeof prodShow.eventNumber === 'number' ? prodShow.eventNumber : null,
          prodUpdatedAt: isoOrNull(prodShow.updatedAt),
          v2UpdatedAt: isoOrNull(existingShow.updatedAt),
          differingFields: diffs,
          backfilledFields,
        });
        expectedPostSyncRawChecks.push({
          sourceCollection: 'events',
          targetCollection: 'shows',
          _id: prodShow._id,
          mode: 'preserved-local-edit',
          prodRecord: prodShow,
        });
      }
    }

    if (!existingHubEvent) {
      if (v2EventIds.has(mapped.id)) {
        throw new Error(`Legacy Hub event ID collision for show ${showIdStr} (${mapped.id})`);
      }
      v2EventIds.add(mapped.id);
      newMappedEvents++;
      operations.push({
        collection: 'events',
        kind: 'insert',
        filter: { _id: prodShow._id },
        doc: {
          ...mapped,
          _id: prodShow._id,
          legacyImportId: syncRunId,
        },
      });
      if (existingShow && !existingShow.v2EventId) {
        operations.push({
          collection: 'shows',
          kind: 'update',
          filter: { _id: prodShow._id },
          set: { v2EventId: mapped.id },
        });
      }
    }
  }

  const simpleCollections: Array<{
    source: 'transactions' | 'invoices' | 'pushsubscriptions';
    target: string;
    prodDocs: Record<string, any>[];
    v2ById: Map<string, Record<string, any>>;
  }> = [
    {
      source: 'transactions',
      target: 'transactions',
      prodDocs: prodTransactions,
      v2ById: new Map(v2Transactions.map((doc) => [String(doc._id), doc])),
    },
    {
      source: 'invoices',
      target: 'invoices',
      prodDocs: prodInvoices,
      v2ById: v2InvoicesById,
    },
    {
      source: 'pushsubscriptions',
      target: 'pushsubscriptions',
      prodDocs: prodPush,
      v2ById: new Map(v2Push.map((doc) => [String(doc._id), doc])),
    },
  ];

  for (const { source, target, prodDocs, v2ById } of simpleCollections) {
    const counters = rawSync[source];
    for (const prodDoc of prodDocs) {
      const existing = v2ById.get(String(prodDoc._id));
      if (!existing) {
        counters.inserted++;
        operations.push({
          collection: target,
          kind: 'insert',
          filter: { _id: prodDoc._id },
          doc: { ...prodDoc, legacyImportId: syncRunId },
        });
      } else {
        const diffs = prodFieldDiffs(prodDoc, existing);
        if (diffs.length === 0) {
          counters.skippedUnchanged++;
        } else if (isProdNewer(prodDoc, existing)) {
          counters.updated++;
          operations.push({
            collection: target,
            kind: 'update',
            filter: { _id: prodDoc._id },
            set: { ...prodDoc, ...(existing.legacyImportId ? { legacyImportId: existing.legacyImportId } : {}) },
          });
        } else {
          counters.skippedUnchanged++;
        }
      }
      expectedPostSyncRawChecks.push({
        sourceCollection: source,
        targetCollection: target,
        _id: prodDoc._id,
        mode: 'exact-prod-fields',
        prodRecord: prodDoc,
      });
    }
  }

  const v2MiscById = new Map(v2Misc.map((doc) => [String(doc._id), doc]));
  for (const prodDoc of prodMisc) {
    const existing = v2MiscById.get(String(prodDoc._id));
    const isCounter = prodDoc.type === 'counter' || String(prodDoc._id) === 'eventNumber';
    if (!existing) {
      rawSync.misc.inserted++;
      operations.push({
        collection: 'misc',
        kind: 'insert',
        filter: { _id: prodDoc._id },
        doc: { ...prodDoc, legacyImportId: syncRunId },
      });
      expectedPostSyncRawChecks.push({
        sourceCollection: 'misc',
        targetCollection: 'misc',
        _id: prodDoc._id,
        mode: isCounter ? 'counter-monotonic' : 'exact-prod-fields',
        prodRecord: prodDoc,
      });
    } else if (isCounter) {
      const prodSeq = Number(prodDoc.seq ?? 0);
      const v2Seq = Number(existing.seq ?? 0);
      const nextSeq = Math.max(prodSeq, v2Seq);
      if (nextSeq !== v2Seq) {
        rawSync.misc.updated++;
        operations.push({
          collection: 'misc',
          kind: 'update',
          filter: { _id: prodDoc._id },
          set: { seq: nextSeq },
        });
      } else {
        rawSync.misc.skippedUnchanged++;
      }
      expectedPostSyncRawChecks.push({
        sourceCollection: 'misc',
        targetCollection: 'misc',
        _id: prodDoc._id,
        mode: 'counter-monotonic',
        prodRecord: prodDoc,
      });
    } else {
      const diffs = prodFieldDiffs(prodDoc, existing);
      if (diffs.length > 0 && isProdNewer(prodDoc, existing)) {
        rawSync.misc.updated++;
        operations.push({
          collection: 'misc',
          kind: 'update',
          filter: { _id: prodDoc._id },
          set: { ...prodDoc, ...(existing.legacyImportId ? { legacyImportId: existing.legacyImportId } : {}) },
        });
      } else {
        rawSync.misc.skippedUnchanged++;
      }
      expectedPostSyncRawChecks.push({
        sourceCollection: 'misc',
        targetCollection: 'misc',
        _id: prodDoc._id,
        mode: 'exact-prod-fields',
        prodRecord: prodDoc,
      });
    }
  }

  const linkedOrphans = prodEvents.filter((show) => show.linkedId && !prodShowIdSet.has(String(show.linkedId))).length;
  const financialOrphans = [...prodTransactions, ...prodInvoices]
    .filter((record) => record.eventId && !prodShowIdSet.has(String(record.eventId)))
    .length;

  return {
    syncRunId,
    dryRun,
    preferProdShows,
    operations,
    preservedLocalEdits,
    protectedPreExistingDocs,
    expectedPostSyncRawChecks,
    report: {
      syncRunId,
      source: 'prod',
      destination: 'v2',
      dryRun,
      preferProdShows,
      sourceCounts: {
        events: prodEvents.length,
        transactions: prodTransactions.length,
        invoices: prodInvoices.length,
        misc: prodMisc.length,
        pushsubscriptions: prodPush.length,
      },
      rawSync,
      newLegacyUsers,
      preservedExistingUsers: v2Users.length,
      newMappedEvents,
      updatedMappedEvents,
      linkedOrphans,
      financialOrphans,
      preservedLocalEdits,
      timezone: 'America/Toronto',
    },
  };
}
