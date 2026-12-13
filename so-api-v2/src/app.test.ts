import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import { createApp } from './app.js';
import { assertAuthConfiguration, createAuthToken } from './auth.js';
import { DEMO_ADMIN_ID, DEMO_MEMBER_ID } from './demo-data.js';

let server: Server;
let base: string;
let memberToken: string;
let adminToken: string;
const bearer = (token: string) => ({ authorization: `Bearer ${token}` });

before(async () => {
  delete process.env.SO_V2_ALLOW_DEMO_AUTH;
  memberToken = await createAuthToken({ id: DEMO_MEMBER_ID, role: 'member', status: 'approved' });
  adminToken = await createAuthToken({ id: DEMO_ADMIN_ID, role: 'admin', status: 'approved' });
  server = createApp().listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Expected TCP address');
  base = `http://127.0.0.1:${address.port}`;
});
after(async () => { if (server) await new Promise<void>((resolve) => server.close(() => resolve())); });

test('member sees published content and can change RSVP', async () => {
  const bootstrap = await fetch(`${base}/api/v2/bootstrap`, { headers: bearer(memberToken) });
  assert.equal(bootstrap.status, 200);
  const data = await bootstrap.json() as any;
  assert.equal(data.currentUser.id, DEMO_MEMBER_ID);
  assert.ok(data.posts.length > 0);
  assert.ok(data.events.length > 0);
  assert.ok(data.notifications.length > 0);
  const id = data.events[1].id;
  const rsvp = await fetch(`${base}/api/v2/events/${id}/rsvp`, {
    method: 'POST', headers: { 'content-type': 'application/json', ...bearer(memberToken) }, body: JSON.stringify({ response: 'going' }),
  });
  assert.equal(rsvp.status, 200);
  assert.ok(((await rsvp.json()) as any).event.goingUserIds.includes(DEMO_MEMBER_ID));
});

test('member cannot publish; admin publication generates notification', async () => {
  const body = { type: 'info', title: 'A team update', description: 'Please read', body: '@mayachen See you there.' };
  const memberResult = await fetch(`${base}/api/v2/posts`, {
    method: 'POST', headers: { 'content-type': 'application/json', ...bearer(memberToken) }, body: JSON.stringify(body),
  });
  assert.equal(memberResult.status, 403);
  const adminResult = await fetch(`${base}/api/v2/posts`, {
    method: 'POST', headers: { 'content-type': 'application/json', ...bearer(adminToken) }, body: JSON.stringify(body),
  });
  assert.equal(adminResult.status, 201);
  assert.deepEqual(((await adminResult.json()) as any).post.mentionedUserIds, [DEMO_MEMBER_ID]);
  const notifications = await (await fetch(`${base}/api/v2/notifications`, { headers: bearer(memberToken) })).json() as any;
  assert.equal(notifications.notifications[0].priority, 'high');
});

test('admin-created accounts stay inactive until approval', async () => {
  const body = JSON.stringify({ username: 'newmember', displayName: 'New Member', fullName: 'New Member' });
  const anonymous = await fetch(`${base}/api/v2/users`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body,
  });
  assert.equal(anonymous.status, 401);
  const member = await fetch(`${base}/api/v2/users`, {
    method: 'POST', headers: { 'content-type': 'application/json', ...bearer(memberToken) }, body,
  });
  assert.equal(member.status, 403);
  const result = await fetch(`${base}/api/v2/users`, {
    method: 'POST', headers: { 'content-type': 'application/json', ...bearer(adminToken) }, body,
  });
  assert.equal(result.status, 201);
  const { user } = await result.json() as any;
  assert.match(user.id, /^[0-9a-f]{8}$/);
  assert.equal(user.status, 'inactive');
  const knownPassword = await fetch(`${base}/api/v2/auth/login`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: user.email, password: 'password123' }),
  });
  assert.equal(knownPassword.status, 401);
  const pendingToken = await createAuthToken({ id: user.id, role: 'member', status: 'pending' });
  const beforeApproval = await fetch(`${base}/api/v2/bootstrap`, { headers: bearer(pendingToken) });
  assert.equal(beforeApproval.status, 403);
  const approved = await fetch(`${base}/api/v2/users/${user.id}/status`, {
    method: 'PATCH', headers: { 'content-type': 'application/json', ...bearer(adminToken) },
    body: JSON.stringify({ status: 'approved' }),
  });
  assert.equal(approved.status, 200);
  assert.equal(((await approved.json()) as any).user.status, 'active');
});

