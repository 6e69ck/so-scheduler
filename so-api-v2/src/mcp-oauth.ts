import { createHash, timingSafeEqual } from 'node:crypto';
import express, { type Express, type Request, type Response } from 'express';
import { verifyPassword } from './auth.js';
import {
  ALL_MCP_SCOPES,
  normalizeMcpScopes,
  resolvePublicOrigin,
  type McpAuthStore,
  type McpScope,
} from './mcp-auth.js';
import { isActiveAccount, type User } from './types.js';

const clean = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[ch] || ch));
}

function isValidRedirectUri(raw: unknown): raw is string {
  if (typeof raw !== 'string' || !raw.trim()) return false;
  try {
    const url = new URL(raw);
    if (url.username || url.password || url.hash) return false;
    if (url.protocol === 'https:') return true;
    if (url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

function isValidCodeChallenge(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{43,128}$/.test(value);
}

function verifyPkceS256(verifier: string, expectedChallenge: string): boolean {
  if (!/^[A-Za-z0-9._~-]{43,128}$/.test(verifier)) return false;
  const computed = createHash('sha256').update(verifier).digest('base64url');
  const a = Buffer.from(computed);
  const b = Buffer.from(expectedChallenge);
  return a.length === b.length && timingSafeEqual(a, b);
}

function appendQueryParams(redirectUri: string, params: Record<string, string | undefined>): string {
  const url = new URL(redirectUri);
  for (const [key, val] of Object.entries(params)) {
    if (val !== undefined && val !== '') url.searchParams.set(key, val);
  }
  return url.toString();
}

function renderConsentPage(params: {
  clientName: string;
  clientId: string;
  redirectUri: string;
  scopes: McpScope[];
  state: string;
  codeChallenge: string;
  codeChallengeMethod: string;
  resource: string;
  email?: string;
  error?: string;
}) {
  const scopeLabels: Record<McpScope, string> = {
    'shows:read': 'Read shows & scheduling calendar details',
    'shows:write': 'Create and edit shows & Hub events',
    'invoices:read': 'Read invoices and public invoice links',
    'invoices:write': 'Create new deposit, remaining, and custom invoices',
  };
  const scopeItems = params.scopes
    .map((scope) => `<li><code>${escapeHtml(scope)}</code> — ${escapeHtml(scopeLabels[scope])}</li>`)
    .join('');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Authorize MCP Connector · Soaring Eagles</title>
  <style>
    body{font-family:system-ui,-apple-system,sans-serif;background:#0e1713;color:#edf2ee;margin:0;padding:24px;display:flex;justify-content:center;align-items:center;min-height:100vh}
    .card{width:100%;max-width:440px;background:#16231d;border:1px solid #2b3d34;border-radius:10px;padding:24px;box-sizing:border-box}
    h1{margin:0 0 8px;font-size:20px;color:#edf2ee}
    p{margin:0 0 14px;color:#9fb1a7;font-size:14px;line-height:1.45}
    .client{color:#7bd8a4;font-weight:600}
    ul{margin:0 0 18px;padding-left:18px;color:#dce6e0;font-size:13px;line-height:1.5}
    li{margin-bottom:6px}
    code{background:#0e1713;padding:2px 6px;border-radius:4px;color:#7bd8a4}
    label{display:block;font-size:12px;color:#9fb1a7;margin-bottom:4px;margin-top:12px}
    input[type=email],input[type=password]{width:100%;box-sizing:border-box;padding:10px 12px;border-radius:6px;border:1px solid #2b3d34;background:#0e1713;color:#edf2ee;font-size:14px}
    .error{background:#3a1919;border:1px solid #8a3535;color:#ffd0d0;padding:10px 12px;border-radius:6px;font-size:13px;margin-bottom:14px}
    .actions{display:flex;gap:10px;margin-top:20px}
    button{flex:1;padding:11px 14px;border-radius:6px;border:0;font-weight:600;font-size:14px;cursor:pointer}
    .approve{background:#47b881;color:#082014}
    .deny{background:#22312a;color:#dce6e0}
  </style>
</head>
<body>
  <main class="card">
    <h1>Authorize AI Connector</h1>
    <p><span class="client">${escapeHtml(params.clientName)}</span> is requesting administrator access to Soaring Eagles Team Hub via MCP.</p>
    <ul>${scopeItems}</ul>
    ${params.error ? `<div class="error" role="alert">${escapeHtml(params.error)}</div>` : ''}
    <form method="post" action="/oauth/authorize">
      <input type="hidden" name="client_id" value="${escapeHtml(params.clientId)}">
      <input type="hidden" name="redirect_uri" value="${escapeHtml(params.redirectUri)}">
      <input type="hidden" name="response_type" value="code">
      <input type="hidden" name="scope" value="${escapeHtml(params.scopes.join(' '))}">
      <input type="hidden" name="state" value="${escapeHtml(params.state)}">
      <input type="hidden" name="code_challenge" value="${escapeHtml(params.codeChallenge)}">
      <input type="hidden" name="code_challenge_method" value="${escapeHtml(params.codeChallengeMethod)}">
      <input type="hidden" name="resource" value="${escapeHtml(params.resource)}">
      <label for="email">Administrator Email</label>
      <input id="email" name="email" type="email" autocomplete="email" required value="${escapeHtml(params.email || '')}">
      <label for="password">Password</label>
      <input id="password" name="password" type="password" autocomplete="current-password" required>
      <div class="actions">
        <button class="deny" type="submit" name="decision" value="deny" formnovalidate>Deny</button>
        <button class="approve" type="submit" name="decision" value="approve">Authorize</button>
      </div>
    </form>
  </main>
</body>
</html>`;
}

export function registerMcpOAuthRoutes(app: Express, deps: {
  mcpAuth: McpAuthStore;
  findUserByEmail: (identifier: string) => Promise<User | null>;
  findUserById: (id: string) => Promise<User | null>;
}) {
  const { mcpAuth, findUserByEmail, findUserById } = deps;
  const formParser = express.urlencoded({ extended: false });

  const sendProtectedResourceMetadata = (req: Request, res: Response) => {
    const origin = resolvePublicOrigin(req);
    return res.json({
      resource: `${origin}/mcp`,
      authorization_servers: [origin],
      scopes_supported: [...ALL_MCP_SCOPES],
      bearer_methods_supported: ['header'],
      resource_name: 'Soaring Eagles Team Hub MCP',
    });
  };

  app.get('/.well-known/oauth-protected-resource', sendProtectedResourceMetadata);
  app.get('/.well-known/oauth-protected-resource/mcp', sendProtectedResourceMetadata);

  app.get('/.well-known/oauth-authorization-server', (req, res) => {
    const origin = resolvePublicOrigin(req);
    return res.json({
      issuer: origin,
      authorization_endpoint: `${origin}/oauth/authorize`,
      token_endpoint: `${origin}/oauth/token`,
      registration_endpoint: `${origin}/oauth/register`,
      revocation_endpoint: `${origin}/oauth/revoke`,
      response_types_supported: ['code'],
      grant_types_supported: ['authorization_code'],
      code_challenge_methods_supported: ['S256'],
      token_endpoint_auth_methods_supported: ['none'],
      scopes_supported: [...ALL_MCP_SCOPES],
    });
  });

  app.post('/oauth/register', async (req, res) => {
    const body = req.body || {};
    const redirectUris = Array.isArray(body.redirect_uris) ? body.redirect_uris : [];
    if (!redirectUris.length || !redirectUris.every(isValidRedirectUri)) {
      return res.status(400).json({ error: 'invalid_redirect_uri', error_description: 'Valid HTTPS or localhost redirect_uris required' });
    }
    const grantTypes = Array.isArray(body.grant_types) && body.grant_types.length
      ? body.grant_types.filter((g: unknown): g is string => typeof g === 'string')
      : ['authorization_code'];
    const responseTypes = Array.isArray(body.response_types) && body.response_types.length
      ? body.response_types.filter((r: unknown): r is string => typeof r === 'string')
      : ['code'];
    if (!grantTypes.includes('authorization_code') || !responseTypes.includes('code')) {
      return res.status(400).json({ error: 'invalid_client_metadata', error_description: 'Only authorization_code grant is supported' });
    }
    const clientName = clean(body.client_name) || 'MCP Client';
    const tokenEndpointAuthMethod = clean(body.token_endpoint_auth_method) || 'none';
    if (tokenEndpointAuthMethod !== 'none') {
      return res.status(400).json({ error: 'invalid_client_metadata', error_description: 'Only public PKCE clients (token_endpoint_auth_method="none") are supported' });
    }
    const client = await mcpAuth.registerOAuthClient({
      clientName,
      redirectUris,
      grantTypes,
      responseTypes,
      tokenEndpointAuthMethod,
    });
    return res.status(201).json({
      client_id: client.clientId,
      client_name: client.clientName,
      redirect_uris: client.redirectUris,
      grant_types: client.grantTypes,
      response_types: client.responseTypes,
      token_endpoint_auth_method: client.tokenEndpointAuthMethod,
      client_id_issued_at: Math.floor(Date.parse(client.createdAt) / 1000),
    });
  });

  const validateAuthorizeParams = async (raw: Record<string, unknown>) => {
    const clientId = clean(raw.client_id);
    const redirectUri = clean(raw.redirect_uri);
    const responseType = clean(raw.response_type);
    const codeChallenge = clean(raw.code_challenge);
    const codeChallengeMethod = clean(raw.code_challenge_method);
    const state = clean(raw.state);
    const resource = clean(raw.resource);
    const client = clientId ? await mcpAuth.getOAuthClient(clientId) : null;
    if (!client || !redirectUri || !client.redirectUris.includes(redirectUri)) {
      return { ok: false as const, error: 'Invalid client_id or redirect_uri' };
    }
    if (responseType !== 'code') {
      return { ok: false as const, redirectError: appendQueryParams(redirectUri, { error: 'unsupported_response_type', state }) };
    }
    if (!isValidCodeChallenge(codeChallenge) || codeChallengeMethod !== 'S256') {
      return { ok: false as const, redirectError: appendQueryParams(redirectUri, { error: 'invalid_request', error_description: 'PKCE S256 code_challenge required', state }) };
    }
    const requestedScopeRaw = clean(raw.scope);
    const scopes = requestedScopeRaw ? normalizeMcpScopes(requestedScopeRaw) : [...ALL_MCP_SCOPES];
    if (!scopes) {
      return { ok: false as const, redirectError: appendQueryParams(redirectUri, { error: 'invalid_scope', state }) };
    }
    return {
      ok: true as const,
      client,
      redirectUri,
      scopes,
      state,
      codeChallenge,
      codeChallengeMethod: 'S256' as const,
      resource,
    };
  };

  const setConsentSecurityHeaders = (res: Response) => {
    res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
  };

  app.get('/oauth/authorize', async (req, res) => {
    const validation = await validateAuthorizeParams(req.query as Record<string, unknown>);
    if (!validation.ok) {
      if ('redirectError' in validation && validation.redirectError) return res.redirect(302, validation.redirectError);
      return res.status(400).send(validation.error);
    }
    setConsentSecurityHeaders(res);
    return res.type('html').send(renderConsentPage({
      clientName: validation.client.clientName,
      clientId: validation.client.clientId,
      redirectUri: validation.redirectUri,
      scopes: validation.scopes,
      state: validation.state,
      codeChallenge: validation.codeChallenge,
      codeChallengeMethod: validation.codeChallengeMethod,
      resource: validation.resource,
    }));
  });

  app.post('/oauth/authorize', formParser, async (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const validation = await validateAuthorizeParams(body);
    if (!validation.ok) {
      if ('redirectError' in validation && validation.redirectError) return res.redirect(302, validation.redirectError);
      return res.status(400).send(validation.error);
    }
    if (clean(body.decision) === 'deny') {
      return res.redirect(302, appendQueryParams(validation.redirectUri, { error: 'access_denied', state: validation.state }));
    }
    const email = clean(body.email).toLowerCase();
    const password = typeof body.password === 'string' ? body.password : '';
    const user = email ? await findUserByEmail(email) : null;
    if (!user || !user.passwordHash || !verifyPassword(password, user.passwordHash)) {
      setConsentSecurityHeaders(res);
      return res.status(401).type('html').send(renderConsentPage({
        clientName: validation.client.clientName,
        clientId: validation.client.clientId,
        redirectUri: validation.redirectUri,
        scopes: validation.scopes,
        state: validation.state,
        codeChallenge: validation.codeChallenge,
        codeChallengeMethod: validation.codeChallengeMethod,
        resource: validation.resource,
        email,
        error: 'Invalid email or password.',
      }));
    }
    if (user.role !== 'admin' || !isActiveAccount(user.status)) {
      setConsentSecurityHeaders(res);
      return res.status(403).type('html').send(renderConsentPage({
        clientName: validation.client.clientName,
        clientId: validation.client.clientId,
        redirectUri: validation.redirectUri,
        scopes: validation.scopes,
        state: validation.state,
        codeChallenge: validation.codeChallenge,
        codeChallengeMethod: validation.codeChallengeMethod,
        resource: validation.resource,
        email,
        error: 'An active administrator account is required to authorize MCP access.',
      }));
    }

    const code = await mcpAuth.createOAuthCode({
      clientId: validation.client.clientId,
      userId: user.id,
      redirectUri: validation.redirectUri,
      codeChallenge: validation.codeChallenge,
      scopes: validation.scopes,
      resource: validation.resource || null,
    });
    await mcpAuth.recordAuditLog({
      actorUserId: user.id,
      actorEmail: user.email,
      tokenId: null,
      tokenPrefix: null,
      authMethod: 'oauth',
      toolName: 'oauth_authorize',
      resourceType: 'oauth_client',
      resourceId: validation.client.clientId,
      status: 'ok',
      summary: `Authorized OAuth client "${validation.client.clientName}" with scopes [${validation.scopes.join(', ')}]`,
    });
    return res.redirect(302, appendQueryParams(validation.redirectUri, { code, state: validation.state }));
  });

  app.post('/oauth/token', formParser, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Pragma', 'no-cache');
    const body = (req.body || {}) as Record<string, unknown>;
    if (clean(body.grant_type) !== 'authorization_code') {
      return res.status(400).json({ error: 'unsupported_grant_type' });
    }
    const code = clean(body.code);
    const clientId = clean(body.client_id);
    const redirectUri = clean(body.redirect_uri);
    const codeVerifier = clean(body.code_verifier);
    if (!code || !clientId || !redirectUri || !codeVerifier) {
      return res.status(400).json({ error: 'invalid_request' });
    }
    const consumed = await mcpAuth.consumeOAuthCode(code);
    if (!consumed || consumed.clientId !== clientId || consumed.redirectUri !== redirectUri) {
      return res.status(400).json({ error: 'invalid_grant' });
    }
    if (!verifyPkceS256(codeVerifier, consumed.codeChallenge)) {
      return res.status(400).json({ error: 'invalid_grant' });
    }
    const user = await findUserById(consumed.userId);
    if (!user || user.role !== 'admin' || !isActiveAccount(user.status)) {
      return res.status(403).json({ error: 'access_denied' });
    }
    const client = await mcpAuth.getOAuthClient(consumed.clientId);
    const { rawToken, record } = await mcpAuth.createToken({
      name: `${client?.clientName || 'OAuth Client'} (OAuth)`,
      userId: user.id,
      scopes: consumed.scopes,
      source: 'oauth',
      clientId: consumed.clientId,
      expiresInDays: 30,
    });
    await mcpAuth.recordAuditLog({
      actorUserId: user.id,
      actorEmail: user.email,
      tokenId: record.id,
      tokenPrefix: record.tokenPrefix,
      authMethod: 'oauth',
      toolName: 'oauth_token',
      resourceType: 'mcp_token',
      resourceId: record.id,
      status: 'ok',
      summary: `Issued OAuth token for "${client?.clientName || consumed.clientId}"`,
    });
    return res.json({
      access_token: rawToken,
      token_type: 'Bearer',
      expires_in: 30 * 86_400,
      scope: consumed.scopes.join(' '),
    });
  });

  app.post('/oauth/revoke', formParser, async (req, res) => {
    const token = clean((req.body as Record<string, unknown> | undefined)?.token);
    if (token) {
      const revoked = await mcpAuth.revokeTokenByRaw(token);
      if (revoked) {
        await mcpAuth.recordAuditLog({
          actorUserId: revoked.userId,
          actorEmail: '',
          tokenId: revoked.id,
          tokenPrefix: revoked.tokenPrefix,
          authMethod: 'oauth',
          toolName: 'oauth_revoke',
          resourceType: 'mcp_token',
          resourceId: revoked.id,
          status: 'ok',
          summary: `Revoked OAuth token "${revoked.name}"`,
        });
      }
    }
    return res.json({ revoked: true });
  });
}
