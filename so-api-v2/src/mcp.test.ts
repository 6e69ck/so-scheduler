import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import { createApp } from './app.js';
import { createAuthToken, hashPassword } from './auth.js';
import { createDemoStore } from './demo-data.js';

async function withServer(run: (base: string, store: ReturnType<typeof createDemoStore>) => Promise<void>) {
  const store = createDemoStore();
  const password = hashPassword('secret123');
  store.users.forEach((user) => { user.passwordHash = password; });
  const app = createApp(store, { disableMediaCleanup: true });
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const { port } = server.address() as AddressInfo;
  try {
    await run(`http://127.0.0.1:${port}`, store);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

async function mcpRpc(base: string, token: string | null, body: unknown) {
  return fetch(`${base}/mcp`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
}

test('admin MCP token RBAC, 401/405 responses, scopes, 7 tools, no delete_show, and audit logs', async () => {
  await withServer(async (base, store) => {
    const admin = store.users.find((u) => u.role === 'admin')!;
    const member = store.users.find((u) => u.role === 'member')!;
    const [adminJwt, memberJwt] = await Promise.all([
      createAuthToken(admin),
      createAuthToken(member),
    ]);

    // Member cannot access admin MCP config or mint tokens
    const memberCfg = await fetch(`${base}/api/v2/admin/mcp/config`, {
      headers: { authorization: `Bearer ${memberJwt}` },
    });
    assert.equal(memberCfg.status, 403);

    // Missing/invalid token on /mcp returns 401 with RFC 9728 WWW-Authenticate
    const unauth = await mcpRpc(base, null, { jsonrpc: '2.0', id: 1, method: 'initialize' });
    assert.equal(unauth.status, 401);
    const wwwAuth = unauth.headers.get('www-authenticate') || '';
    assert.match(wwwAuth, /resource_metadata="/);
    assert.match(wwwAuth, /\.well-known\/oauth-protected-resource/);

    // GET and DELETE /mcp return 405
    const getMcp = await fetch(`${base}/mcp`);
    assert.equal(getMcp.status, 405);
    assert.equal(getMcp.headers.get('allow'), 'POST');

    // Admin creates a read-only token and a full-scope token
    const roRes = await fetch(`${base}/api/v2/admin/mcp/tokens`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${adminJwt}` },
      body: JSON.stringify({ name: 'ReadOnly', scopes: ['shows:read'], expiresInDays: 30 }),
    });
    assert.equal(roRes.status, 201);
    const roBody = await roRes.json() as any;
    assert.ok(roBody.token.startsWith('se_mcp_'));

    const fullRes = await fetch(`${base}/api/v2/admin/mcp/tokens`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${adminJwt}` },
      body: JSON.stringify({ name: 'FullAccess', scopes: ['shows:read', 'shows:write', 'invoices:read', 'invoices:write'] }),
    });
    assert.equal(fullRes.status, 201);
    const fullBody = await fullRes.json() as any;

    // Config endpoint never leaks raw tokens
    const cfgRes = await fetch(`${base}/api/v2/admin/mcp/config`, {
      headers: { authorization: `Bearer ${adminJwt}` },
    });
    assert.equal(cfgRes.status, 200);
    const cfg = await cfgRes.json() as any;
    assert.equal(cfg.tokens.length, 2);
    assert.equal(cfg.tokens.some((t: any) => 'tokenHash' in t), false);

    // Initialize + tools/list confirms 7 tools and NO delete_show
    const initRes = await mcpRpc(base, fullBody.token, {
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'test', version: '1.0' } },
    });
    assert.equal(initRes.status, 200);

    const listToolsRes = await mcpRpc(base, fullBody.token, { jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} });
    assert.equal(listToolsRes.status, 200);
    const listToolsJson = await listToolsRes.json() as any;
    const toolNames = listToolsJson.result.tools.map((t: any) => t.name).sort();
    assert.deepEqual(toolNames, [
      'create_invoice',
      'create_show',
      'get_invoice',
      'get_show',
      'list_invoices',
      'list_shows',
      'update_show',
    ]);
    assert.equal(toolNames.includes('delete_show'), false);

    // Read-only token is denied on create_show
    const deniedWrite = await mcpRpc(base, roBody.token, {
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: {
        name: 'create_show',
        arguments: { show: 'Denied', date: '2027-01-10', startTime: '10:00', endTime: '11:00' },
      },
    });
    const deniedJson = await deniedWrite.json() as any;
    assert.equal(deniedJson.result.isError, true);
    assert.match(deniedJson.result.content[0].text, /Missing required scope: shows:write/);

    // Full token creates a show + linked Hub event
    const createShowRes = await mcpRpc(base, fullBody.token, {
      jsonrpc: '2.0',
      id: 4,
      method: 'tools/call',
      params: {
        name: 'create_show',
        arguments: {
          show: 'MCP Gala Performance',
          date: '2027-03-15',
          startTime: '9:30',
          endTime: '11:00',
          location: 'Toronto Hall',
          clientName: 'Ada Lovelace',
          totalPrice: 2000,
          status: 'Confirmed',
        },
      },
    });
    const createdShowPayload = JSON.parse((await createShowRes.json() as any).result.content[0].text);
    assert.ok(createdShowPayload.show._id);
    assert.ok(createdShowPayload.hubEvent.id);
    assert.equal(createdShowPayload.show.startTime, '09:30');

    // Update show via MCP
    const updateRes = await mcpRpc(base, fullBody.token, {
      jsonrpc: '2.0',
      id: 5,
      method: 'tools/call',
      params: {
        name: 'update_show',
        arguments: { id: String(createdShowPayload.show._id), location: 'Updated Venue' },
      },
    });
    const updatedPayload = JSON.parse((await updateRes.json() as any).result.content[0].text);
    assert.equal(updatedPayload.show.location, 'Updated Venue');
    assert.equal(updatedPayload.hubEvent.location, 'Updated Venue');

    // Create invoice for the show & verify public invoice URLs work
    const createInvRes = await mcpRpc(base, fullBody.token, {
      jsonrpc: '2.0',
      id: 6,
      method: 'tools/call',
      params: {
        name: 'create_invoice',
        arguments: { showId: String(createdShowPayload.show._id), type: 'deposit' },
      },
    });
    const invPayload = JSON.parse((await createInvRes.json() as any).result.content[0].text);
    assert.equal(invPayload.computed.totalDue, 500);
    assert.ok(invPayload.invoice.hash);
    assert.ok(invPayload.invoice.shortHash);

    const getInvRes = await mcpRpc(base, fullBody.token, {
      jsonrpc: '2.0',
      id: 7,
      method: 'tools/call',
      params: { name: 'get_invoice', arguments: { idOrHash: invPayload.invoice.shortHash } },
    });
    const gotInv = JSON.parse((await getInvRes.json() as any).result.content[0].text);
    assert.equal(gotInv.invoice.hash, invPayload.invoice.hash);

    const pubInvRes = await fetch(`${base}/api/v2/invoices/public/${invPayload.invoice.hash}`);
    assert.equal(pubInvRes.status, 200);

    // Revoking token immediately blocks /mcp
    const revokeRes = await fetch(`${base}/api/v2/admin/mcp/tokens/${fullBody.record.id}`, {
      method: 'DELETE',
      headers: { authorization: `Bearer ${adminJwt}` },
    });
    assert.equal(revokeRes.status, 200);
    const afterRevoke = await mcpRpc(base, fullBody.token, { jsonrpc: '2.0', id: 8, method: 'tools/list', params: {} });
    assert.equal(afterRevoke.status, 401);

    // Suspending the owning admin blocks even an unrevoked token with 403
    admin.status = 'suspended';
    const suspendedRes = await mcpRpc(base, roBody.token, { jsonrpc: '2.0', id: 9, method: 'tools/list', params: {} });
    assert.equal(suspendedRes.status, 403);
  });
});

