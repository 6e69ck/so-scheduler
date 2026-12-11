#!/usr/bin/env node
import { createInterface } from 'node:readline';

const endpoint = (process.env.SO_MCP_URL || `http://localhost:${process.env.SO_V2_API_PORT || 4100}/mcp`).trim();
const token = (process.env.SO_MCP_TOKEN || '').trim();

if (!token) {
  process.stderr.write('SO_MCP_TOKEN environment variable is required.\n');
  process.exit(1);
}

const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });

async function forwardMessage(rawLine) {
  const trimmed = rawLine.trim();
  if (!trimmed) return;

  let parsed;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Invalid JSON' } })}\n`);
    return;
  }

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
        authorization: `Bearer ${token}`,
      },
      body: trimmed,
    });

    if (response.status === 202 || response.status === 204) return;

    const contentType = response.headers.get('content-type') || '';
    const text = await response.text();
    if (!response.ok) {
      if (parsed && Object.hasOwn(parsed, 'id')) {
        process.stdout.write(`${JSON.stringify({
          jsonrpc: '2.0',
          id: parsed.id,
          error: { code: -32001, message: `HTTP ${response.status}: ${text.slice(0, 200)}` },
        })}\n`);
      }
      return;
    }

    if (contentType.includes('text/event-stream')) {
      for (const line of text.split(/\r?\n/)) {
        if (line.startsWith('data:')) {
          const payload = line.slice(5).trim();
          if (payload) process.stdout.write(`${payload}\n`);
        }
      }
      return;
    }

    if (text.trim()) {
      process.stdout.write(`${text.trim()}\n`);
    }
  } catch (error) {
    if (parsed && Object.hasOwn(parsed, 'id')) {
      process.stdout.write(`${JSON.stringify({
        jsonrpc: '2.0',
        id: parsed.id,
        error: { code: -32000, message: error instanceof Error ? error.message : 'Bridge request failed' },
      })}\n`);
    }
  }
}

rl.on('line', (line) => {
  void forwardMessage(line);
});
