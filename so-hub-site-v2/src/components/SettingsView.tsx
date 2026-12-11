import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Copy, Key, Loader2, Settings } from 'lucide-react';
import type { HubApiClient } from '../lib/api';
import type { McpConfigResponse, McpScope, User } from '../lib/types';

const ALL_SCOPES: { id: McpScope; label: string }[] = [
  { id: 'shows:read', label: 'Read shows' },
  { id: 'shows:write', label: 'Create/edit shows' },
  { id: 'invoices:read', label: 'Read invoices' },
  { id: 'invoices:write', label: 'Create invoices' },
];

export function SettingsView({
  currentUser,
  token,
  api,
}: {
  currentUser: User;
  token: string;
  api: HubApiClient;
}) {
  const [config, setConfig] = useState<McpConfigResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [tokenName, setTokenName] = useState('');
  const [selectedScopes, setSelectedScopes] = useState<McpScope[]>(['shows:read', 'shows:write', 'invoices:read', 'invoices:write']);
  const [expiresInDays, setExpiresInDays] = useState<number | null>(90);
  const [revealedToken, setRevealedToken] = useState<string | null>(null);
  const [copiedText, setCopiedText] = useState('');

  const load = useCallback(async () => {
    if (currentUser.role !== 'admin') return;
    setLoading(true);
    try {
      setConfig(await api.mcpConfig(token));
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Could not load MCP settings.');
    } finally {
      setLoading(false);
    }
  }, [currentUser.role, api, token]);

  useEffect(() => {
    void load();
  }, [load]);

  if (currentUser.role !== 'admin') {
    return <p className="text-sm text-[#9eafac]">Administrator access is required.</p>;
  }

  function copyValue(text: string) {
    navigator.clipboard?.writeText(text).then(() => {
      setCopiedText(text);
      setTimeout(() => setCopiedText(''), 1800);
    }).catch(() => {});
  }

  function toggleScope(scope: McpScope) {
    setSelectedScopes((prev) => (prev.includes(scope) ? prev.filter((item) => item !== scope) : [...prev, scope]));
  }

  async function handleCreateToken(e: FormEvent) {
    e.preventDefault();
    const trimmed = tokenName.trim();
    if (!trimmed || !selectedScopes.length) return;
    setCreating(true);
    try {
      const created = await api.createMcpToken(token, { name: trimmed, scopes: selectedScopes, expiresInDays });
      setRevealedToken(created.token);
      setTokenName('');
      await load();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Could not create token.');
    } finally {
      setCreating(false);
    }
  }

  async function handleRevoke(id: string, name: string) {
    if (!window.confirm(`Revoke MCP access for "${name}"?`)) return;
    try {
      await api.revokeMcpToken(token, id);
      await load();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Could not revoke token.');
    }
  }

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <Settings size={18} className="text-[#55d6a2]" />
          <h2 className="text-base font-semibold text-[#f5f4ed]">AI & MCP Connector</h2>
        </div>
        <p className="text-xs leading-relaxed text-[#9eafac]">
          Connect ChatGPT or Meta Muse using OAuth 2.1 over HTTPS, or pair a local CLI client with a revocable token. Show deletion is disabled in MCP.
        </p>

        {config ? (
          <div className="rounded border border-white/10 bg-[#112320] p-3">
            <p className="text-[11px] text-[#9eafac]">Remote MCP Endpoint (OAuth 2.1 + Streamable HTTP)</p>
            <div className="mt-1 flex items-center justify-between gap-2">
              <code className="truncate font-mono text-xs text-[#55d6a2]">{config.endpointUrl}</code>
              <button type="button" onClick={() => copyValue(config.endpointUrl)} className="inline-flex shrink-0 items-center gap-1 rounded border border-white/15 bg-[#0b1716] px-2.5 py-1 text-xs text-[#dce6e0]">
                <Copy size={12} /> {copiedText === config.endpointUrl ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>
        ) : null}

        <div className="rounded border border-white/10 bg-[#112320] p-3 text-xs text-[#9eafac] space-y-1">
          <p className="font-semibold text-[#f5f4ed]">Setup Instructions</p>
          <p>1. ChatGPT / Remote Muse: Add custom MCP connector using the HTTPS URL above and select OAuth, then sign in with your admin email and password.</p>
          <p>2. Local Dev / Muse Code CLI: Run <code className="font-mono text-[#55d6a2]">pnpm mcp:setup</code> in the monorepo root.</p>
        </div>
      </div>

      {revealedToken ? (
        <div className="rounded border border-[#55d6a2] bg-[#1a332e] p-3 space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#f5f4ed]">
            <Key size={15} className="text-[#55d6a2]" /> New Token (shown once)
          </div>
          <code className="block break-all font-mono text-xs text-[#55d6a2]">{revealedToken}</code>
          <div className="flex gap-2">
            <button type="button" onClick={() => copyValue(revealedToken)} className="rounded border border-white/15 bg-[#0b1716] px-2.5 py-1 text-xs text-[#dce6e0]">
              {copiedText === revealedToken ? 'Copied' : 'Copy'}
            </button>
            <button type="button" onClick={() => setRevealedToken(null)} className="rounded border border-white/15 bg-[#0b1716] px-2.5 py-1 text-xs text-[#9eafac]">
              Dismiss
            </button>
          </div>
        </div>
      ) : null}

      <form onSubmit={(e) => { void handleCreateToken(e); }} className="space-y-3 rounded border border-white/10 bg-[#112320] p-4">
        <h3 className="text-sm font-semibold text-[#f5f4ed]">Create Scoped Token</h3>
        <input
          type="text"
          required
          placeholder="Token label (e.g. Local Muse CLI)"
          value={tokenName}
          onChange={(e) => setTokenName(e.target.value)}
          className="w-full rounded border border-white/15 bg-[#0b1716] px-3 py-2 text-sm text-[#f5f4ed]"
        />
        <div className="flex flex-wrap gap-2">
          {ALL_SCOPES.map((s) => {
            const active = selectedScopes.includes(s.id);
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => toggleScope(s.id)}
                className={`rounded border px-2.5 py-1 text-xs ${active ? 'border-[#55d6a2] bg-[#1a332e] font-semibold text-[#55d6a2]' : 'border-white/15 text-[#9eafac]'}`}
              >
                {s.label}
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap gap-2">
          {[
            { label: '30 days', days: 30 },
            { label: '90 days', days: 90 },
            { label: '1 year', days: 365 },
            { label: 'Never', days: null },
          ].map((opt) => (
            <button
              key={opt.label}
              type="button"
              onClick={() => setExpiresInDays(opt.days)}
              className={`rounded border px-2.5 py-1 text-xs ${expiresInDays === opt.days ? 'border-[#55d6a2] bg-[#1a332e] font-semibold text-[#55d6a2]' : 'border-white/15 text-[#9eafac]'}`}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <button type="submit" disabled={creating} className="inline-flex items-center gap-2 rounded bg-[#55d6a2] px-4 py-2 text-xs font-bold text-[#092017] disabled:opacity-50">
          {creating ? <Loader2 size={14} className="animate-spin" /> : null} Generate Token
        </button>
      </form>

      <section className="space-y-2">
        <h3 className="text-sm font-semibold text-[#f5f4ed]">Active Connectors & Tokens</h3>
        {loading && !config ? <Loader2 className="animate-spin text-[#55d6a2]" /> : null}
        {config?.tokens.map((item) => {
          const isExpired = !item.revokedAt && Boolean(item.expiresAt && Date.parse(item.expiresAt) <= Date.now());
          return (
            <div key={item.id} className="flex items-center justify-between gap-3 border-b border-white/10 py-2.5 text-xs">
              <div>
                <p className="font-semibold text-[#f5f4ed]">
                  {item.name} {item.revokedAt ? '(Revoked)' : isExpired ? '(Expired)' : ''}
                </p>
                <p className="text-[#9eafac]">
                  {item.source === 'oauth' ? 'OAuth 2.1' : 'Bearer'} · {item.tokenPrefix}… · {item.scopes.join(', ')}
                </p>
              </div>
              {!item.revokedAt ? (
                <button type="button" onClick={() => { void handleRevoke(item.id, item.name); }} className="rounded border border-rose-400/50 px-2.5 py-1 text-xs font-semibold text-rose-200">
                  Revoke
                </button>
              ) : null}
            </div>
          );
        })}
      </section>

      <section className="space-y-2">
        <h3 className="text-sm font-semibold text-[#f5f4ed]">Recent MCP Audit Log</h3>
        {config?.auditLogs.slice(0, 15).map((entry) => (
          <div key={entry.id} className="border-b border-white/10 py-2 text-xs">
            <p className="font-semibold text-[#f5f4ed]">{entry.toolName} · {entry.status.toUpperCase()}</p>
            <p className="text-[#9eafac]">{entry.summary}</p>
            <p className="text-[11px] text-[#70827e]">{entry.timestamp.slice(0, 19).replace('T', ' ')} · {entry.authMethod}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