test('production requires an explicit JWT secret after environment loading', () => {
  const oldNodeEnv = process.env.NODE_ENV;
  const oldSecret = process.env.JWT_SECRET;
  try {
    process.env.NODE_ENV = 'production';
    delete process.env.JWT_SECRET;
    assert.throws(() => assertAuthConfiguration(), /JWT_SECRET must be configured/);
    process.env.JWT_SECRET = 'test-only-secret';
    assert.doesNotThrow(() => assertAuthConfiguration());
  } finally {
    if (oldNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = oldNodeEnv;
    if (oldSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = oldSecret;
  }
});

test('protected routes reject missing and invalid credentials without demo fallback', async () => {
  const endpoints = [
    { path: '/api/v2/auth/me', method: 'GET' },
    { path: '/api/v2/bootstrap', method: 'GET' },
    { path: '/api/v2/posts', method: 'GET' },
    { path: '/api/v2/events', method: 'GET' },
    { path: '/api/v2/notifications', method: 'GET' },
    { path: '/api/v2/users/pending', method: 'GET' },
    { path: '/api/v2/events/e17a2026/rsvp', method: 'POST' },
    { path: '/api/v2/posts', method: 'POST' },
  ];
  for (const endpoint of endpoints) {
    const request = { method: endpoint.method, headers: { 'content-type': 'application/json' }, body: endpoint.method === 'POST' ? '{}' : undefined };
    assert.equal((await fetch(`${base}${endpoint.path}`, request)).status, 401, endpoint.path);
    assert.equal((await fetch(`${base}${endpoint.path}`, {
      ...request, headers: { ...request.headers, authorization: 'Bearer invalid', 'x-demo-user-id': DEMO_ADMIN_ID },
    })).status, 401, `${endpoint.path} invalid Bearer`);
    assert.equal((await fetch(`${base}${endpoint.path}`, {
      ...request, headers: { ...request.headers, 'x-demo-user-id': DEMO_ADMIN_ID },
    })).status, 401, `${endpoint.path} demo header disabled`);
  }
});

test('explicit demo opt-in works only without Authorization header', async () => {
  process.env.SO_V2_ALLOW_DEMO_AUTH = 'true';
  try {
    assert.equal((await fetch(`${base}/api/v2/auth/me`, { headers: { 'x-demo-user-id': DEMO_MEMBER_ID } })).status, 200);
    assert.equal((await fetch(`${base}/api/v2/auth/me`, {
      headers: { 'x-demo-user-id': DEMO_MEMBER_ID, authorization: 'Bearer invalid' },
    })).status, 401);
  } finally {
    delete process.env.SO_V2_ALLOW_DEMO_AUTH;
  }
});

test('registration never grants admin or resets an existing account', async () => {
  const candidate = {
    email: 'nickly88@pm.me', password: 'newsecurepassword', name: 'Nick Example',
    gender: 'unspecified', dateOfBirth: '1990-01-01',
  };
  const created = await fetch(`${base}/api/v2/auth/register`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(candidate),
  });
  assert.equal(created.status, 201);
  const { user } = await created.json() as any;
  assert.equal(user.role, 'member');
  const duplicate = await fetch(`${base}/api/v2/auth/register`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ...candidate, password: 'attacker-password' }),
  });
  assert.equal(duplicate.status, 409);
  const wrongPassword = await fetch(`${base}/api/v2/auth/login`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: candidate.email, password: 'attacker-password' }),
  });
  assert.equal(wrongPassword.status, 401);
});

test('seeded accounts require their stored password hash', async () => {
  const good = await fetch(`${base}/api/v2/auth/login`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'maya@soaringeagles.ca', password: 'password123' }),
  });
  assert.equal(good.status, 200);
  const bad = await fetch(`${base}/api/v2/auth/login`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'maya@soaringeagles.ca', password: 'wrong' }),
  });
  assert.equal(bad.status, 401);
});

