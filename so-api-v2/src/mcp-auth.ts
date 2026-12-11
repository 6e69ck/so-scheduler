import { createHash, randomBytes } from 'node:crypto';
import type { Request } from 'express';
import mongoose from 'mongoose';
import { isActiveAccount, type User } from './types.js';

export const ALL_MCP_SCOPES = [
  'shows:read',
  'shows:write',
  'invoices:read',
  'invoices:write',
] as const;

export type McpScope = (typeof ALL_MCP_SCOPES)[number];

export interface McpTokenRecord {
  id: string;
  name: string;
  tokenHash: string;
  tokenPrefix: string;
  userId: string;
  scopes: McpScope[];
  source: 'manual' | 'oauth';
  clientId?: string | null;
  createdAt: string;
  lastUsedAt: string | null;
  expiresAt: string | null;
  revokedAt: string | null;
}

export type PublicMcpTokenRecord = Omit<McpTokenRecord, 'tokenHash'>;

export interface McpOAuthClient {
  clientId: string;
  clientName: string;
  redirectUris: string[];
  grantTypes: string[];
  responseTypes: string[];
  tokenEndpointAuthMethod: string;
  createdAt: string;
}

export interface McpOAuthCode {
  codeHash: string;
  clientId: string;
  userId: string;
  redirectUri: string;
  codeChallenge: string;
  codeChallengeMethod: 'S256';
  scopes: McpScope[];
  resource: string | null;
  createdAt: string;
  expiresAt: string;
  usedAt: string | null;
}

export interface McpAuditLogEntry {
  id: string;
  timestamp: string;
  actorUserId: string;
  actorEmail: string;
  tokenId: string | null;
  tokenPrefix: string | null;
  authMethod: 'bearer' | 'oauth' | 'admin_session';
  toolName: string;
  resourceType: string;
  resourceId: string | null;
  status: 'ok' | 'denied' | 'error';
  summary: string;
}

export const sha256Hex = (value: string) => createHash('sha256').update(value).digest('hex');
export const sanitizeMcpToken = (record: McpTokenRecord): PublicMcpTokenRecord => {
  const { tokenHash: _hash, ...safe } = record;
  return safe;
};

export function normalizeMcpScopes(input: unknown): McpScope[] | null {
  const rawList = Array.isArray(input)
    ? input
    : typeof input === 'string'
      ? input.split(/\s+/).filter(Boolean)
      : [];
  if (!rawList.length) return null;
  const deduped: McpScope[] = [];
  for (const item of rawList) {
    if (typeof item !== 'string' || !(ALL_MCP_SCOPES as readonly string[]).includes(item)) {
      return null;
    }
    if (!deduped.includes(item as McpScope)) deduped.push(item as McpScope);
  }
  return deduped;
}

