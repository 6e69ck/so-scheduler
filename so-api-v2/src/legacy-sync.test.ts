import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose from 'mongoose';
import { legacyEventToV2, normalizeName } from './legacy-sync.js';
import {
  assertDistinctNamespaces,
  assertProdCommandAllowed,
  planProdToV2Sync,
} from './legacy-sync.js';

const { ObjectId } = mongoose.Types;

test('legacyEventToV2 handles Toronto DST, equal times, endDate, and arrivalLeadMinutes', () => {
  const roster = new Map<string, string>([[normalizeName('Alice Wong'), 'u1']]);

  // Winter (EST = UTC-5) and equal start/end time rolls forward 1 day
  const winterId = new ObjectId();
  const winter = legacyEventToV2({
    _id: winterId,
    show: 'Winter Gala',
    date: new Date('2026-01-15T00:00:00.000Z'),
    startTime: '18:00',
    endTime: '18:00',
    location: 'Toronto',
    staff: ['Alice Wong'],
    neededPeople: 4,
    isPublished: true,
    status: 'Confirmed',
  }, roster);
  assert.equal(winter.startsAt, '2026-01-15T23:00:00.000Z');
  assert.equal(winter.endsAt, '2026-01-16T23:00:00.000Z');
  assert.equal(winter.arrivalLeadMinutes, null);
  assert.deepEqual(winter.goingUserIds, ['u1']);
  assert.equal(winter.status, 'published');

  // Summer (EDT = UTC-4), multi-day endDate, 1-digit hour, arrivalLeadMinutes
  const summerId = new ObjectId();
  const summer = legacyEventToV2({
    _id: summerId,
    show: 'Summer Festival',
    date: new Date('2026-07-10T00:00:00.000Z'),
    endDate: new Date('2026-07-12T00:00:00.000Z'),
    startTime: '9:30',
    endTime: '17:00',
    arrivalLeadMinutes: 45,
    staff: [],
    neededPeople: 0,
    isPublished: false,
    status: 'Planning',
  }, roster);
  assert.equal(summer.startsAt, '2026-07-10T13:30:00.000Z');
  assert.equal(summer.endsAt, '2026-07-12T21:00:00.000Z');
  assert.equal(summer.arrivalLeadMinutes, 45);
  assert.equal(summer.capacity, null);
  assert.equal(summer.status, 'draft');

  assert.throws(() => legacyEventToV2({
    _id: new ObjectId(),
    show: 'Bad Lead',
    date: new Date('2026-07-10T00:00:00.000Z'),
    startTime: '10:00',
    endTime: '11:00',
    arrivalLeadMinutes: 1500,
  }, roster));
});

