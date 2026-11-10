import { test } from 'node:test';
import assert from 'node:assert/strict';
import { arrivalLead, arrivalTime, selectActiveShow, torontoDay, validArrivalLead } from './active-show.js';
import { createApp } from './app.js';
import { createDemoStore, DEMO_ADMIN_ID, DEMO_MEMBER_ID } from './demo-data.js';
import { createAuthToken } from './auth.js';

const show = (startsAt: string, endsAt: string, lead: number | null = null) => ({ startsAt, endsAt, arrivalAt: arrivalTime(startsAt, lead) });
test('arrival defaults to 30 minutes, accepts zero, and validates optional offsets', () => {
  assert.equal(arrivalLead(null), 30);
  assert.equal(arrivalLead(undefined), 30);
  assert.equal(arrivalLead(0), 0);
  assert.equal(arrivalTime('2026-10-09T15:00:00Z', null), '2026-10-09T14:30:00.000Z');
  assert.equal(arrivalTime('2026-10-09T15:00:00Z', 75), '2026-10-09T13:45:00.000Z');
  for (const value of [-1, 1441, 1.5, '30']) assert.equal(validArrivalLead(value), false);
});
test('active selection includes unfinished same-day, overnight, and cross-midnight arrivals', () => {
  const now = new Date('2026-10-10T04:10:00Z'); // 00:10 Toronto
  const overnight = show('2026-10-10T03:00:00Z', '2026-10-10T05:00:00Z');
  const next = show('2026-10-10T15:00:00Z', '2026-10-10T16:00:00Z');
  assert.equal(selectActiveShow([next, overnight], now), overnight);
  assert.equal(selectActiveShow([show('2026-10-09T15:00:00Z', '2026-10-09T16:00:00Z')], now), null);
  assert.equal(selectActiveShow([next], now), next);
  const tomorrowArrival = show('2026-10-10T04:15:00Z', '2026-10-10T05:00:00Z');
  assert.equal(selectActiveShow([tomorrowArrival], new Date('2026-10-10T03:50:00Z')), tomorrowArrival);
});
test('published standalone shows are active for non-attending members, with arrival settings', async () => {
  const store = createDemoStore();
  const startsAt = new Date(Date.now() - 5 * 60_000).toISOString();
  store.events = [{ id: 'abcd1234', title: 'Today performance', description: 'Public performance details', startsAt, endsAt: new Date(Date.now() + 60 * 60_000).toISOString(), location: 'Venue', capacity: 4, goingUserIds: [], noUserIds: [], status: 'published' }];
  const server = createApp(store).listen(0, '127.0.0.1');
  try {
    await new Promise<void>((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Missing test server address');
    const base = `http://127.0.0.1:${address.port}/api/v2`;
    const token = await createAuthToken({ id: DEMO_MEMBER_ID, role: 'member', status: 'approved' });
    const headers = { authorization: `Bearer ${token}` };
    const response = await fetch(`${base}/active-show`, { headers });
    assert.equal(response.status, 200);
    const { show: active } = await response.json() as any;
    assert.equal(active.id, 'abcd1234');
    assert.equal(active.arrivalLeadMinutes, 30);
    assert.equal(active.arrivalAt, arrivalTime(startsAt, 30));
    assert.equal(active.notes, 'Public performance details');
    const admin = await createAuthToken({ id: DEMO_ADMIN_ID, role: 'admin', status: 'approved' });
    const adminHeaders = { authorization: `Bearer ${admin}`, 'content-type': 'application/json' };
    assert.equal((await fetch(`${base}/events/abcd1234`, { method: 'PATCH', headers: adminHeaders, body: JSON.stringify({ arrivalLeadMinutes: -1 }) })).status, 400);
    assert.equal((await fetch(`${base}/events/abcd1234`, { method: 'PATCH', headers: adminHeaders, body: JSON.stringify({ arrivalLeadMinutes: 0 }) })).status, 200);
    const updated = await (await fetch(`${base}/active-show`, { headers })).json() as any;
    assert.equal(updated.show.arrivalAt, startsAt);
    assert.equal(updated.show.arrivalLeadMinutes, 0);
    store.events[0]!.status = 'draft';
    const sourceStart = new Date(Date.now() - 60_000);
    const sourceEnd = new Date(Date.now() + 60 * 60_000);
    const clock = (date: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(date);
    const createdSource = await fetch(`${base}/shows`, { method: 'POST', headers: adminHeaders, body: JSON.stringify({
      show: 'Scheduled active show', date: `${torontoDay(sourceStart.toISOString())}T00:00:00Z`, startTime: clock(sourceStart), endTime: clock(sourceEnd),
      clientName: 'Client', clientPhone: '555-0100', clientEmail: 'client@example.com', location: 'Stage', notes: 'PRIVATE BILLING NOTES', status: 'Confirmed', staff: [], gear: [], arrivalLeadMinutes: 45,
    }) });
    assert.equal(createdSource.status, 201);
    const { show: source } = await createdSource.json() as any;
    const unlinkedActive = await (await fetch(`${base}/active-show`, { headers })).json() as any;
    assert.equal(unlinkedActive.show.id, source._id);
    assert.equal(unlinkedActive.show.clientPhone, '555-0100');
    assert.equal(unlinkedActive.show.notes, '');
    const linked = await fetch(`${base}/events`, { method: 'POST', headers: adminHeaders, body: JSON.stringify({ sourceShowId: source._id, description: 'Public show notes' }) });
    assert.equal(linked.status, 201);
    const { event: linkedEvent } = await linked.json() as any;
    assert.equal(linkedEvent.arrivalLeadMinutes, 45);
    const linkedActive = await (await fetch(`${base}/active-show`, { headers })).json() as any;
    assert.equal(linkedActive.show.id, linkedEvent.id);
    assert.equal(linkedActive.show.clientName, 'Client');
    assert.equal(linkedActive.show.notes, 'Public show notes');
    assert.equal(linkedActive.show.arrivalLeadMinutes, 45);
    const original = store.events.find((event) => event.id === 'abcd1234')!;
    original.goingUserIds = [DEMO_MEMBER_ID, 'unregistered legacy performer'];
    original.noUserIds = [DEMO_ADMIN_ID, 'unregistered legacy no'];
    const secondSource = await fetch(`${base}/shows`, { method: 'POST', headers: adminHeaders, body: JSON.stringify({ show: 'Upgrade standalone', date: source.date, startTime: source.startTime, endTime: source.endTime, staff: [], status: 'Confirmed' }) });
    assert.equal(secondSource.status, 201);
    const { show: upgrade } = await secondSource.json() as any;
    const converted = await fetch(`${base}/events/abcd1234`, { method: 'PATCH', headers: adminHeaders, body: JSON.stringify({ sourceShowId: upgrade._id, preserveResponses: true }) });
    assert.equal(converted.status, 200);
    const upgradedEvent = (await converted.json() as any).event;
    assert.deepEqual(upgradedEvent.goingUserIds, [DEMO_MEMBER_ID, 'unregistered legacy performer']);
    assert.deepEqual(upgradedEvent.noUserIds, [DEMO_ADMIN_ID, 'unregistered legacy no']);
    const backed = await (await fetch(`${base}/shows/${upgrade._id}`, { headers: adminHeaders })).json() as any;
    const unrelated = await fetch(`${base}/shows/${upgrade._id}`, { method: 'PATCH', headers: adminHeaders, body: JSON.stringify({ ...backed.show, billingName: 'Billing update', staff: backed.show.staff }) });
    assert.equal(unrelated.status, 200);
    assert.deepEqual(original.goingUserIds, [DEMO_MEMBER_ID, 'unregistered legacy performer']);
    assert.deepEqual(original.noUserIds, [DEMO_ADMIN_ID, 'unregistered legacy no']);
  } finally { await new Promise<void>((resolve) => server.close(() => resolve())); }
});

test('explicit end dates preserve multi-day shows through linking and unrelated saves', async () => {
  const store = createDemoStore(); store.events = [];
  const server = createApp(store).listen(0, '127.0.0.1');
  try {
    await new Promise<void>((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
    const address = server.address(); if (!address || typeof address === 'string') throw new Error('Missing address');
    const base = `http://127.0.0.1:${address.port}/api/v2`;
    const token = await createAuthToken({ id: DEMO_ADMIN_ID, role: 'admin', status: 'approved' });
    const headers = { authorization: `Bearer ${token}`, 'content-type': 'application/json' };
    const original = { id: '9876abcd', title: 'Multi-day', description: '', startsAt: '2026-10-09T22:00:00.000Z', endsAt: '2026-10-12T23:00:00.000Z', location: 'Venue', capacity: null, goingUserIds: [DEMO_MEMBER_ID], noUserIds: [], status: 'published' as const };
    store.events.push(original);
    const payload = { show: original.title, date: '2026-10-09T00:00:00Z', endDate: '2026-10-12T00:00:00Z', startTime: '18:00', endTime: '19:00', status: 'Confirmed', staff: [] };
    assert.equal((await fetch(`${base}/shows`, { method: 'POST', headers, body: JSON.stringify({ ...payload, endDate: '2026-10-08T00:00:00Z' }) })).status, 400);
    const created = await fetch(`${base}/shows`, { method: 'POST', headers, body: JSON.stringify(payload) });
    assert.equal(created.status, 201);
    const { show } = await created.json() as any;
    const linked = await fetch(`${base}/events/9876abcd`, { method: 'PATCH', headers, body: JSON.stringify({ sourceShowId: show._id, preserveResponses: true }) });
    assert.equal(linked.status, 200);
    assert.equal(original.endsAt, '2026-10-12T23:00:00.000Z');
    const billing = await fetch(`${base}/shows/${show._id}`, { method: 'PATCH', headers, body: JSON.stringify({ billingName: 'New billing name' }) });
    assert.equal(billing.status, 200);
    assert.equal(original.endsAt, '2026-10-12T23:00:00.000Z');
    assert.equal(original.startsAt, '2026-10-09T22:00:00.000Z');
  } finally { await new Promise<void>((resolve) => server.close(() => resolve())); }
});

test('a draft Hub link suppresses confirmed scheduling fallback and client contact', async () => {
  const store = createDemoStore(); store.events = [];
  const server = createApp(store).listen(0, '127.0.0.1');
  try {
    await new Promise<void>((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
    const address = server.address(); if (!address || typeof address === 'string') throw new Error('Missing address');
    const base = `http://127.0.0.1:${address.port}/api/v2`;
    const admin = await createAuthToken({ id: DEMO_ADMIN_ID, role: 'admin', status: 'approved' });
    const member = await createAuthToken({ id: DEMO_MEMBER_ID, role: 'member', status: 'approved' });
    const headers = { authorization: `Bearer ${admin}`, 'content-type': 'application/json' };
    const sourceStart = new Date(Date.now() - 60_000), sourceEnd = new Date(Date.now() + 60 * 60_000);
    const clock = (date: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(date);
    const created = await fetch(`${base}/shows`, { method: 'POST', headers, body: JSON.stringify({ show: 'Draft linked show', date: `${torontoDay(sourceStart.toISOString())}T00:00:00Z`, startTime: clock(sourceStart), endTime: clock(sourceEnd), clientName: 'Private client', clientPhone: 'Private phone', status: 'Confirmed', isPublished: true }) });
    assert.equal(created.status, 201);
    const { show } = await created.json() as any;
    const linked = await fetch(`${base}/events`, { method: 'POST', headers, body: JSON.stringify({ sourceShowId: show._id, status: 'draft' }) });
    assert.equal(linked.status, 201);
    const active = await fetch(`${base}/active-show`, { headers: { authorization: `Bearer ${member}` } });
    assert.equal(active.status, 200);
    assert.deepEqual(await active.json(), { show: null });
  } finally { await new Promise<void>((resolve) => server.close(() => resolve())); }
});