export function resolvePublicOrigin(req: Request): string {
  const configured = process.env.SO_MCP_PUBLIC_ORIGIN?.trim();
  if (configured) {
    try {
      const parsed = new URL(configured);
      if (['http:', 'https:'].includes(parsed.protocol)) {
        return parsed.origin;
      }
    } catch {
      // Fall back to request headers if SO_MCP_PUBLIC_ORIGIN is malformed.
    }
  }
  const forwardedProto = req.header('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase();
  const proto = forwardedProto === 'https' || forwardedProto === 'http'
    ? forwardedProto
    : (req.protocol === 'https' ? 'https' : 'http');
  const forwardedHost = req.header('x-forwarded-host')?.split(',')[0]?.trim();
  const host = forwardedHost || req.get('host') || 'localhost';
  return `${proto}://${host}`;
}

export interface McpAuthStore {
  createToken(params: {
    name: string;
    userId: string;
    scopes: McpScope[];
    source: 'manual' | 'oauth';
    clientId?: string | null;
    expiresInDays?: number | null;
  }): Promise<{ rawToken: string; record: PublicMcpTokenRecord }>;
  listTokens(): Promise<PublicMcpTokenRecord[]>;
  revokeTokenById(id: string): Promise<PublicMcpTokenRecord | null>;
  revokeTokenByRaw(rawToken: string): Promise<PublicMcpTokenRecord | null>;
  authenticateBearer(
    rawToken: string,
    findUserById: (id: string) => Promise<User | null>,
  ): Promise<
    | { status: 'ok'; user: User; tokenRecord: PublicMcpTokenRecord }
    | { status: 'unauthorized'; reason: string }
    | { status: 'forbidden'; reason: string; tokenRecord: PublicMcpTokenRecord }
  >;
  registerOAuthClient(input: {
    clientName: string;
    redirectUris: string[];
    grantTypes: string[];
    responseTypes: string[];
    tokenEndpointAuthMethod: string;
  }): Promise<McpOAuthClient>;
  getOAuthClient(clientId: string): Promise<McpOAuthClient | null>;
  createOAuthCode(params: {
    clientId: string;
    userId: string;
    redirectUri: string;
    codeChallenge: string;
    scopes: McpScope[];
    resource?: string | null;
  }): Promise<string>;
  consumeOAuthCode(code: string): Promise<McpOAuthCode | null>;
  recordAuditLog(entry: Omit<McpAuditLogEntry, 'id' | 'timestamp'>): Promise<McpAuditLogEntry>;
  listAuditLogs(limit?: number): Promise<McpAuditLogEntry[]>;
}

export function createMcpAuthStore(isMongoActive: () => boolean): McpAuthStore {
  const localTokens = new Map<string, McpTokenRecord>();
  const localClients = new Map<string, McpOAuthClient>();
  const localCodes = new Map<string, McpOAuthCode>();
  const localAuditLogs: McpAuditLogEntry[] = [];

  const db = () => mongoose.connection.db!;
  const hexId = (bytes = 6) => randomBytes(bytes).toString('hex');

  return {
    async createToken(params) {
      const rawToken = `se_mcp_${randomBytes(16).toString('hex')}`;
      const now = Date.now();
      const expiresAt = params.expiresInDays && Number.isFinite(params.expiresInDays)
        ? new Date(now + params.expiresInDays * 86_400_000).toISOString()
        : null;
      const record: McpTokenRecord = {
        id: `mcptok_${hexId(6)}`,
        name: params.name.trim(),
        tokenHash: sha256Hex(rawToken),
        tokenPrefix: rawToken.slice(0, 13),
        userId: params.userId,
        scopes: [...params.scopes],
        source: params.source,
        clientId: params.clientId || null,
        createdAt: new Date(now).toISOString(),
        lastUsedAt: null,
        expiresAt,
        revokedAt: null,
      };
      if (isMongoActive()) {
        await db().collection('mcpTokens').insertOne({ ...record });
      } else {
        localTokens.set(record.id, record);
      }
      return { rawToken, record: sanitizeMcpToken(record) };
    },

    async listTokens() {
      const records = isMongoActive()
        ? await db().collection<McpTokenRecord>('mcpTokens').find({}, { projection: { _id: 0 } }).sort({ createdAt: -1 }).toArray()
        : [...localTokens.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return records.map(sanitizeMcpToken);
    },

    async revokeTokenById(id) {
      const revokedAt = new Date().toISOString();
      if (isMongoActive()) {
        const current = await db().collection<McpTokenRecord>('mcpTokens').findOne({ id }, { projection: { _id: 0 } });
        if (!current) return null;
        if (!current.revokedAt) {
          await db().collection('mcpTokens').updateOne({ id }, { $set: { revokedAt } });
          current.revokedAt = revokedAt;
        }
        return sanitizeMcpToken(current);
      }
      const existing = localTokens.get(id);
      if (!existing) return null;
      if (!existing.revokedAt) existing.revokedAt = revokedAt;
      return sanitizeMcpToken(existing);
    },

    async revokeTokenByRaw(rawToken) {
      const tokenHash = sha256Hex(rawToken);
      const revokedAt = new Date().toISOString();
      if (isMongoActive()) {
        const current = await db().collection<McpTokenRecord>('mcpTokens').findOne({ tokenHash }, { projection: { _id: 0 } });
        if (!current) return null;
        if (!current.revokedAt) {
          await db().collection('mcpTokens').updateOne({ tokenHash, revokedAt: null }, { $set: { revokedAt } });
          current.revokedAt = revokedAt;
        }
        return sanitizeMcpToken(current);
      }
      for (const record of localTokens.values()) {
        if (record.tokenHash === tokenHash) {
          if (!record.revokedAt) record.revokedAt = revokedAt;
          return sanitizeMcpToken(record);
        }
      }
      return null;
    },

    async authenticateBearer(rawToken, findUserById) {
      if (!rawToken || !rawToken.startsWith('se_mcp_')) {
        return { status: 'unauthorized', reason: 'Invalid bearer token' };
      }
      const tokenHash = sha256Hex(rawToken);
      const record = isMongoActive()
        ? await db().collection<McpTokenRecord>('mcpTokens').findOne({ tokenHash }, { projection: { _id: 0 } })
        : [...localTokens.values()].find((item) => item.tokenHash === tokenHash) || null;
      if (!record || record.revokedAt) {
        return { status: 'unauthorized', reason: 'Token is invalid or revoked' };
      }
      if (record.expiresAt && Date.parse(record.expiresAt) <= Date.now()) {
        return { status: 'unauthorized', reason: 'Token has expired' };
      }
      const safeRecord = sanitizeMcpToken(record);
      const user = await findUserById(record.userId);
      if (!user || user.role !== 'admin' || !isActiveAccount(user.status)) {
        return { status: 'forbidden', reason: 'Active administrator account required', tokenRecord: safeRecord };
      }
      const lastUsedAt = new Date().toISOString();
      try {
        if (isMongoActive()) {
          await db().collection('mcpTokens').updateOne({ id: record.id }, { $set: { lastUsedAt } });
        } else {
          record.lastUsedAt = lastUsedAt;
        }
        safeRecord.lastUsedAt = lastUsedAt;
      } catch {
        // Best-effort tracking should never fail an authorized request.
      }
      return { status: 'ok', user, tokenRecord: safeRecord };
    },

    async registerOAuthClient(input) {
      const client: McpOAuthClient = {
        clientId: `mcp_client_${hexId(8)}`,
        clientName: input.clientName,
        redirectUris: [...input.redirectUris],
        grantTypes: [...input.grantTypes],
        responseTypes: [...input.responseTypes],
        tokenEndpointAuthMethod: input.tokenEndpointAuthMethod,
        createdAt: new Date().toISOString(),
      };
      if (isMongoActive()) {
        await db().collection('mcpOAuthClients').insertOne({ ...client });
      } else {
        localClients.set(client.clientId, client);
      }
      return client;
    },

    async getOAuthClient(clientId) {
      if (isMongoActive()) {
        return await db().collection<McpOAuthClient>('mcpOAuthClients').findOne({ clientId }, { projection: { _id: 0 } });
      }
      return localClients.get(clientId) || null;
    },

    async createOAuthCode(params) {
      const rawCode = `se_code_${randomBytes(24).toString('hex')}`;
      const now = Date.now();
      const record: McpOAuthCode = {
        codeHash: sha256Hex(rawCode),
        clientId: params.clientId,
        userId: params.userId,
        redirectUri: params.redirectUri,
        codeChallenge: params.codeChallenge,
        codeChallengeMethod: 'S256',
        scopes: [...params.scopes],
        resource: params.resource || null,
        createdAt: new Date(now).toISOString(),
        expiresAt: new Date(now + 5 * 60_000).toISOString(),
        usedAt: null,
      };
      if (isMongoActive()) {
        await db().collection('mcpOAuthCodes').insertOne({ ...record });
      } else {
        localCodes.set(record.codeHash, record);
      }
      return rawCode;
    },

    async consumeOAuthCode(code) {
      const codeHash = sha256Hex(code);
      const nowIso = new Date().toISOString();
      if (isMongoActive()) {
        const consumed = await db().collection<McpOAuthCode>('mcpOAuthCodes').findOneAndUpdate(
          { codeHash, usedAt: null },
          { $set: { usedAt: nowIso } },
          { returnDocument: 'before', projection: { _id: 0 } },
        );
        if (!consumed) return null;
        if (Date.parse(consumed.expiresAt) <= Date.now()) return null;
        return consumed;
      }
      const existing = localCodes.get(codeHash);
      if (!existing || existing.usedAt || Date.parse(existing.expiresAt) <= Date.now()) return null;
      existing.usedAt = nowIso;
      return existing;
    },

    async recordAuditLog(entry) {
      const full: McpAuditLogEntry = {
        ...entry,
        id: `mcplog_${hexId(6)}`,
        timestamp: new Date().toISOString(),
      };
      if (isMongoActive()) {
        await db().collection('mcpAuditLogs').insertOne({ ...full });
      } else {
        localAuditLogs.unshift(full);
        if (localAuditLogs.length > 200) localAuditLogs.length = 200;
      }
      return full;
    },

    async listAuditLogs(limit = 30) {
      const bounded = Math.max(1, Math.min(100, limit));
      if (isMongoActive()) {
        return await db().collection<McpAuditLogEntry>('mcpAuditLogs')
          .find({}, { projection: { _id: 0 } })
          .sort({ timestamp: -1 })
          .limit(bounded)
          .toArray();
      }
      return localAuditLogs.slice(0, bounded);
    },
  };
}