test('planProdToV2Sync preserves local V2 edits, refreshes newer prod shows, advances counters, and preserves BSON/V2 data', () => {
  const showMissingId = new ObjectId();
  const showLocalEditId = new ObjectId();
  const showProdNewerId = new ObjectId();
  const invMissingId = new ObjectId();
  const invV2OnlyId = new ObjectId();
  const txId = new ObjectId();
  const pushId = new ObjectId();

  const prodCollections = {
    events: [
      {
        _id: showMissingId,
        show: 'New Prod Show',
        date: new Date('2027-02-03T00:00:00.000Z'),
        startTime: '10:00',
        endTime: '11:00',
        staff: ['New Legacy Member'],
        neededPeople: 2,
        paidBalance: 250,
        tips: 40,
        eventNumber: 37,
        isPublished: false,
        status: 'None',
        createdAt: new Date('2026-12-02T23:00:00.000Z'),
        updatedAt: new Date('2026-12-02T23:05:00.000Z'),
      },
      {
        _id: showLocalEditId,
        show: 'Edited In V2',
        date: new Date('2026-09-20T00:00:00.000Z'),
        startTime: '16:00',
        endTime: '16:15',
        staff: [],
        neededPeople: 2,
        isPublished: false,
        status: 'Confirmed',
        createdAt: new Date('2026-09-01T00:00:00.000Z'),
        updatedAt: new Date('2026-09-14T06:36:44.005Z'),
      },
      {
        _id: showProdNewerId,
        show: 'Updated In Prod',
        date: new Date('2026-10-10T00:00:00.000Z'),
        startTime: '14:00',
        endTime: '15:30',
        location: 'New Venue',
        staff: [],
        neededPeople: 6,
        isPublished: true,
        status: 'Confirmed',
        createdAt: new Date('2026-09-01T00:00:00.000Z'),
        updatedAt: new Date('2026-12-01T12:00:00.000Z'),
      },
    ],
    transactions: [
      {
        _id: txId,
        amount: 500,
        type: 'e-transfer',
        category: 'revenue',
        account: 'Bank',
        intent: 'payment',
        date: new Date('2026-10-01T00:00:00.000Z'),
        eventId: showProdNewerId,
      },
    ],
    invoices: [
      {
        _id: invMissingId,
        hash: 'a'.repeat(32),
        shortHash: 'ABC12',
        eventId: showMissingId,
        type: 'deposit',
        snapshot: { show: 'New Prod Show', totalPrice: 1000 },
        customLineItems: [],
        createdAt: new Date('2026-12-02T23:08:00.000Z'),
      },
    ],
    misc: [
      { _id: 'eventNumber', seq: 37, type: 'counter' },
    ],
    pushsubscriptions: [
      { _id: pushId, endpoint: 'https://push.example/1', keys: { p256dh: 'k1', auth: 'k2' }, userName: 'Nick' },
    ],
  };

  const v2Collections = {
    users: [
      { id: 'admin1', email: 'nickly88@pm.me', username: 'nick', displayName: 'Nick', fullName: 'Nick Admin', role: 'admin', status: 'active' },
    ],
    shows: [
      {
        _id: showLocalEditId,
        show: 'Edited In V2',
        date: new Date('2026-09-20T00:00:00.000Z'),
        startTime: '07:00',
        endTime: '08:15',
        staff: ['Nick'],
        neededPeople: 2,
        isPublished: true,
        status: 'Confirmed',
        v2EventId: 'local123',
        v2GoingUserIds: ['admin1'],
        v2NoUserIds: [],
        createdAt: new Date('2026-09-01T00:00:00.000Z'),
        updatedAt: new Date('2026-11-10T21:36:53.158Z'),
      },
      {
        _id: showProdNewerId,
        show: 'Old Title',
        date: new Date('2026-10-10T00:00:00.000Z'),
        startTime: '13:00',
        endTime: '14:00',
        location: 'Old Venue',
        staff: [],
        neededPeople: 4,
        isPublished: false,
        status: 'Planning',
        v2EventId: 'evprod99',
        v2GoingUserIds: ['admin1'],
        v2NoUserIds: [],
        createdAt: new Date('2026-09-01T00:00:00.000Z'),
        updatedAt: new Date('2026-10-01T00:00:00.000Z'),
      },
    ],
    events: [
      {
        _id: showLocalEditId,
        id: 'local123',
        title: 'Edited In V2',
        description: '',
        startsAt: '2026-09-20T11:00:00.000Z',
        endsAt: '2026-09-20T12:15:00.000Z',
        location: '',
        capacity: 2,
        goingUserIds: ['admin1'],
        noUserIds: [],
        sourceShowId: String(showLocalEditId),
        status: 'published',
      },
      {
        _id: showProdNewerId,
        id: 'evprod99',
        title: 'Old Title',
        description: 'Custom V2 note',
        startsAt: '2026-10-10T17:00:00.000Z',
        endsAt: '2026-10-10T18:00:00.000Z',
        location: 'Old Venue',
        capacity: 4,
        goingUserIds: ['admin1'],
        noUserIds: [],
        sourceShowId: String(showProdNewerId),
        status: 'published',
      },
    ],
    transactions: [{ ...prodCollections.transactions[0] }],
    invoices: [
      {
        _id: invV2OnlyId,
        hash: 'b'.repeat(32),
        shortHash: 'V2INV',
        v2Generated: true,
        eventId: showLocalEditId,
        type: 'remaining',
        snapshot: { show: 'Edited In V2', totalPrice: 500 },
      },
    ],
    misc: [{ _id: 'eventNumber', seq: 34, type: 'counter' }],
    pushsubscriptions: [{ ...prodCollections.pushsubscriptions[0] }],
    posts: [{ id: 'post1', type: 'info', title: 'Keep me' }],
    notifications: [{ id: 'n1', userId: 'admin1', title: 'Keep' }],
  };

  const plan = planProdToV2Sync({
    prodCollections,
    v2Collections,
    syncRunId: 'sync-test-1',
    dryRun: false,
    nowIso: '2026-12-11T12:00:00.000Z',
  });

  assert.equal(plan.report.rawSync.events.inserted, 1);
  assert.equal(plan.report.rawSync.events.updated, 1);
  assert.equal(plan.report.rawSync.events.preservedLocalEdits, 1);
  assert.equal(plan.report.rawSync.invoices.inserted, 1);
  assert.equal(plan.report.rawSync.misc.updated, 1);
  assert.equal(plan.report.newLegacyUsers, 1);
  assert.equal(plan.report.newMappedEvents, 1);
  assert.equal(plan.report.updatedMappedEvents, 1);

  const insertedShow = plan.operations.find((op) => op.collection === 'shows' && op.kind === 'insert');
  assert.equal(insertedShow?.doc?.paidBalance, 250);
  assert.equal(insertedShow?.doc?.tips, 40);

  const updatedShow = plan.operations.find((op) => op.collection === 'shows' && op.kind === 'update' && String(op.filter._id) === String(showProdNewerId));
  assert.equal(updatedShow?.set?.show, 'Updated In Prod');
  assert.deepEqual(updatedShow?.set?.v2GoingUserIds, ['admin1']);

  const updatedEvent = plan.operations.find((op) => op.collection === 'events' && op.kind === 'update');
  assert.equal(updatedEvent?.set?.title, 'Updated In Prod');
  assert.equal(updatedEvent?.set?.goingUserIds, undefined);

  const counterUpdate = plan.operations.find((op) => op.collection === 'misc' && op.kind === 'update');
  assert.equal(counterUpdate?.set?.seq, 37);

  // Locally edited show should not overwrite startTime/endTime
  const localEditWrite = plan.operations.find((op) => op.collection === 'shows' && String(op.filter._id) === String(showLocalEditId));
  assert.equal(localEditWrite, undefined);

  // Protected V2 docs include users, posts, notifications, and V2-only invoice
  assert.equal(plan.protectedPreExistingDocs.users?.length, 1);
  assert.equal(plan.protectedPreExistingDocs.invoices?.length, 1);
  assert.equal(plan.protectedPreExistingDocs.posts?.length, 1);
});