test('user can register with email, name, gender, birthdate, and authenticate with JWT', async () => {
  // 1. Register
  const registerRes = await fetch(`${base}/api/v2/auth/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      email: 'johndoe@example.com',
      password: 'password123',
      name: 'John Doe',
      gender: 'male',
      dateOfBirth: '1996-08-24',
    }),
  });
  assert.equal(registerRes.status, 201);
  const regData = await registerRes.json() as any;
  assert.ok(regData.token);
  assert.equal(regData.user.email, 'johndoe@example.com');
  assert.equal(regData.user.fullName, 'John Doe');
  assert.equal(regData.user.gender, 'male');
  assert.equal(regData.user.birthdate, '1996-08-24');

  // 2. Login
  const loginRes = await fetch(`${base}/api/v2/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      email: 'johndoe@example.com',
      password: 'password123',
    }),
  });
  assert.equal(loginRes.status, 200);
  const loginData = await loginRes.json() as any;
  assert.ok(loginData.token);
  assert.equal(loginData.user.id, regData.user.id);

  // 3. Me endpoint with Bearer token
  const meRes = await fetch(`${base}/api/v2/auth/me`, {
    headers: { authorization: `Bearer ${loginData.token}` },
  });
  assert.equal(meRes.status, 200);
  const meData = await meRes.json() as any;
  assert.equal(meData.user.id, regData.user.id);

  // 4. Access bootstrap with Bearer token
  const bootstrapRes = await fetch(`${base}/api/v2/bootstrap`, {
    headers: { authorization: `Bearer ${loginData.token}` },
  });
  assert.equal(bootstrapRes.status, 403);
  assert.equal(meData.user.status, 'inactive');
  const approval = await fetch(`${base}/api/v2/users/${regData.user.id}/status`, {
    method: 'PATCH', headers: { 'content-type': 'application/json', ...bearer(adminToken) }, body: JSON.stringify({ status: 'active' }),
  });
  assert.equal(approval.status, 200);
  const approvedBootstrap = await fetch(`${base}/api/v2/bootstrap`, { headers: bearer(loginData.token) });
  assert.equal(approvedBootstrap.status, 200);
  const bootstrapData = await approvedBootstrap.json() as any;
  assert.equal(bootstrapData.currentUser.id, regData.user.id);
});

