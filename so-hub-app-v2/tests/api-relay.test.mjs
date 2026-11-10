import assert from 'node:assert/strict';
import test from 'node:test';
import http from 'node:http';
import { createApiRelay } from '../dev/api-relay.cjs';

async function listen(server, t) {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => { server.closeAllConnections(); server.close(resolve); }));
  return server.address().port;
}
test('relay preserves API method, path, body, Bearer header, and response status', async (t) => {
  const upstream = http.createServer(async (req, res) => {
    let body = ''; for await (const chunk of req) body += chunk;
    assert.equal(req.url, '/api/v2/posts');
    assert.equal(req.method, 'POST');
    assert.equal(req.headers.authorization, 'Bearer test-jwt');
    assert.deepEqual(JSON.parse(body), { title: 'From the phone' });
    res.writeHead(201, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ post: { id: 'api-created' } }));
  });
  const upstreamPort = await listen(upstream, t);
  const relay = createApiRelay(upstreamPort);
  const metro = http.createServer((req, res) => relay(req, res, () => { res.end('Metro'); }));
  const port = await listen(metro, t);
  const response = await fetch(`http://127.0.0.1:${port}/api/v2/posts`, { method: 'POST', headers: { authorization: 'Bearer test-jwt', 'content-type': 'application/json' }, body: JSON.stringify({ title: 'From the phone' }) });
  assert.equal(response.status, 201);
  assert.equal((await response.json()).post.id, 'api-created');
  assert.equal(await (await fetch(`http://127.0.0.1:${port}/index.bundle`)).text(), 'Metro');
  assert.equal(await (await fetch(`http://127.0.0.1:${port}/api/v20`)).text(), 'Metro');
});
test('relay returns API denials and a clear 502 when the API is unavailable', async (t) => {
  const upstream = http.createServer((_req, res) => { res.writeHead(401, { 'content-type': 'application/json' }); res.end('{"error":"Sign in required"}'); });
  const upstreamPort = await listen(upstream, t);
  const relay = createApiRelay(upstreamPort);
  const port = await listen(http.createServer((req, res) => relay(req, res, () => res.end())), t);
  const denied = await fetch(`http://127.0.0.1:${port}/api/v2/bootstrap`);
  assert.equal(denied.status, 401);
  upstream.closeAllConnections(); await new Promise((resolve) => upstream.close(resolve));
  const offline = await fetch(`http://127.0.0.1:${port}/api/v2/bootstrap`);
  assert.equal(offline.status, 502);
  assert.match((await offline.json()).error, /development API is unavailable/);
});
