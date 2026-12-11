import type { Express, Request, Response } from 'express';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { z } from 'zod';
import type { AdminDomainService } from './admin-routes.js';
import {
  ALL_MCP_SCOPES,
  normalizeMcpScopes,
  resolvePublicOrigin,
  type McpAuthStore,
  type McpScope,
  type PublicMcpTokenRecord,
} from './mcp-auth.js';
import type { Event, User } from './types.js';

type Raw = Record<string, any>;
const clean = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

function normalizeClock(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;
  const trimmed = value.trim();
  const match = /^(\d{1,2}):(\d{2})$/.exec(trimmed);
  if (!match) return trimmed;
  return `${match[1]!.padStart(2, '0')}:${match[2]!}`;
}

function invoiceUrls(origin: string, hash: string) {
  const publicViewUrl = `${origin}/api/v2/invoices/public/${encodeURIComponent(hash)}/view`;
  const publicJsonUrl = `${origin}/api/v2/invoices/public/${encodeURIComponent(hash)}`;
  const v1InvoicePath = `/en/inv/${encodeURIComponent(hash)}`;
  const v1Base = (process.env.INVOICE_PUBLIC_BASE_URL || process.env.NEXT_PUBLIC_APP_URL || '').trim().replace(/\/$/, '');
  return {
    publicViewUrl,
    publicJsonUrl,
    v1InvoicePath,
    ...(v1Base ? { v1InvoiceUrl: `${v1Base}${v1InvoicePath}` } : {}),
  };
}

function textResult(payload: unknown, isError = false) {
  return {
    ...(isError ? { isError: true } : {}),
    content: [{ type: 'text' as const, text: JSON.stringify(payload, null, 2) }],
  };
}

