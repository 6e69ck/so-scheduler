#!/usr/bin/env node
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const envPath = resolve(rootDir, '.env');
if (existsSync(envPath)) process.loadEnvFile(envPath);

const args = process.argv.slice(2);
const hasFlag = (name) => args.includes(name);
const getArg = (name) => {
  const idx = args.indexOf(name);
  return idx !== -1 && idx + 1 < args.length ? args[idx + 1] : undefined;
};

if (hasFlag('--help') || hasFlag('-h')) {
  console.log(`Soaring Eagles MCP Setup (defaults to local V2/testing API)

Usage:
  pnpm mcp:setup [options]

Options:
  --url <mcp-url>          MCP endpoint URL (default: http://localhost:${process.env.SO_V2_API_PORT || 4100}/mcp)
  --client <target>        muse | claude | chatgpt | all (default: muse)
  --token <se_mcp_...>     Existing scoped admin MCP token from Hub Settings
  --email <admin-email>    Admin email to mint a new scoped token via /api/v2/auth/login
  --password <password>    Admin password (for non-interactive token minting)
  --name <label>           Token label (default: "Local MCP Client")
  --scopes <csv>           Comma-separated scopes (default: shows:read,shows:write,invoices:read,invoices:write)
  --skip-verify            Skip live initialize + tools/list check
  --dry-run                Print planned config paths without writing files
  --non-interactive        Fail instead of prompting for missing values
  --help, -h               Show this help message
`);
  process.exit(0);
}

const defaultPort = process.env.SO_V2_API_PORT || '4100';
const mcpUrl = (getArg('--url') || `http://localhost:${defaultPort}/mcp`).trim().replace(/\/+$/, '');
const apiOrigin = new URL(mcpUrl).origin;
const clientTarget = (getArg('--client') || 'muse').toLowerCase();
const dryRun = hasFlag('--dry-run');
const nonInteractive = hasFlag('--non-interactive');
const skipVerify = hasFlag('--skip-verify');
const tokenLabel = getArg('--name') || 'Local MCP Client';
const scopes = (getArg('--scopes') || 'shows:read,shows:write,invoices:read,invoices:write')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

if (!['muse', 'claude', 'chatgpt', 'all'].includes(clientTarget)) {
  console.error(`Invalid --client "${clientTarget}". Use muse, claude, chatgpt, or all.`);
  process.exit(1);
}

const rl = nonInteractive ? null : createInterface({ input: process.stdin, output: process.stdout });

async function prompt(question, defaultValue = '') {
  if (!rl) return defaultValue;
  const answer = await rl.question(defaultValue ? `${question} [${defaultValue}]: ` : `${question}: `);
  return answer.trim() || defaultValue;
}

async function mintTokenWithAdminLogin(email, password) {
  const loginRes = await fetch(`${apiOrigin}/api/v2/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const loginBody = await loginRes.json().catch(() => ({}));
  if (!loginRes.ok || !loginBody.token) {
    throw new Error(loginBody.error || `Login failed (${loginRes.status})`);
  }
  if (loginBody.user?.role !== 'admin') {
    throw new Error('Administrator account required to mint MCP tokens');
  }
  const tokenRes = await fetch(`${apiOrigin}/api/v2/admin/mcp/tokens`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${loginBody.token}`,
    },
    body: JSON.stringify({ name: tokenLabel, scopes, expiresInDays: 90 }),
  });
  const tokenBody = await tokenRes.json().catch(() => ({}));
  if (!tokenRes.ok || !tokenBody.token) {
    throw new Error(tokenBody.error || `Could not create MCP token (${tokenRes.status})`);
  }
  return tokenBody.token;
}

