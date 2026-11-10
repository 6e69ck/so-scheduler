import mongoose from 'mongoose';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { legacyEventToV2, legacyId, normalizeName } from './legacy-mapping.js';

// Standalone, insert-only copy. Never import live v1 Mongoose models or run seed logic.
process.env.TZ = 'America/Toronto';
const envPath = fileURLToPath(new URL('../../.env', import.meta.url));
if (existsSync(envPath)) process.loadEnvFile(envPath);
const apply = process.argv.includes('--apply');
const migrationId = 'v1-prod-initial-copy-v1';
const sourceUri = process.env.V1_MONGODB_URI || process.env.MONGODB_URI;
if (!sourceUri) throw new Error('V1_MONGODB_URI or MONGODB_URI is required');
const connections: mongoose.Connection[] = [];
const now = new Date().toISOString();
try {
  const sourceConnection = await mongoose.createConnection(sourceUri, { dbName: 'prod', serverSelectionTimeoutMS: 10000 }).asPromise();
  connections.push(sourceConnection);
  const destinationConnection = await mongoose.createConnection(process.env.V2_MONGODB_URI || sourceUri, { dbName: 'v2', serverSelectionTimeoutMS: 10000 }).asPromise();
  connections.push(destinationConnection);
  const source = sourceConnection.db!;
  const target = destinationConnection.db!;
  if (source.databaseName !== 'prod' || target.databaseName !== 'v2') throw new Error('Unexpected migration database names');
  const prior = await target.collection('migrations').findOne({ _id: migrationId as any });
  if (prior?.status === 'completed') {
    console.log(JSON.stringify({ alreadyCompleted: true, migrationId, report: prior.report }));
  } else {
    const records: Record<string, any[]> & { events: any[]; transactions: any[]; invoices: any[]; misc: any[]; pushsubscriptions: any[] } = {
      events: [], transactions: [], invoices: [], misc: [], pushsubscriptions: [],
    };
    for (const name of ['events', 'transactions', 'invoices', 'misc', 'pushsubscriptions']) records[name] = await source.collection(name).find().toArray();
    const existingUsers = await target.collection('users').find().toArray();
    const existingEvents = await target.collection('events').find().toArray();
    const roster = new Map<string, string>();
    for (const user of existingUsers) for (const name of [user.fullName, user.displayName, user.username]) {
      if (typeof name === 'string') {
        const key = normalizeName(name);
        if (roster.has(key) && roster.get(key) !== user.id) throw new Error('Ambiguous existing user name; explicit mapping required');
        roster.set(key, user.id);
      }
    }
    const sourceNames = new Set<string>();
    for (const show of records.events) for (const name of Array.isArray(show.staff) ? show.staff : []) if (typeof name === 'string' && name.trim()) sourceNames.add(name.trim());
    for (const setting of records.misc) if (['allowedTeamMembers', 'salesAssociates'].includes(String(setting._id)) && Array.isArray(setting.value)) {
      for (const name of setting.value) if (typeof name === 'string' && name.trim()) sourceNames.add(name.trim());
    }
    const importedUsers: any[] = [];
    const usedIds = new Set(existingUsers.map((user) => user.id));
    for (const name of sourceNames) {
      const key = normalizeName(name);
      if (roster.has(key)) continue;
      const id = legacyId('user', key);
      if (usedIds.has(id)) throw new Error('Legacy user ID collision');
      usedIds.add(id); roster.set(key, id);
      // Roster placeholders are not verified accounts and have no usable password.
      importedUsers.push({ id, username: `legacy_${id}`, email: `legacy-${id}@invalid.example`, displayName: name, fullName: name,
        description: '', birthdate: null, gender: null, phone: null, pfp: null, passwordHash: null,
        creationTime: now, lastActiveTime: now, role: 'member', status: 'pending', legacyImportId: migrationId });
    }
    const mappedEvents = records.events.map((show) => ({ ...legacyEventToV2(show, roster), _id: show._id, legacyImportId: migrationId }));
    if (new Set(mappedEvents.map((event) => event.id)).size !== mappedEvents.length) throw new Error('Legacy event ID collision');
    for (const event of mappedEvents) {
      const collision = existingEvents.find((existing) => existing.id === event.id || String(existing._id) === String(event._id) || existing.sourceShowId === event.sourceShowId);
      if (collision && collision.legacyImportId !== migrationId) throw new Error(`Existing v2 event conflicts with source show ${event.sourceShowId}`);
    }
    const sourceShowIds = new Set(records.events.map((show) => String(show._id)));
    const linkedOrphans = records.events.filter((show) => show.linkedId && !sourceShowIds.has(String(show.linkedId))).length;
    const financialOrphans = [...records.transactions, ...records.invoices].filter((record) => record.eventId && !sourceShowIds.has(String(record.eventId))).length;
    const rawTargets = { events: 'shows', transactions: 'transactions', invoices: 'invoices', misc: 'misc', pushsubscriptions: 'pushsubscriptions' };
    for (const [name, collection] of Object.entries(rawTargets)) {
      if (!records[name]!.length) continue;
      const conflicts = await target.collection(collection).countDocuments({ _id: { $in: records[name]!.map((record) => record._id) }, legacyImportId: { $ne: migrationId } });
      if (conflicts) throw new Error(`Existing v2 ${collection} records would conflict; nothing was copied`);
    }
    const existingSnapshots: Record<string, any[]> = {};
    for (const name of ['users', 'events', 'posts', 'notifications']) existingSnapshots[name] = await target.collection(name).find().toArray();
    const report = {
      source: 'prod', destination: 'v2', sourceCounts: Object.fromEntries(Object.entries(records).map(([name, docs]) => [name, docs.length])),
      mappedEvents: mappedEvents.length, rosterPlaceholders: importedUsers.length, preservedExistingUsers: existingUsers.length,
      linkedOrphans, financialOrphans, timezone: 'America/Toronto', dryRun: !apply,
    };
    console.log(JSON.stringify(report));
    if (apply) {
      for (const [name, collection] of Object.entries(rawTargets)) {
        if (records[name]!.length) await target.collection(collection).bulkWrite(records[name]!.map((record) => ({ updateOne: {
          filter: { _id: record._id }, update: { $setOnInsert: { ...record, legacyImportId: migrationId } }, upsert: true,
        } })));
      }
      if (importedUsers.length) await target.collection('users').bulkWrite(importedUsers.map((user) => ({ updateOne: { filter: { id: user.id }, update: { $setOnInsert: user }, upsert: true } })));
      if (mappedEvents.length) await target.collection('events').bulkWrite(mappedEvents.map((event) => ({ updateOne: { filter: { _id: event._id }, update: { $setOnInsert: event }, upsert: true } })));
      // Verify every source record and pre-existing v2 record survived byte-for-byte at the BSON field level.
      const ejson = mongoose.mongo.BSON.EJSON;
      for (const [name, collection] of Object.entries(rawTargets)) for (const record of records[name]!) {
        const copied = await target.collection(collection).findOne({ _id: record._id });
        for (const key of Object.keys(record)) if (ejson.stringify(copied?.[key]) !== ejson.stringify(record[key])) throw new Error(`Verification failed in ${collection}`);
      }
      for (const [name, snapshots] of Object.entries(existingSnapshots)) for (const before of snapshots) {
        const after = await target.collection(name).findOne({ _id: before._id });
        if (ejson.stringify(after) !== ejson.stringify(before)) throw new Error(`Existing v2 ${name} record changed`);
      }
      await target.collection('migrations').updateOne({ _id: migrationId as any }, { $set: { status: 'completed', completedAt: new Date().toISOString(), report } }, { upsert: true });
      console.log(JSON.stringify({ completed: true, migrationId, verifiedLegacyRecords: true, verifiedExistingV2Records: true }));
    }
  }
} catch (error) {
  // Validation messages contain only record IDs and collection names, never URI credentials or personal fields.
  console.error(error instanceof Error && error.name === 'Error' ? error.message : `Import failed (${error instanceof Error ? error.name : 'UnknownError'})`);
  process.exitCode = 1;
} finally { await Promise.all(connections.map((connection) => connection.close())); }