export function registerMcpRoutes(app: Express, deps: {
  mcpAuth: McpAuthStore;
  adminDomain: AdminDomainService;
  findUserById: (id: string) => Promise<User | null>;
  requireAdmin: (req: Request, res: Response) => Promise<User | null>;
}) {
  const { mcpAuth, adminDomain, findUserById, requireAdmin } = deps;

  async function resolveShowTarget(id: string): Promise<{ show: Raw | null; event: Event | null }> {
    const trimmed = clean(id);
    if (!trimmed) return { show: null, event: null };

    const numericMatch = /^#?(\d+)$/.exec(trimmed);
    if (numericMatch) {
      const showByNum = await adminDomain.getShowByNumber(Number(numericMatch[1]));
      if (showByNum) {
        const event = await adminDomain.getEventBySourceShowId(String(showByNum._id));
        return { show: showByNum, event };
      }
    }

    const directShow = await adminDomain.getShow(trimmed);
    if (directShow) {
      const event = await adminDomain.getEventBySourceShowId(String(directShow._id));
      return { show: directShow, event };
    }

    const directEvent = await adminDomain.getEvent(trimmed);
    if (directEvent) {
      const show = directEvent.sourceShowId ? await adminDomain.getShow(directEvent.sourceShowId) : null;
      return { show, event: directEvent };
    }

    return { show: null, event: null };
  }

  function createScopedMcpServer(ctx: {
    user: User;
    tokenRecord: PublicMcpTokenRecord;
    origin: string;
  }) {
    const { user, tokenRecord, origin } = ctx;
    const authMethod = tokenRecord.source === 'oauth' ? 'oauth' : 'bearer';

    const server = new McpServer({
      name: 'soaring-eagles-hub',
      version: '1.0.0',
    });

    function runTool<T>(
      toolName: string,
      requiredScope: McpScope,
      resourceType: string,
      resolveResourceId: (args: T) => string | null,
      fn: (args: T) => Promise<{ result: unknown; resourceId?: string | null; summary: string }>,
    ) {
      return async (args: T) => {
        if (!tokenRecord.scopes.includes(requiredScope)) {
          await mcpAuth.recordAuditLog({
            actorUserId: user.id,
            actorEmail: user.email,
            tokenId: tokenRecord.id,
            tokenPrefix: tokenRecord.tokenPrefix,
            authMethod,
            toolName,
            resourceType,
            resourceId: resolveResourceId(args),
            status: 'denied',
            summary: `Missing required scope ${requiredScope}`,
          });
          return textResult({ error: `Missing required scope: ${requiredScope}` }, true);
        }
        try {
          const outcome = await fn(args);
          await mcpAuth.recordAuditLog({
            actorUserId: user.id,
            actorEmail: user.email,
            tokenId: tokenRecord.id,
            tokenPrefix: tokenRecord.tokenPrefix,
            authMethod,
            toolName,
            resourceType,
            resourceId: outcome.resourceId ?? resolveResourceId(args),
            status: 'ok',
            summary: outcome.summary,
          });
          return textResult(outcome.result);
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Unexpected MCP tool error';
          await mcpAuth.recordAuditLog({
            actorUserId: user.id,
            actorEmail: user.email,
            tokenId: tokenRecord.id,
            tokenPrefix: tokenRecord.tokenPrefix,
            authMethod,
            toolName,
            resourceType,
            resourceId: resolveResourceId(args),
            status: 'error',
            summary: message,
          });
          return textResult({ error: message }, true);
        }
      };
    }

    const surchargeSchema = z.object({
      name: z.string().min(1),
      value: z.string().min(1).describe('Flat dollar string like "150" or percentage string like "15%"'),
    });

    server.registerTool('list_shows', {
      title: 'List Shows',
      description: 'List scheduling shows paired with linked Hub events (and optionally standalone Hub events).',
      annotations: { readOnlyHint: true },
      inputSchema: {
        fromDate: z.string().optional().describe('ISO date prefix or timestamp (e.g. 2026-12-01)'),
        toDate: z.string().optional().describe('ISO date prefix or timestamp (e.g. 2027-01-31)'),
        status: z.enum(['None', 'Planning', 'Confirmed', 'Completed']).optional(),
        search: z.string().optional().describe('Case-insensitive substring match against title, client, company, or location'),
        includeStandaloneHubEvents: z.boolean().optional().describe('Include Hub-only events without a scheduling show (default true)'),
        limit: z.number().int().min(1).max(100).optional().describe('Maximum items to return (default 50)'),
      },
    }, runTool(
      'list_shows',
      'shows:read',
      'show',
      () => null,
      async (args) => {
        const [shows, events] = await Promise.all([adminDomain.listShows(), adminDomain.listEvents()]);
        const eventBySource = new Map<string, Event>();
        for (const ev of events) {
          if (ev.sourceShowId) eventBySource.set(String(ev.sourceShowId), ev);
        }
        const fromMs = args.fromDate ? Date.parse(args.fromDate) : NaN;
        const toMs = args.toDate ? Date.parse(args.toDate.length === 10 ? `${args.toDate}T23:59:59.999Z` : args.toDate) : NaN;
        const needle = args.search ? args.search.trim().toLowerCase() : '';
        const limit = args.limit ?? 50;

        const items: Raw[] = [];
        for (const show of shows) {
          if (args.status && show.status !== args.status) continue;
          const dateMs = show.date ? new Date(show.date).getTime() : NaN;
          if (Number.isFinite(fromMs) && (!Number.isFinite(dateMs) || dateMs < fromMs)) continue;
          if (Number.isFinite(toMs) && (!Number.isFinite(dateMs) || dateMs > toMs)) continue;
          if (needle) {
            const haystack = [show.show, show.clientName, show.companyName, show.location, show.eventNumber ? `#${String(show.eventNumber).padStart(4, '0')}` : '']
              .filter(Boolean).join(' ').toLowerCase();
            if (!haystack.includes(needle)) continue;
          }
          const linkedEvent = eventBySource.get(String(show._id)) || null;
          items.push({
            kind: 'scheduling_show',
            showId: String(show._id),
            eventNumber: show.eventNumber ?? null,
            title: show.show,
            date: show.date,
            endDate: show.endDate ?? null,
            startTime: show.startTime,
            endTime: show.endTime,
            arrivalLeadMinutes: show.arrivalLeadMinutes ?? null,
            location: show.location || '',
            status: show.status || 'None',
            isPublished: Boolean(show.isPublished),
            clientName: show.clientName || '',
            companyName: show.companyName || '',
            totalPrice: show.totalPrice ?? 0,
            staff: Array.isArray(show.staff) ? show.staff : [],
            neededPeople: show.neededPeople ?? 0,
            linkedId: show.linkedId || null,
            hubEvent: linkedEvent ? {
              id: linkedEvent.id,
              status: linkedEvent.status,
              startsAt: linkedEvent.startsAt,
              endsAt: linkedEvent.endsAt,
              goingCount: linkedEvent.goingUserIds?.length || 0,
              noCount: linkedEvent.noUserIds?.length || 0,
            } : null,
          });
        }

        if (args.includeStandaloneHubEvents !== false) {
          for (const ev of events) {
            if (ev.sourceShowId) continue;
            const startMs = Date.parse(ev.startsAt);
            if (Number.isFinite(fromMs) && (!Number.isFinite(startMs) || startMs < fromMs)) continue;
            if (Number.isFinite(toMs) && (!Number.isFinite(startMs) || startMs > toMs)) continue;
            if (needle) {
              const haystack = [ev.title, ev.location, ev.description].filter(Boolean).join(' ').toLowerCase();
              if (!haystack.includes(needle)) continue;
            }
            items.push({
              kind: 'standalone_hub_event',
              showId: null,
              hubEventId: ev.id,
              title: ev.title,
              startsAt: ev.startsAt,
              endsAt: ev.endsAt,
              arrivalLeadMinutes: ev.arrivalLeadMinutes ?? null,
              location: ev.location || '',
              status: ev.status,
              capacity: ev.capacity ?? null,
              goingCount: ev.goingUserIds?.length || 0,
              noCount: ev.noUserIds?.length || 0,
            });
          }
        }

        const sliced = items.slice(0, limit);
        return {
          result: { count: sliced.length, totalMatched: items.length, items },
          summary: `Listed ${sliced.length} shows`,
        };
      },
    ));

    server.registerTool('get_show', {
      title: 'Get Show',
      description: 'Read full details for one show or Hub event by show Mongo _id, Hub event id, or eventNumber.',
      annotations: { readOnlyHint: true },
      inputSchema: {
        id: z.string().min(1).describe('Show MongoDB _id, Hub event id, or eventNumber (e.g. "35" or "#0035")'),
      },
    }, runTool(
      'get_show',
      'shows:read',
      'show',
      (args) => args.id,
      async (args) => {
        const { show, event } = await resolveShowTarget(args.id);
        if (!show && !event) {
          throw new Error('Show not found');
        }
        const [childShows, financials] = await Promise.all([
          show ? adminDomain.getChildShows(String(show._id)) : Promise.resolve([]),
          event ? adminDomain.linkedFinancials(event) : show
            ? adminDomain.linkedFinancials({
              id: '',
              title: show.show,
              description: '',
              startsAt: '',
              endsAt: '',
              location: show.location || '',
              capacity: null,
              goingUserIds: [],
              noUserIds: [],
              sourceShowId: String(show._id),
              status: 'published',
            })
            : Promise.resolve({ transactions: [], invoices: [] }),
        ]);
        const targetId = show ? String(show._id) : event!.id;
        return {
          resourceId: targetId,
          result: {
            show,
            hubEvent: event,
            childShows,
            invoices: financials.invoices.map((inv) => ({
              _id: String(inv._id),
              type: inv.type,
              shortHash: inv.shortHash || null,
              hash: inv.hash,
              computed: adminDomain.formatPublicInvoice(inv),
              ...invoiceUrls(origin, inv.hash),
            })),
            transactions: financials.transactions,
          },
          summary: `Fetched show ${targetId}`,
        };
      },
    ));

    server.registerTool('create_show', {
      title: 'Create Show',
      description: 'Create a scheduling show and optionally its linked Hub event.',
      annotations: { destructiveHint: false },
      inputSchema: {
        show: z.string().min(1).describe('Show title'),
        date: z.string().min(1).describe('Show date in YYYY-MM-DD or ISO format'),
        endDate: z.string().nullable().optional().describe('Optional multi-day end date in YYYY-MM-DD or ISO format'),
        startTime: z.string().min(4).describe('24-hour Toronto start time (HH:mm)'),
        endTime: z.string().min(4).describe('24-hour Toronto end time (HH:mm)'),
        arrivalLeadMinutes: z.number().int().min(0).max(1440).nullable().optional(),
        location: z.string().optional(),
        clientName: z.string().optional(),
        companyName: z.string().optional(),
        clientPhone: z.string().optional(),
        clientEmail: z.string().optional(),
        billingName: z.string().optional(),
        billingAddress: z.string().optional(),
        billingPhone: z.string().optional(),
        totalPrice: z.number().min(0).optional(),
        surcharges: z.array(surchargeSchema).optional(),
        gear: z.array(z.string()).optional(),
        staff: z.array(z.string()).optional(),
        neededPeople: z.number().int().min(0).optional(),
        status: z.enum(['None', 'Planning', 'Confirmed', 'Completed']).optional(),
        salesAssoc: z.string().optional(),
        notes: z.string().optional(),
        linkedId: z.string().nullable().optional(),
        isPublished: z.boolean().optional(),
        createHubEvent: z.boolean().optional().describe('Create linked Hub event automatically (default true)'),
        hubStatus: z.enum(['draft', 'published']).optional(),
        hubDescription: z.string().optional(),
      },
    }, runTool(
      'create_show',
      'shows:write',
      'show',
      () => null,
      async (args) => {
        const showInput: Raw = {
          ...args,
          startTime: normalizeClock(args.startTime),
          endTime: normalizeClock(args.endTime),
        };
        const created = await adminDomain.createShow(showInput);
        if (!created.ok) {
          throw new Error(created.error);
        }
        let hubEvent: Event | null = null;
        if (args.createHubEvent !== false) {
          const defaultStatus = args.hubStatus || (created.show.isPublished || ['Confirmed', 'Completed'].includes(created.show.status) ? 'published' : 'draft');
          const evResult = await adminDomain.createEvent({
            sourceShowId: String(created.show._id),
            status: defaultStatus,
            description: args.hubDescription || '',
          });
          if (!evResult.ok) {
            await adminDomain.deleteShow(String(created.show._id));
            throw new Error(evResult.error);
          }
          hubEvent = evResult.event;
        }
        const freshShow = await adminDomain.getShow(String(created.show._id)) || created.show;
        return {
          resourceId: String(freshShow._id),
          result: { show: freshShow, hubEvent },
          summary: `Created show "${freshShow.show}" (#${String(freshShow.eventNumber || 0).padStart(4, '0')})`,
        };
      },
    ));

    server.registerTool('update_show', {
      title: 'Update Show',
      description: 'Update an existing scheduling show and/or its linked Hub event.',
      annotations: { destructiveHint: false },
      inputSchema: {
        id: z.string().min(1).describe('Show MongoDB _id, Hub event id, or eventNumber'),
        show: z.string().optional(),
        date: z.string().optional(),
        endDate: z.string().nullable().optional(),
        startTime: z.string().optional(),
        endTime: z.string().optional(),
        arrivalLeadMinutes: z.number().int().min(0).max(1440).nullable().optional(),
        location: z.string().optional(),
        clientName: z.string().optional(),
        companyName: z.string().optional(),
        clientPhone: z.string().optional(),
        clientEmail: z.string().optional(),
        billingName: z.string().optional(),
        billingAddress: z.string().optional(),
        billingPhone: z.string().optional(),
        totalPrice: z.number().min(0).optional(),
        surcharges: z.array(surchargeSchema).optional(),
        gear: z.array(z.string()).optional(),
        staff: z.array(z.string()).optional(),
        neededPeople: z.number().int().min(0).optional(),
        status: z.enum(['None', 'Planning', 'Confirmed', 'Completed']).optional(),
        salesAssoc: z.string().optional(),
        notes: z.string().optional(),
        linkedId: z.string().nullable().optional(),
        isPublished: z.boolean().optional(),
        hubStatus: z.enum(['draft', 'published']).optional(),
        hubDescription: z.string().optional(),
        createHubEventIfMissing: z.boolean().optional(),
      },
    }, runTool(
      'update_show',
      'shows:write',
      'show',
      (args) => args.id,
      async (args) => {
        const target = await resolveShowTarget(args.id);
        if (!target.show && !target.event) {
          throw new Error('Show not found');
        }
        if (target.show) {
          const { id: _id, hubStatus, hubDescription, createHubEventIfMissing, ...rest } = args;
          const showPatch: Raw = { ...rest };
          if (showPatch.startTime !== undefined) showPatch.startTime = normalizeClock(showPatch.startTime);
          if (showPatch.endTime !== undefined) showPatch.endTime = normalizeClock(showPatch.endTime);
          const updatedShow = await adminDomain.updateShow(String(target.show._id), showPatch);
          if (!updatedShow.ok) throw new Error(updatedShow.error);

          let hubEvent = await adminDomain.getEventBySourceShowId(String(target.show._id));
          if (hubEvent && (hubStatus !== undefined || hubDescription !== undefined)) {
            const evRes = await adminDomain.updateEvent(hubEvent.id, {
              ...(hubStatus !== undefined ? { status: hubStatus } : {}),
              ...(hubDescription !== undefined ? { description: hubDescription } : {}),
            });
            if (!evRes.ok) throw new Error(evRes.error);
            hubEvent = evRes.event;
          } else if (!hubEvent && createHubEventIfMissing) {
            const evRes = await adminDomain.createEvent({
              sourceShowId: String(target.show._id),
              status: hubStatus || 'draft',
              description: hubDescription || '',
            });
            if (!evRes.ok) throw new Error(evRes.error);
            hubEvent = evRes.event;
          }
          return {
            resourceId: String(updatedShow.show._id),
            result: { show: updatedShow.show, hubEvent },
            summary: `Updated show "${updatedShow.show.show}"`,
          };
        }

        // Standalone Hub event update
        if (args.date !== undefined || args.endDate !== undefined || args.startTime !== undefined || args.endTime !== undefined) {
          throw new Error('Standalone Hub events do not have scheduling date/time fields; edit in Hub or link a scheduling show.');
        }
        const eventPatch: Raw = {};
        if (args.show !== undefined) eventPatch.title = args.show;
        if (args.location !== undefined) eventPatch.location = args.location;
        if (args.arrivalLeadMinutes !== undefined) eventPatch.arrivalLeadMinutes = args.arrivalLeadMinutes;
        if (args.neededPeople !== undefined) eventPatch.capacity = args.neededPeople > 0 ? args.neededPeople : null;
        if (args.hubStatus !== undefined) eventPatch.status = args.hubStatus;
        if (args.hubDescription !== undefined) eventPatch.description = args.hubDescription;
        const evRes = await adminDomain.updateEvent(target.event!.id, eventPatch);
        if (!evRes.ok) throw new Error(evRes.error);
        return {
          resourceId: evRes.event.id,
          result: { show: null, hubEvent: evRes.event },
          summary: `Updated Hub event "${evRes.event.title}"`,
        };
      },
    ));

    server.registerTool('list_invoices', {
      title: 'List Invoices',
      description: 'List V1/V2 invoices with computed line items, totals, and public view links.',
      annotations: { readOnlyHint: true },
      inputSchema: {
        showId: z.string().optional().describe('Optional show _id or Hub event id to filter invoices'),
        type: z.enum(['deposit', 'remaining', 'custom']).optional(),
        limit: z.number().int().min(1).max(100).optional(),
      },
    }, runTool(
      'list_invoices',
      'invoices:read',
      'invoice',
      (args) => args.showId || null,
      async (args) => {
        const all = await adminDomain.listInvoices(args.showId);
        const filtered = args.type ? all.filter((inv) => inv.type === args.type) : all;
        const limit = args.limit ?? 50;
        const sliced = filtered.slice(0, limit).map((inv) => ({
          _id: String(inv._id),
          eventId: inv.eventId ? String(inv.eventId) : null,
          type: inv.type,
          hash: inv.hash,
          shortHash: inv.shortHash || null,
          createdAt: inv.createdAt || null,
          computed: adminDomain.formatPublicInvoice(inv),
          ...invoiceUrls(origin, inv.hash),
        }));
        return {
          result: { count: sliced.length, totalMatched: filtered.length, invoices: sliced },
          summary: `Listed ${sliced.length} invoices`,
        };
      },
    ));

    server.registerTool('get_invoice', {
      title: 'Get Invoice',
      description: 'Read one invoice by MongoDB _id, 32-char public hash, or 5-char shortHash.',
      annotations: { readOnlyHint: true },
      inputSchema: {
        idOrHash: z.string().min(1).describe('Invoice _id, hash, or shortHash'),
      },
    }, runTool(
      'get_invoice',
      'invoices:read',
      'invoice',
      (args) => args.idOrHash,
      async (args) => {
        const invoice = await adminDomain.findInvoice(args.idOrHash.trim());
        if (!invoice) {
          throw new Error('Invoice not found');
        }
        return {
          resourceId: String(invoice._id),
          result: {
            invoice,
            computed: adminDomain.formatPublicInvoice(invoice),
            ...invoiceUrls(origin, invoice.hash),
          },
          summary: `Fetched invoice ${invoice.shortHash || String(invoice._id)}`,
        };
      },
    ));

    server.registerTool('create_invoice', {
      title: 'Create Invoice',
      description: 'Create a V1/V2-compatible deposit, remaining-balance, or custom invoice.',
      annotations: { destructiveHint: false },
      inputSchema: {
        eventId: z.string().optional().describe('Show MongoDB _id or Hub event id (alias of showId)'),
        showId: z.string().optional().describe('Show MongoDB _id or Hub event id'),
        type: z.enum(['deposit', 'remaining', 'custom']).default('custom'),
        details: z.object({
          show: z.string().optional(),
          clientName: z.string().optional(),
          companyName: z.string().optional(),
          billingName: z.string().optional(),
          billingAddress: z.string().optional(),
          billingPhone: z.string().optional(),
          clientEmail: z.string().optional(),
          date: z.string().optional(),
          startTime: z.string().optional(),
          endTime: z.string().optional(),
          location: z.string().optional(),
          totalPrice: z.number().min(0).optional(),
          surcharges: z.array(surchargeSchema).optional(),
          notes: z.string().optional(),
        }).optional().describe('Ad-hoc snapshot details when not linked to an existing show'),
        customLineItems: z.array(z.object({
          description: z.string().min(1),
          amount: z.number(),
        })).optional(),
        customTotal: z.number().optional(),
      },
    }, runTool(
      'create_invoice',
      'invoices:write',
      'invoice',
      (args) => args.eventId || args.showId || null,
      async (args) => {
        const targetId = args.eventId || args.showId;
        const created = await adminDomain.createInvoice({
          ...(targetId ? { eventId: targetId } : {}),
          type: args.type,
          ...(args.details ? { details: args.details } : {}),
          ...(args.customLineItems ? { customLineItems: args.customLineItems } : {}),
          ...(args.customTotal !== undefined ? { customTotal: args.customTotal } : {}),
        });
        if (!created.ok) throw new Error(created.error);
        return {
          resourceId: String(created.invoice._id),
          result: {
            invoice: created.invoice,
            computed: adminDomain.formatPublicInvoice(created.invoice),
            ...invoiceUrls(origin, created.invoice.hash),
          },
          summary: `Created ${created.invoice.type} invoice ${created.invoice.shortHash || String(created.invoice._id)}`,
        };
      },
    ));

    return server;
  }

  app.post('/mcp', async (req, res) => {
    const origin = resolvePublicOrigin(req);
    const authHeader = req.header('authorization') || '';
    const token = authHeader.toLowerCase().startsWith('bearer ') ? authHeader.slice(7).trim() : '';
    const auth = await mcpAuth.authenticateBearer(token, findUserById);
    if (auth.status === 'unauthorized') {
      res.setHeader(
        'WWW-Authenticate',
        `Bearer realm="so-api-v2-mcp", resource_metadata="${origin}/.well-known/oauth-protected-resource"`,
      );
      return res.status(401).json({ error: auth.reason });
    }
    if (auth.status === 'forbidden') {
      await mcpAuth.recordAuditLog({
        actorUserId: auth.tokenRecord.userId,
        actorEmail: '',
        tokenId: auth.tokenRecord.id,
        tokenPrefix: auth.tokenRecord.tokenPrefix,
        authMethod: auth.tokenRecord.source === 'oauth' ? 'oauth' : 'bearer',
        toolName: 'mcp_connect',
        resourceType: 'mcp_endpoint',
        resourceId: null,
        status: 'denied',
        summary: auth.reason,
      });
      return res.status(403).json({ error: auth.reason });
    }

    const server = createScopedMcpServer({
      user: auth.user,
      tokenRecord: auth.tokenRecord,
      origin,
    });
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });
    res.on('close', () => {
      void transport.close().catch(() => {});
      void server.close().catch(() => {});
    });
    try {
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (error) {
      if (!res.headersSent) {
        res.status(500).json({
          jsonrpc: '2.0',
          error: {
            code: -32603,
            message: error instanceof Error ? error.message : 'Internal server error',
          },
          id: req.body?.id ?? null,
        });
      }
    }
  });

  const methodNotAllowed = (_req: Request, res: Response) => {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({
      jsonrpc: '2.0',
      error: { code: -32000, message: 'Method not allowed on stateless /mcp endpoint; use POST.' },
      id: null,
    });
  };
  app.get('/mcp', methodNotAllowed);
  app.delete('/mcp', methodNotAllowed);

  app.get('/api/v2/admin/mcp/config', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    const origin = resolvePublicOrigin(req);
    const [tokens, auditLogs] = await Promise.all([
      mcpAuth.listTokens(),
      mcpAuth.listAuditLogs(30),
    ]);
    return res.json({
      endpointUrl: `${origin}/mcp`,
      oauthMetadataUrl: `${origin}/.well-known/oauth-protected-resource`,
      availableScopes: [...ALL_MCP_SCOPES],
      tokens,
      auditLogs,
    });
  });

  app.post('/api/v2/admin/mcp/tokens', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    const name = clean(req.body?.name);
    if (!name || name.length > 80) {
      return res.status(400).json({ error: 'Token name (1–80 characters) is required' });
    }
    const scopes = normalizeMcpScopes(req.body?.scopes);
    if (!scopes) {
      return res.status(400).json({ error: 'Select at least one valid MCP scope' });
    }
    const rawExpires = req.body?.expiresInDays;
    let expiresInDays: number | null = null;
    if (rawExpires !== undefined && rawExpires !== null && rawExpires !== '') {
      const parsed = Number(rawExpires);
      if (!Number.isInteger(parsed) || parsed < 1 || parsed > 365) {
        return res.status(400).json({ error: 'expiresInDays must be null or a whole number between 1 and 365' });
      }
      expiresInDays = parsed;
    }

    const { rawToken, record } = await mcpAuth.createToken({
      name,
      userId: admin.id,
      scopes,
      source: 'manual',
      expiresInDays,
    });
    await mcpAuth.recordAuditLog({
      actorUserId: admin.id,
      actorEmail: admin.email,
      tokenId: record.id,
      tokenPrefix: record.tokenPrefix,
      authMethod: 'admin_session',
      toolName: 'create_mcp_token',
      resourceType: 'mcp_token',
      resourceId: record.id,
      status: 'ok',
      summary: `Created token "${record.name}" [${record.scopes.join(', ')}]`,
    });
    return res.status(201).json({ token: rawToken, record });
  });

  app.delete('/api/v2/admin/mcp/tokens/:id', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    const record = await mcpAuth.revokeTokenById(req.params.id);
    if (!record) return res.status(404).json({ error: 'MCP token not found' });
    await mcpAuth.recordAuditLog({
      actorUserId: admin.id,
      actorEmail: admin.email,
      tokenId: record.id,
      tokenPrefix: record.tokenPrefix,
      authMethod: 'admin_session',
      toolName: 'revoke_mcp_token',
      resourceType: 'mcp_token',
      resourceId: record.id,
      status: 'ok',
      summary: `Revoked token "${record.name}"`,
    });
    return res.json({ success: true, record });
  });
}