test('planProdToV2Sync rejects invoice hash collisions, unknown prod collections, and non-read prod commands', () => {
  assert.throws(() => planProdToV2Sync({
    prodCollections: {
      events: [],
      transactions: [],
      invoices: [{ _id: new ObjectId(), hash: 'x'.repeat(32), shortHash: 'SAME1' }],
      misc: [],
      pushsubscriptions: [],
    },
    v2Collections: {
      invoices: [{ _id: new ObjectId(), hash: 'y'.repeat(32), shortHash: 'SAME1' }],
    },
    syncRunId: 'sync-err',
    dryRun: true,
  }), /shortHash collision/);

  assert.throws(() => planProdToV2Sync({
    prodCollections: { surprises: [] },
    v2Collections: {},
    syncRunId: 'sync-err',
    dryRun: true,
  }), /Unknown prod collection/);

  assertProdCommandAllowed({ databaseName: 'prod', commandName: 'find' });
  assertProdCommandAllowed({ databaseName: 'prod', commandName: 'listCollections' });
  assert.throws(() => assertProdCommandAllowed({ databaseName: 'prod', commandName: 'insert' }), /Disallowed MongoDB command/);
  assert.throws(() => assertProdCommandAllowed({ databaseName: 'prod', commandName: 'createIndexes' }), /Disallowed MongoDB command/);
  assert.throws(() => assertDistinctNamespaces('prod', 'prod'), /namespaces must differ/);
});
