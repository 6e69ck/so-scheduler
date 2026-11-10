import assert from 'node:assert/strict';
import test from 'node:test';
import { ApiClient } from '../src/lib/api-client.ts';
import { HubSession, TOKEN_KEY } from '../src/lib/session.ts';
import { resolveApiOrigin } from '../src/lib/api-config.ts';

const bootstrap = { currentUser: { id: '12345678', role: 'member', status: 'approved' }, users: [], posts: [{ id: 'api-post' }], events: [], notifications: [] };
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
function storage(token) {
  const values = new Map(token ? [[TOKEN_KEY, token]] : []);
  return { values, async getItem(key) { return values.get(key) ?? null; }, async setItem(key, value) { values.set(key, value); }, async removeItem(key) { values.delete(key); } };
}

test('no token means no bootstrap fetch or protected content', async () => {
  const session = new HubSession(new ApiClient('https://api.example.com', () => { throw new Error('must not fetch'); }), storage());
  assert.deepEqual(session.getSnapshot(), { status: 'loading' });
  await session.restore();
  assert.deepEqual(session.getSnapshot(), { status: 'signedOut' });
});
test('a stored token does not grant access before the API responds', async () => {
  let release;
  const session = new HubSession(new ApiClient('https://api.example.com', () => new Promise((resolve) => { release = resolve; })), storage('jwt'));
  const restoring = session.restore();
  await new Promise(setImmediate);
  assert.deepEqual(session.getSnapshot(), { status: 'loading' });
  release(json(bootstrap));
  await restoring;
  assert.equal(session.getSnapshot().status, 'authenticated');
  assert.equal(session.getSnapshot().data.posts[0].id, 'api-post');
});
test('old local mock tokens are discarded instead of signing in', async () => {
  const saved = storage('mock_12345678');
  const session = new HubSession(new ApiClient(null), saved);
  await session.restore();
  assert.equal(session.getSnapshot().status, 'signedOut');
  assert.equal(saved.values.has(TOKEN_KEY), false);
});
test('expired tokens and denied membership cannot expose the hub', async () => {
  for (const status of [401, 403]) {
    const saved = storage('jwt');
    const session = new HubSession(new ApiClient('https://api.example.com', async () => json({ error: 'Denied' }, status)), saved);
    await session.restore();
    assert.equal(session.getSnapshot().status, 'signedOut');
    assert.equal(saved.values.has(TOKEN_KEY), false);
  }
});
test('an unavailable API shows an error and retry validates the saved token', async () => {
  let online = false;
  const saved = storage('jwt');
  const session = new HubSession(new ApiClient('https://api.example.com', async () => { if (!online) throw new Error('offline'); return json(bootstrap); }), saved);
  await session.restore();
  assert.equal(session.getSnapshot().status, 'error');
  assert.equal(session.getSnapshot().data, undefined);
  assert.equal(saved.values.get(TOKEN_KEY), 'jwt');
  online = true;
  await session.restore();
  assert.equal(session.getSnapshot().status, 'authenticated');
});
test('sign-in uses Bearer bootstrap and cannot succeed with only a login token', async () => {
  const saved = storage();
  let approved = false;
  const session = new HubSession(new ApiClient('https://api.example.com', async (url, options) => {
    assert.equal(options.headers['x-demo-user-id'], undefined);
    if (url.endsWith('/auth/login')) return json({ token: 'real-jwt' });
    assert.equal(options.headers.authorization, 'Bearer real-jwt');
    return approved ? json(bootstrap) : json({ error: 'Awaiting approval' }, 403);
  }), saved);
  await assert.rejects(session.login('member@example.com', 'password'), /Awaiting approval/);
  assert.equal(session.getSnapshot().status, 'signedOut');
  assert.equal(saved.values.has(TOKEN_KEY), false);
  approved = true;
  await session.login('member@example.com', 'password');
  assert.equal(session.getSnapshot().status, 'authenticated');
  assert.equal(saved.values.get(TOKEN_KEY), 'real-jwt');
});
test('failed RSVP and post requests do not create local records', async () => {
  const session = new HubSession(new ApiClient('https://api.example.com', async (url) => url.endsWith('/bootstrap') ? json(bootstrap) : json({ error: 'Unavailable' }, 503)), storage('jwt'));
  await session.restore();
  const before = session.getSnapshot();
  await assert.rejects(session.rsvp('event-id', 'going'), /Unavailable/);
  await assert.rejects(session.createPost({ type: 'info', title: 'Test', body: 'Body' }), /Unavailable/);
  assert.equal(session.getSnapshot(), before);
});
test('logout clears content immediately and stale requests cannot restore it', async () => {
  let release;
  const saved = storage('jwt');
  const session = new HubSession(new ApiClient('https://api.example.com', () => new Promise((resolve) => { release = resolve; })), saved);
  const restoring = session.restore();
  await new Promise(setImmediate);
  await session.logout();
  assert.deepEqual(session.getSnapshot(), { status: 'signedOut' });
  release(json(bootstrap));
  await restoring;
  assert.equal(session.getSnapshot().status, 'signedOut');
  assert.equal(saved.values.has(TOKEN_KEY), false);
});
test('authenticated requests rejected with 401 revoke the visible session', async () => {
  const saved = storage('jwt');
  const session = new HubSession(new ApiClient('https://api.example.com', async (url) => url.endsWith('/bootstrap') ? json(bootstrap) : json({ error: 'Expired' }, 401)), saved);
  await session.restore();
  await assert.rejects(session.rsvp('event', 'going'), /Expired/);
  assert.equal(session.getSnapshot().status, 'signedOut');
  assert.equal(saved.values.has(TOKEN_KEY), false);
});
test('development uses the Metro origin, including HTTPS tunnel hosts', () => {
  assert.equal(resolveApiOrigin({ development: true, hostUri: 'dev.exp.direct' }), 'https://dev.exp.direct');
  assert.equal(resolveApiOrigin({ development: true, hostUri: 'exp://dev.exp.direct:80' }), 'https://dev.exp.direct');
  assert.equal(resolveApiOrigin({ development: true, hostUri: '192.168.1.10:8081' }), 'http://192.168.1.10:8081');
  assert.equal(resolveApiOrigin({ development: false, hostUri: 'dev.exp.direct' }), null);
  assert.equal(resolveApiOrigin({ development: false, configuredUrl: 'https://api.example.com/' }), 'https://api.example.com');
  assert.equal(resolveApiOrigin({ development: true, configuredUrl: 'https://api.example.com/api/v2' }), null);
});
test('standalone event creation does not publish a feed post until explicitly requested', async () => {
  const paths = [];
  const event = { id: 'e1234567', title: 'Workshop', description: '', startsAt: '2026-11-22T15:00:00.000Z', endsAt: '2026-11-22T17:00:00.000Z', location: 'Studio', capacity: null, goingUserIds: [], noUserIds: [], status: 'published' };
  const session = new HubSession(new ApiClient('https://api.example.com', async (url, options) => {
    const path = new URL(url).pathname;
    if (path.endsWith('/bootstrap')) return json(bootstrap);
    assert.equal(options.headers.authorization, 'Bearer jwt');
    paths.push(path);
    if (path.endsWith('/events')) return json({ event }, 201);
    if (path.endsWith('/posts')) return json({ post: { id: 'p1234567', type: 'event', eventId: event.id } }, 201);
    throw new Error(`Unexpected ${path}`);
  }), storage('jwt'));
  await session.restore();
  await session.createEvent({ title: event.title, description: '', startsAt: event.startsAt, endsAt: event.endsAt, location: event.location, capacity: null });
  assert.deepEqual(paths, ['/api/v2/events']);
  assert.equal(session.getSnapshot().data.events[0].id, event.id);
  await session.createPost({ type: 'event', title: event.title, body: 'Join us', eventId: event.id });
  assert.deepEqual(paths, ['/api/v2/events', '/api/v2/posts']);
});