async function verifyMcpEndpoint(token) {
  const headers = {
    'content-type': 'application/json',
    accept: 'application/json, text/event-stream',
    authorization: `Bearer ${token}`,
  };
  const initRes = await fetch(mcpUrl, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: '2025-03-26',
        capabilities: {},
        clientInfo: { name: 'so-mcp-setup', version: '1.0.0' },
      },
    }),
  });
  if (!initRes.ok) {
    throw new Error(`MCP initialize failed (${initRes.status})`);
  }
  const listRes = await fetch(mcpUrl, {
    method: 'POST',
    headers,
    body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} }),
  });
  if (!listRes.ok) {
    throw new Error(`MCP tools/list failed (${listRes.status})`);
  }
  const listData = await listRes.json();
  const tools = listData?.result?.tools || [];
  return tools.map((tool) => tool.name);
}

function mergeJsonConfig(filePath, updateFn) {
  let existing = {};
  if (existsSync(filePath)) {
    existing = JSON.parse(readFileSync(filePath, 'utf8'));
  }
  const updated = updateFn(existing);
  if (dryRun) {
    console.log(`[dry-run] Would update ${filePath}`);
    return;
  }
  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, `${JSON.stringify(updated, null, 2)}\n`, { mode: 0o600 });
  chmodSync(filePath, 0o600);
  console.log(`Updated ${filePath}`);
}

try {
  const needsLocalToken = clientTarget !== 'chatgpt';
  let token = getArg('--token') || '';

  if (needsLocalToken && !token && !dryRun) {
    const email = getArg('--email') || await prompt('Admin email (or leave blank to paste an existing token)');
    if (email) {
      const password = getArg('--password') || await prompt('Admin password');
      if (!password) throw new Error('Password is required to mint a token via login');
      token = await mintTokenWithAdminLogin(email, password);
      console.log('Minted new scoped MCP token.');
    } else {
      token = await prompt('Paste existing se_mcp_... token from Hub Settings');
    }
    if (!token) throw new Error('An MCP token is required for local client setup');
  }

  if (!skipVerify && token && !dryRun) {
    const tools = await verifyMcpEndpoint(token);
    console.log(`Verified MCP endpoint (${tools.length} tools: ${tools.join(', ')})`);
  }

  const bridgePath = resolve(rootDir, 'so-api-v2/scripts/mcp-bridge.mjs');
  const serverEntry = {
    command: 'node',
    args: [bridgePath],
    env: {
      SO_MCP_URL: mcpUrl,
      SO_MCP_TOKEN: token || '<PASTE_SE_MCP_TOKEN>',
    },
  };

  if (clientTarget === 'muse' || clientTarget === 'all') {
    const configHome = process.env.XDG_CONFIG_HOME || resolve(homedir(), '.config');
    const musePath = resolve(configHome, 'muse/settings.json');
    mergeJsonConfig(musePath, (existing) => ({
      ...existing,
      schema_version: existing.schema_version ?? 1,
      mcp_servers: {
        ...(existing.mcp_servers || {}),
        'soaring-eagles-hub': serverEntry,
      },
    }));
  }

  if (clientTarget === 'claude' || clientTarget === 'all') {
    const claudePath = process.platform === 'darwin'
      ? resolve(homedir(), 'Library/Application Support/Claude/claude_desktop_config.json')
      : resolve(process.env.XDG_CONFIG_HOME || resolve(homedir(), '.config'), 'Claude/claude_desktop_config.json');
    mergeJsonConfig(claudePath, (existing) => ({
      ...existing,
      mcpServers: {
        ...(existing.mcpServers || {}),
        'soaring-eagles-hub': serverEntry,
      },
    }));
  }

  if (clientTarget === 'chatgpt' || clientTarget === 'all' || clientTarget === 'muse') {
    console.log(`\nRemote OAuth 2.1 Connector Info (for ChatGPT & cloud Meta Muse):`);
    console.log(`  MCP URL:            ${mcpUrl} (must be public HTTPS in production)`);
    console.log(`  OAuth Discovery:    ${apiOrigin}/.well-known/oauth-protected-resource`);
    console.log(`  Authentication:     OAuth 2.1 (PKCE S256 + Dynamic Client Registration)`);
    console.log(`  Authorized Scopes:  shows:read, shows:write, invoices:read, invoices:write`);
  }
} catch (error) {
  console.error(`MCP setup failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
} finally {
  rl?.close();
}