test('event details keep show and finance private while admin edits remain linked', async () => {
  const adminHeaders = { 'content-type': 'application/json', ...bearer(adminToken) };
  const showResponse = await fetch(`${base}/api/v2/shows`, {
    method: 'POST', headers: adminHeaders,
    body: JSON.stringify({
      show: 'Private client show', date: '2026-12-01T00:00:00.000Z', startTime: '10:00', endTime: '12:00',
      location: 'Toronto', clientName: 'Private Client', billingAddress: 'Secret address',
      totalPrice: 2500, surcharges: [{ name: 'Travel', value: '10%' }, { name: 'Equipment', value: '50' }],
      notes: 'Private notes', gear: ['drum'], staff: [], status: 'Confirmed',
    }),
  });
  assert.equal(showResponse.status, 201);
  const show = (await showResponse.json() as any).show;
  const eventResponse = await fetch(`${base}/api/v2/events`, {
    method: 'POST', headers: adminHeaders,
    body: JSON.stringify({
      title: 'Public performance', description: 'Everyone is welcome',
      startsAt: '2026-12-01T15:00:00.000Z', endsAt: '2026-12-01T17:00:00.000Z',
      location: 'Toronto', capacity: 8, sourceShowId: show._id,
    }),
  });
  assert.equal(eventResponse.status, 201);
  const event = (await eventResponse.json() as any).event;
  const memberDetail = await (await fetch(`${base}/api/v2/events/${event.id}`, { headers: bearer(memberToken) })).json() as any;
  assert.equal(memberDetail.event.title, 'Private client show');
  assert.equal(memberDetail.roster.going.length, 0);
  assert.ok(memberDetail.roster.pending.some((user: any) => user.id === DEMO_MEMBER_ID));
  assert.equal(memberDetail.admin, undefined);
  assert.equal(JSON.stringify(memberDetail).includes('Private Client'), false);
  assert.equal(JSON.stringify(memberDetail).includes('Secret address'), false);
  const memberList = await (await fetch(`${base}/api/v2/events`, { headers: bearer(memberToken) })).json() as any;
  assert.equal(JSON.stringify(memberList).includes('Private Client'), false);
  const memberBootstrap = await (await fetch(`${base}/api/v2/bootstrap`, { headers: bearer(memberToken) })).json() as any;
  assert.equal(JSON.stringify(memberBootstrap.events).includes('Private Client'), false);
  assert.ok(memberBootstrap.users.every((user: any) => Object.keys(user).every((key) => ['id', 'username', 'displayName'].includes(key))));
  assert.equal(memberBootstrap.currentUser.email, 'maya@soaringeagles.ca');

  const transactionResponse = await fetch(`${base}/api/v2/transactions`, {
    method: 'POST', headers: adminHeaders,
    body: JSON.stringify({
      amount: 500, type: 'e-transfer', category: 'revenue', account: 'Bank', intent: 'payment',
      date: '2026-12-01T15:00:00.000Z', eventId: event.id,
    }),
  });
  assert.equal(transactionResponse.status, 201);
  const invoiceResponse = await fetch(`${base}/api/v2/invoices`, {
    method: 'POST', headers: adminHeaders, body: JSON.stringify({ eventId: event.id, type: 'deposit' }),
  });
  assert.equal(invoiceResponse.status, 201);
  const generated = await invoiceResponse.json() as any;
  assert.equal(generated.publicUrl, `/api/v2/invoices/public/${generated.invoice.hash}/view`);
  const publicJson = await (await fetch(`${base}/api/v2/invoices/public/${generated.invoice.hash}`)).json() as any;
  assert.equal(publicJson.invoice.snapshot.notes, undefined);
  assert.equal(publicJson.invoice.snapshot.staff, undefined);
  assert.equal(publicJson.invoice.totalDue, 700);
  const publicView = await fetch(`${base}${generated.publicUrl}`);
  assert.equal(publicView.status, 200);
  const publicHtml = await publicView.text();
  assert.equal(publicHtml.includes('Private notes'), false);
  assert.equal(publicHtml.includes('The <span class="pink">Soaring Eagles</span>'), true);
  assert.equal(publicHtml.includes('Terms and Conditions'), true);
  assert.equal(publicHtml.includes('CONTRACT AGREEMENT'), true);
  assert.equal(publicHtml.includes('Print'), true);
  assert.equal((await fetch(`${base}/api/v2/invoices/public/logo.jpg`)).status, 200);
  assert.equal((await fetch(`${base}/api/v2/invoices/public/not-a-valid-hash/view`)).status, 404);
  const remainingResponse = await fetch(`${base}/api/v2/invoices`, {
    method: 'POST', headers: adminHeaders, body: JSON.stringify({ eventId: event.id, type: 'remaining' }),
  });
  const remaining = await remainingResponse.json() as any;
  const remainingPublic = await (await fetch(`${base}/api/v2/invoices/public/${remaining.invoice.hash}`)).json() as any;
  assert.equal(remainingPublic.invoice.totalDue, 2100);
  const oldPublic = await (await fetch(`${base}/api/v2/invoices/public/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb`)).json() as any;
  assert.equal(oldPublic.invoice.shortHash, null);
  assert.equal(oldPublic.invoice.totalDue, 75);
  assert.equal(oldPublic.invoice.snapshot.notes, undefined);
  const customResponse = await fetch(`${base}/api/v2/invoices`, {
    method: 'POST', headers: adminHeaders,
    body: JSON.stringify({
      eventId: event.id, type: 'custom', customTotal: 0,
      customLineItems: [{ description: 'Replacement part', amount: 125 }],
    }),
  });
  assert.equal(customResponse.status, 201);
  const custom = await customResponse.json() as any;
  const customPublic = await (await fetch(`${base}/api/v2/invoices/public/${custom.invoice.hash}`)).json() as any;
  assert.equal(customPublic.invoice.totalDue, 125);
  assert.equal(customPublic.invoice.lineItems[0].description, 'Replacement part');
  const adminDetail = await (await fetch(`${base}/api/v2/events/${event.id}`, { headers: bearer(adminToken) })).json() as any;
  assert.equal(adminDetail.admin.show.clientName, 'Private Client');
  assert.equal(adminDetail.admin.transactions.length, 1);
  assert.equal(adminDetail.admin.invoices.length, 3);

  const edit = await fetch(`${base}/api/v2/shows/${show._id}`, {
    method: 'PATCH', headers: adminHeaders, body: JSON.stringify({ show: 'Updated public performance', gear: ['drum', 'cymbals'] }),
  });
  assert.equal(edit.status, 200);
  const updated = await (await fetch(`${base}/api/v2/events/${event.id}`, { headers: bearer(memberToken) })).json() as any;
  assert.equal(updated.event.title, 'Updated public performance');
  const feedPost = await fetch(`${base}/api/v2/posts`, {
    method: 'POST', headers: adminHeaders,
    body: JSON.stringify({ type: 'event', title: 'Updated public performance', description: '', body: 'Join us.', eventId: event.id }),
  });
  assert.equal(feedPost.status, 201);
  const post = (await feedPost.json() as any).post;
  assert.equal(post.eventId, event.id);

  assert.equal((await fetch(`${base}/api/v2/shows/${show._id}`, { headers: bearer(memberToken) })).status, 403);
  assert.equal((await fetch(`${base}/api/v2/transactions`, { headers: bearer(memberToken) })).status, 403);
  assert.equal((await fetch(`${base}/api/v2/invoices`, { headers: bearer(memberToken) })).status, 403);
  assert.equal((await fetch(`${base}/api/v2/invoices/${custom.invoice._id}`, { method: 'DELETE', headers: bearer(memberToken) })).status, 403);
  const deleteInvoiceRes = await fetch(`${base}/api/v2/invoices/${custom.invoice._id}`, { method: 'DELETE', headers: bearer(adminToken) });
  assert.equal(deleteInvoiceRes.status, 200);
  assert.equal((await fetch(`${base}/api/v2/invoices/${custom.invoice._id}`, { method: 'DELETE', headers: bearer(adminToken) })).status, 404);
  assert.equal((await fetch(`${base}/api/v2/invoices/public/${custom.invoice.hash}`)).status, 404);
  assert.equal((await fetch(`${base}/api/v2/events/${event.id}`)).status, 401);

  const deleted = await fetch(`${base}/api/v2/events/${event.id}`, { method: 'DELETE', headers: bearer(adminToken) });
  assert.equal(deleted.status, 200);
  const afterDelete = await (await fetch(`${base}/api/v2/bootstrap`, { headers: bearer(memberToken) })).json() as any;
  assert.equal(afterDelete.events.some((item: any) => item.id === event.id), false);
  assert.equal(afterDelete.posts.some((item: any) => item.id === post.id), false);
  assert.equal(afterDelete.notifications.some((item: any) => item.postId === post.id), false);
  assert.equal((await fetch(`${base}/api/v2/shows/${show._id}`, { headers: bearer(adminToken) })).status, 200);
});