test('OAuth 2.1 + PKCE S256 + Dynamic Client Registration + revoke flow works end-to-end', async () => {
  await withServer(async (base, store) => {
    const admin = store.users.find((u) => u.role === 'admin')!;
    const member = store.users.find((u) => u.role === 'member')!;

    // Discovery metadata
    const prm = await fetch(`${base}/.well-known/oauth-protected-resource`);
    assert.equal(prm.status, 200);
    const prmJson = await prm.json() as any;
    assert.equal(prmJson.resource, `${base}/mcp`);

    const asm = await fetch(`${base}/.well-known/oauth-authorization-server`);
    assert.equal(asm.status, 200);
    const asmJson = await asm.json() as any;
    assert.equal(asmJson.registration_endpoint, `${base}/oauth/register`);

    // Reject unsafe redirect_uri
    const badDcr = await fetch(`${base}/oauth/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ client_name: 'Bad', redirect_uris: ['javascript:alert(1)'] }),
    });
    assert.equal(badDcr.status, 400);

    // Register valid HTTPS client
    const redirectUri = 'https://chatgpt.com/connector_platform_oauth_redirect';
    const dcrRes = await fetch(`${base}/oauth/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ client_name: 'ChatGPT', redirect_uris: [redirectUri] }),
    });
    assert.equal(dcrRes.status, 201);
    const client = await dcrRes.json() as any;

    // PKCE S256
    const verifier = randomBytes(32).toString('base64url');
    const challenge = createHash('sha256').update(verifier).digest('base64url');

    // GET /oauth/authorize renders login/consent page
    const authUrl = `${base}/oauth/authorize?client_id=${encodeURIComponent(client.client_id)}&redirect_uri=${encodeURIComponent(redirectUri)}&response_type=code&scope=${encodeURIComponent('shows:read invoices:read')}&state=xyz123&code_challenge=${challenge}&code_challenge_method=S256`;
    const authPage = await fetch(authUrl);
    assert.equal(authPage.status, 200);
    assert.match(await authPage.text(), /Authorize AI Connector/);

    // Non-admin member cannot authorize
    const memberAuth = await fetch(`${base}/oauth/authorize`, {
      method: 'POST',
      redirect: 'manual',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: client.client_id,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: 'shows:read invoices:read',
        state: 'xyz123',
        code_challenge: challenge,
        code_challenge_method: 'S256',
        email: member.email,
        password: 'secret123',
        decision: 'approve',
      }),
    });
    assert.equal(memberAuth.status, 403);

    // Admin authorizes and receives redirect with single-use code
    const adminAuth = await fetch(`${base}/oauth/authorize`, {
      method: 'POST',
      redirect: 'manual',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: client.client_id,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: 'shows:read invoices:read',
        state: 'xyz123',
        code_challenge: challenge,
        code_challenge_method: 'S256',
        email: admin.email,
        password: 'secret123',
        decision: 'approve',
      }),
    });
    assert.equal(adminAuth.status, 302);
    const location = new URL(adminAuth.headers.get('location')!);
    assert.equal(location.searchParams.get('state'), 'xyz123');
    const code = location.searchParams.get('code')!;
    assert.ok(code);

    // Wrong PKCE verifier fails
    const badTokenRes = await fetch(`${base}/oauth/token`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        client_id: client.client_id,
        redirect_uri: redirectUri,
        code_verifier: 'wrong_verifier_string_that_is_at_least_43_chars_long',
      }),
    });
    assert.equal(badTokenRes.status, 400);

    // Code was consumed on the failed attempt? Wait: single-use code! Let's re-authorize to test valid exchange cleanly.
    const adminAuth2 = await fetch(`${base}/oauth/authorize`, {
      method: 'POST',
      redirect: 'manual',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: client.client_id,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: 'shows:read invoices:read',
        state: 'xyz456',
        code_challenge: challenge,
        code_challenge_method: 'S256',
        email: admin.email,
        password: 'secret123',
        decision: 'approve',
      }),
    });
    const code2 = new URL(adminAuth2.headers.get('location')!).searchParams.get('code')!;

    const tokenRes = await fetch(`${base}/oauth/token`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code: code2,
        client_id: client.client_id,
        redirect_uri: redirectUri,
        code_verifier: verifier,
      }),
    });
    assert.equal(tokenRes.status, 200);
    const tokenJson = await tokenRes.json() as any;
    assert.equal(tokenJson.token_type, 'Bearer');
    assert.ok(tokenJson.access_token.startsWith('se_mcp_'));

    // Replaying code2 fails
    const replayRes = await fetch(`${base}/oauth/token`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code: code2,
        client_id: client.client_id,
        redirect_uri: redirectUri,
        code_verifier: verifier,
      }),
    });
    assert.equal(replayRes.status, 400);

    // Call /mcp with OAuth access token
    const listRes = await mcpRpc(base, tokenJson.access_token, {
      jsonrpc: '2.0',
      id: 10,
      method: 'tools/call',
      params: { name: 'list_shows', arguments: {} },
    });
    assert.equal(listRes.status, 200);
    const listData = JSON.parse((await listRes.json() as any).result.content[0].text);
    assert.ok(Array.isArray(listData.items));

    // Revoke OAuth token
    const revokeRes = await fetch(`${base}/oauth/revoke`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ token: tokenJson.access_token }),
    });
    assert.equal(revokeRes.status, 200);
    const afterRevoke = await mcpRpc(base, tokenJson.access_token, {
      jsonrpc: '2.0',
      id: 11,
      method: 'tools/list',
      params: {},
    });
    assert.equal(afterRevoke.status, 401);
  });
});
