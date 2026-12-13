import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Copy, Key, Loader2, Settings } from 'lucide-react';
import { resolveOriginFromApiBase, type HubApiClient } from '../lib/api';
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

  const expectedOrigin = resolveOriginFromApiBase(api.baseUrl);
  const expectedMcpUrl = expectedOrigin ? `${expectedOrigin}/mcp` : '';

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
    return <p className="text-sm text-[#a6adc8]">Administrator access is required.</p>;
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

  const originMismatch = Boolean(config && expectedMcpUrl && config.endpointUrl !== expectedMcpUrl);

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <Settings size={18} className="text-[#cba6f7]" />
          <h2 className="text-base font-semibold text-[#cdd6f4]">AI & MCP Connector</h2>
        </div>
        <p className="text-xs leading-relaxed text-[#a6adc8]">
          Connect ChatGPT or Meta Muse using OAuth 2.1 over HTTPS, or pair a local CLI client with a revocable token. Show deletion is disabled in MCP.
        </p>

        {originMismatch ? (
          <div className="rounded border border-[#f9e2af]/50 bg-[#f9e2af]/10 p-3 text-xs text-[#f9e2af]">
            API server reported <code className="font-mono">{config?.endpointUrl}</code> instead of <code className="font-mono">{expectedMcpUrl}</code>. Update <code className="font-mono">SO_MCP_PUBLIC_ORIGIN={expectedOrigin}</code> in your VPS <code className="font-mono">.env</code> and restart <code className="font-mono">so-api-v2</code>.
          </div>
        ) : null}

        {config ? (
          <div className="rounded border border-[#313244] bg-[#181825] p-3">
            <p className="text-[11px] text-[#a6adc8]">Remote MCP Endpoint (OAuth 2.1 + Streamable HTTP)</p>
            <div className="mt-1 flex items-center justify-between gap-2">
              <code className="truncate font-mono text-xs text-[#cba6f7]">{config.endpointUrl}</code>
              <button type="button" onClick={() => copyValue(config.endpointUrl)} className="inline-flex shrink-0 items-center gap-1 rounded border border-[#313244] bg-[#1e1e2e] px-2.5 py-1 text-xs text-[#cdd6f4]">
                <Copy size={12} /> {copiedText === config.endpointUrl ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>
        ) : null}

        <div className="space-y-1 rounded border border-[#313244] bg-[#181825] p-3 text-xs text-[#a6adc8]">
          <p className="font-semibold text-[#cdd6f4]">Setup Instructions</p>
          <p>1. ChatGPT / Remote Muse: Add custom MCP connector using the HTTPS URL above and select OAuth, then sign in with your admin email and password.</p>
          <p>2. Local Dev / Muse Code CLI: Run <code className="font-mono text-[#cba6f7]">pnpm mcp:setup</code> in the monorepo root.</p>
        </div>
      </div>

      {revealedToken ? (
        <div className="space-y-2 rounded border border-[#cba6f7] bg-[#313244] p-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#cdd6f4]">
            <Key size={15} className="text-[#cba6f7]" /> New Token (shown once)
          </div>
          <code className="block break-all font-mono text-xs text-[#cba6f7]">{revealedToken}</code>
          <div className="flex gap-2">
            <button type="button" onClick={() => copyValue(revealedToken)} className="rounded border border-[#313244] bg-[#181825] px-2.5 py-1 text-xs text-[#cdd6f4]">
              {copiedText === revealedToken ? 'Copied' : 'Copy'}
            </button>
            <button type="button" onClick={() => setRevealedToken(null)} className="rounded border border-[#313244] bg-[#181825] px-2.5 py-1 text-xs text-[#a6adc8]">
              Dismiss
            </button>
          </div>
        </div>
      ) : null}

      <form onSubmit={(e) => { void handleCreateToken(e); }} className="space-y-3 rounded border border-[#313244] bg-[#181825] p-4">
        <h3 className="text-sm font-semibold text-[#cdd6f4]">Create Scoped Token</h3>
        <input
          type="text"
          required
          placeholder="Token label (e.g. Local Muse CLI)"
          value={tokenName}
          onChange={(e) => setTokenName(e.target.value)}
          className="w-full rounded border border-[#313244] bg-[#1e1e2e] px-3 py-2 text-sm text-[#cdd6f4]"
        />
        <div className="flex flex-wrap gap-2">
          {ALL_SCOPES.map((s) => {
            const active = selectedScopes.includes(s.id);
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => toggleScope(s.id)}
                className={`rounded border px-2.5 py-1 text-xs ${active ? 'border-[#cba6f7] bg-[#313244] font-semibold text-[#cba6f7]' : 'border-[#313244] text-[#a6adc8]'}`}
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
              className={`rounded border px-2.5 py-1 text-xs ${expiresInDays === opt.days ? 'border-[#cba6f7] bg-[#313244] font-semibold text-[#cba6f7]' : 'border-[#313244] text-[#a6adc8]'}`}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <button type="submit" disabled={creating} className="inline-flex items-center gap-2 rounded bg-[#cba6f7] px-4 py-2 text-xs font-bold text-[#11111b] disabled:opacity-50">
          {creating ? <Loader2 size={14} className="animate-spin" /> : null} Generate Token
        </button>
      </form>

      <section className="space-y-2">
        <h3 className="text-sm font-semibold text-[#cdd6f4]">Active Connectors & Tokens</h3>
        {loading && !config ? <Loader2 className="animate-spin text-[#cba6f7]" /> : null}
        {config?.tokens.map((item) => {
          const isExpired = !item.revokedAt && Boolean(item.expiresAt && Date.parse(item.expiresAt) <= Date.now());
          return (
            <div key={item.id} className="flex items-center justify-between gap-3 border-b border-[#313244] py-2.5 text-xs">
              <div>
                <p className="font-semibold text-[#cdd6f4]">
                  {item.name} {item.revokedAt ? '(Revoked)' : isExpired ? '(Expired)' : ''}
                </p>
                <p className="text-[#a6adc8]">
                  {item.source === 'oauth' ? 'OAuth 2.1' : 'Bearer'} · {item.tokenPrefix}… · {item.scopes.join(', ')}
                </p>
              </div>
              {!item.revokedAt ? (
                <button type="button" onClick={() => { void handleRevoke(item.id, item.name); }} className="rounded border border-[#f38ba8]/50 px-2.5 py-1 text-xs font-semibold text-[#f38ba8]">
                  Revoke
                </button>
              ) : null}
            </div>
          );
        })}
      </section>

      <section className="space-y-2">
        <h3 className="text-sm font-semibold text-[#cdd6f4]">Recent MCP Audit Log</h3>
        {config?.auditLogs.slice(0, 15).map((entry) => (
          <div key={entry.id} className="border-b border-[#313244] py-2 text-xs">
            <p className="font-semibold text-[#cdd6f4]">{entry.toolName} · {entry.status.toUpperCase()}</p>
            <p className="text-[#a6adc8]">{entry.summary}</p>
            <p className="text-[11px] text-[#a6adc8]/75">{entry.timestamp.slice(0, 19).replace('T', ' ')} · {entry.authMethod}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