test('show edits keep Toronto wall-clock time across daylight saving changes', async () => {
  const headers = { 'content-type': 'application/json', ...bearer(adminToken) };
  const created = await fetch(`${base}/api/v2/shows`, {
    method: 'POST', headers,
    body: JSON.stringify({ show: 'DST show', date: '2027-03-14T00:00:00.000Z', startTime: '03:30', endTime: '05:30' }),
  });
  assert.equal(created.status, 201);
  const show = (await created.json() as any).show;
  const linked = await fetch(`${base}/api/v2/events`, {
    method: 'POST', headers,
    body: JSON.stringify({ title: 'DST show', startsAt: '2027-03-14T07:30:00.000Z', endsAt: '2027-03-14T09:30:00.000Z', sourceShowId: show._id }),
  });
  assert.equal(linked.status, 201);
  const event = (await linked.json() as any).event;
  const edited = await fetch(`${base}/api/v2/shows/${show._id}`, {
    method: 'PATCH', headers, body: JSON.stringify({ startTime: '03:45' }),
  });
  assert.equal(edited.status, 200);
  const detail = await (await fetch(`${base}/api/v2/events/${event.id}`, { headers: bearer(memberToken) })).json() as any;
  assert.equal(detail.event.startsAt, '2027-03-14T07:45:00.000Z');
  const nonexistent = await fetch(`${base}/api/v2/shows/${show._id}`, {
    method: 'PATCH', headers, body: JSON.stringify({ startTime: '02:30' }),
  });
  assert.equal(nonexistent.status, 400);
});

test('new shows receive increasing event numbers and linked shows inherit parent number', async () => {
  const headers = { 'content-type': 'application/json', ...bearer(adminToken) };
  const make = async (show: string, linkedId?: string) => {
    const response = await fetch(`${base}/api/v2/shows`, {
      method: 'POST', headers,
      body: JSON.stringify({ show, date: '2027-05-15T00:00:00.000Z', startTime: '10:00', endTime: '11:00', linkedId }),
    });
    assert.equal(response.status, 201);
    return (await response.json() as any).show;
  };
  const parent = await make('Numbered show A');
  const next = await make('Numbered show B');
  const child = await make('Linked show', parent._id);
  assert.equal(next.eventNumber, parent.eventNumber + 1);
  assert.equal(child.eventNumber, parent.eventNumber);
});

test('legacy staff edits and Hub RSVPs keep both rosters in sync', async () => {
  const headers = { 'content-type': 'application/json', ...bearer(adminToken) };
  const created = await fetch(`${base}/api/v2/shows`, {
    method: 'POST', headers,
    body: JSON.stringify({
      show: 'Staff sync show', date: '2027-06-01T00:00:00.000Z',
      startTime: '10:00', endTime: '11:00', staff: ['mayachen'],
    }),
  });
  assert.equal(created.status, 201);
  const show = (await created.json() as any).show;
  const linked = await fetch(`${base}/api/v2/events`, {
    method: 'POST', headers, body: JSON.stringify({ sourceShowId: show._id }),
  });
  assert.equal(linked.status, 201);
  const event = (await linked.json() as any).event;
  assert.deepEqual(event.goingUserIds, [DEMO_MEMBER_ID]);

  const staffEdit = await fetch(`${base}/api/v2/shows/${show._id}`, {
    method: 'PATCH', headers, body: JSON.stringify({ staff: ['Alex Rivera'] }),
  });
  assert.equal(staffEdit.status, 200);
  const afterEdit = await (await fetch(`${base}/api/v2/events/${event.id}`, { headers: bearer(memberToken) })).json() as any;
  assert.deepEqual(afterEdit.roster.going.map((user: any) => user.displayName), ['Alex Rivera']);
  assert.ok(afterEdit.roster.pending.some((user: any) => user.id === DEMO_MEMBER_ID));

  const rsvp = await fetch(`${base}/api/v2/events/${event.id}/rsvp`, {
    method: 'POST', headers: { 'content-type': 'application/json', ...bearer(memberToken) },
    body: JSON.stringify({ response: 'going' }),
  });
  assert.equal(rsvp.status, 200);
  const afterRsvp = await (await fetch(`${base}/api/v2/shows/${show._id}`, { headers: bearer(adminToken) })).json() as any;
  assert.deepEqual(afterRsvp.show.staff, ['Alex Rivera', 'Maya Chen']);
  assert.deepEqual(afterRsvp.show.v2GoingUserIds, ['98d42b6f', DEMO_MEMBER_ID]);

  const unknown = await fetch(`${base}/api/v2/shows/${show._id}`, {
    method: 'PATCH', headers, body: JSON.stringify({ staff: ['No Such Member'] }),
  });
  assert.equal(unknown.status, 400);
  assert.match((await unknown.json() as any).error, /Unknown staff member/);
  const duplicateName = await fetch(`${base}/api/v2/users`, {
    method: 'POST', headers,
    body: JSON.stringify({ username: 'duplicate_maya', displayName: 'Maya Chen', fullName: 'Another Maya' }),
  });
  assert.equal(duplicateName.status, 201);
  const ambiguous = await fetch(`${base}/api/v2/shows/${show._id}`, {
    method: 'PATCH', headers, body: JSON.stringify({ staff: ['Maya Chen'] }),
  });
  assert.equal(ambiguous.status, 400);
  assert.match((await ambiguous.json() as any).error, /Ambiguous staff member/);
});


test('staffing target does not prevent additional members joining a show', async () => {
  const created = await fetch(`${base}/api/v2/events`, {
    method: 'POST', headers: { 'content-type': 'application/json', ...bearer(adminToken) },
    body: JSON.stringify({ title: 'Advisory staffing regression', description: '', startsAt: '2026-10-09T14:00:00Z', endsAt: '2026-10-09T16:00:00Z', location: 'Toronto', capacity: 1 }),
  });
  assert.equal(created.status, 201);
  const { event } = await created.json() as any;
  try {
    for (const token of [adminToken, memberToken]) {
      const response = await fetch(`${base}/api/v2/events/${event.id}/rsvp`, {
        method: 'POST', headers: { 'content-type': 'application/json', ...bearer(token) }, body: JSON.stringify({ response: 'going' }),
      });
      assert.equal(response.status, 200);
      const data = await response.json() as any;
      assert.equal(data.event.capacity, 1);
      if (token === memberToken) {
        assert.ok(data.event.goingUserIds.includes(DEMO_MEMBER_ID));
        assert.equal(data.event.goingUserIds.length, 2);
      }
    }
  } finally { await fetch(`${base}/api/v2/events/${event.id}`, { method: 'DELETE', headers: bearer(adminToken) }); }
});

test('admin can re-notify show to members with notifications enabled; members cannot', async () => {
  const created = await fetch(`${base}/api/v2/events`, {
    method: 'POST', headers: { 'content-type': 'application/json', ...bearer(adminToken) },
    body: JSON.stringify({ title: 'Gala Night Show', description: 'Annual gala', startsAt: '2026-11-20T19:00:00Z', endsAt: '2026-11-20T22:00:00Z', location: 'Roy Thomson Hall', capacity: 5 }),
  });
  assert.equal(created.status, 201);
  const { event } = await created.json() as any;

  try {
    // Non-admin attempt should be forbidden
    const forbidden = await fetch(`${base}/api/v2/events/${event.id}/re-notify`, {
      method: 'POST', headers: { 'content-type': 'application/json', ...bearer(memberToken) },
    });
    assert.equal(forbidden.status, 403);

    // Register push token for member
    const registerToken = await fetch(`${base}/api/v2/push-tokens`, {
      method: 'POST', headers: { 'content-type': 'application/json', ...bearer(memberToken) },
      body: JSON.stringify({ token: 'ExponentPushToken[demo-test-token-1]', platform: 'ios' }),
    });
    assert.equal(registerToken.status, 200);

    // Admin re-notifies
    const renotify = await fetch(`${base}/api/v2/events/${event.id}/re-notify`, {
      method: 'POST', headers: { 'content-type': 'application/json', ...bearer(adminToken) },
    });
    assert.equal(renotify.status, 200);
    const result = await renotify.json() as any;
    assert.equal(result.success, true);
    assert.equal(result.notifiedCount, 1);
    assert.ok(result.inAppCount > 0);
    assert.match(result.title, /^Show reminder: Gala Night Show/);
    assert.match(result.body, /Gala Night Show/);

    // Member receives the in-app notification
    const notificationsRes = await fetch(`${base}/api/v2/notifications`, { headers: bearer(memberToken) });
    const notifs = await notificationsRes.json() as any;
    const reminderNotif = notifs.notifications.find((n: any) => n.eventId === event.id);
    assert.ok(reminderNotif);
    assert.equal(reminderNotif.title, 'Show reminder: Gala Night Show');
    assert.equal(reminderNotif.priority, 'high');
  } finally {
    await fetch(`${base}/api/v2/events/${event.id}`, { method: 'DELETE', headers: bearer(adminToken) });
    await fetch(`${base}/api/v2/push-tokens`, {
      method: 'DELETE', headers: { 'content-type': 'application/json', ...bearer(memberToken) },
      body: JSON.stringify({ token: 'ExponentPushToken[demo-test-token-1]' }),
    });
  }
});

