import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Screen } from '../components/ui';
import { colors } from '../components/theme';
import { VectorIcon } from '../components/vector-icon';
import { useHub } from '../lib/hub-context';
import type { McpConfigResponse, McpScope } from '../lib/data';

const ALL_SCOPES: { id: McpScope; label: string }[] = [
  { id: 'shows:read', label: 'Read shows' },
  { id: 'shows:write', label: 'Create/edit shows' },
  { id: 'invoices:read', label: 'Read invoices' },
  { id: 'invoices:write', label: 'Create invoices' },
];

const EXPIRY_OPTIONS: { label: string; days: number | null }[] = [
  { label: '30 days', days: 30 },
  { label: '90 days', days: 90 },
  { label: '1 year', days: 365 },
  { label: 'Never', days: null },
];

export default function HubSettingsScreen() {
  const hub = useHub();
  const [config, setConfig] = useState<McpConfigResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [tokenName, setTokenName] = useState('');
  const [selectedScopes, setSelectedScopes] = useState<McpScope[]>(['shows:read', 'shows:write', 'invoices:read', 'invoices:write']);
  const [expiresInDays, setExpiresInDays] = useState<number | null>(90);
  const [revealedToken, setRevealedToken] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (hub.currentUser.role !== 'admin') return;
    setLoading(true);
    try {
      setConfig(await hub.mcpConfig());
    } catch (error) {
      Alert.alert('Could not load MCP settings', error instanceof Error ? error.message : 'Try again.');
    } finally {
      setLoading(false);
    }
  }, [hub.currentUser.role, hub.mcpConfig]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  if (hub.currentUser.role !== 'admin') {
    return (
      <Screen>
        <Text style={styles.meta}>Administrator access is required.</Text>
      </Screen>
    );
  }

  const toggleScope = (scope: McpScope) => {
    setSelectedScopes((prev) => (prev.includes(scope) ? prev.filter((item) => item !== scope) : [...prev, scope]));
  };

  const handleCreateToken = async () => {
    const trimmed = tokenName.trim();
    if (!trimmed) {
      Alert.alert('Name required', 'Enter a label for this connector token (e.g. "Local Muse CLI").');
      return;
    }
    if (!selectedScopes.length) {
      Alert.alert('Scopes required', 'Select at least one permission scope.');
      return;
    }
    setCreating(true);
    try {
      const created = await hub.createMcpToken({
        name: trimmed,
        scopes: selectedScopes,
        expiresInDays,
      });
      setRevealedToken(created.token);
      setTokenName('');
      await load();
    } catch (error) {
      Alert.alert('Could not create token', error instanceof Error ? error.message : 'Try again.');
    } finally {
      setCreating(false);
    }
  };

  const confirmRevoke = (id: string, name: string) => {
    Alert.alert('Revoke MCP access?', `"${name}" will immediately stop working for any connected agent.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Revoke',
        style: 'destructive',
        onPress: () => {
          void (async () => {
            setRevokingId(id);
            try {
              await hub.revokeMcpToken(id);
              await load();
            } catch (error) {
              Alert.alert('Could not revoke token', error instanceof Error ? error.message : 'Try again.');
            } finally {
              setRevokingId(null);
            }
          })();
        },
      },
    ]);
  };

  return (
    <Screen refreshing={loading} onRefresh={() => { void load(); }}>
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <VectorIcon name="settings" color={colors.accent} size={18} />
          <Text style={styles.heading}>AI & MCP Connector</Text>
        </View>
        <Text style={styles.body}>
          Connect ChatGPT or Meta Muse using OAuth 2.1 over HTTPS, or pair a local CLI client with a revocable token. Show deletion is disabled in MCP.
        </Text>
        {config ? (
          <View style={styles.codeBox}>
            <Text style={styles.codeLabel}>Remote MCP Endpoint (OAuth 2.1 + Streamable HTTP)</Text>
            <Text selectable style={styles.codeText}>{config.endpointUrl}</Text>
            <View style={styles.rowActions}>
              <Pressable accessibilityRole="button" onPress={() => { void Share.share({ message: config.endpointUrl }).catch(() => {}); }} style={styles.smallButton}>
                <Text style={styles.smallButtonText}>Share URL</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Setup Instructions</Text>
          <Text style={styles.meta}>
            1. ChatGPT / Remote Muse: Add custom MCP connector using the HTTPS URL above and select OAuth; sign in with your admin email and password on the consent screen.
          </Text>
          <Text style={styles.meta}>
            2. Local Dev / Muse Code CLI: Run <Text style={styles.mono}>pnpm mcp:setup</Text> in the monorepo root (defaults to V2 testing).
          </Text>
        </View>
      </View>

      {revealedToken ? (
        <View style={styles.secretBanner}>
          <View style={styles.sectionHeader}>
            <VectorIcon name="key" color={colors.accent} size={18} />
            <Text style={styles.cardTitle}>New Token (shown once)</Text>
          </View>
          <Text selectable style={styles.codeText}>{revealedToken}</Text>
          <View style={styles.rowActions}>
            <Pressable accessibilityRole="button" onPress={() => { void Share.share({ message: revealedToken }).catch(() => {}); }} style={styles.smallButton}>
              <Text style={styles.smallButtonText}>Share</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => setRevealedToken(null)} style={styles.smallButton}>
              <Text style={styles.smallButtonText}>Dismiss</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      <View style={styles.section}>
        <Text style={styles.heading}>Create Scoped Token</Text>
        <Text style={styles.label}>Token Label</Text>
        <TextInput
          value={tokenName}
          onChangeText={setTokenName}
          placeholder="e.g. Local Muse CLI"
          placeholderTextColor={colors.muted}
          style={styles.input}
        />
        <Text style={styles.label}>Scopes</Text>
        <View style={styles.chips}>
          {ALL_SCOPES.map((scope) => {
            const active = selectedScopes.includes(scope.id);
            return (
              <Pressable
                key={scope.id}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: active }}
                onPress={() => toggleScope(scope.id)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{scope.label}</Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={styles.label}>Expiration</Text>
        <View style={styles.chips}>
          {EXPIRY_OPTIONS.map((opt) => {
            const active = expiresInDays === opt.days;
            return (
              <Pressable
                key={opt.label}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
                onPress={() => setExpiresInDays(opt.days)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{opt.label}</Text>
              </Pressable>
            );
          })}
        </View>
        <Pressable
          accessibilityRole="button"
          disabled={creating}
          onPress={() => { void handleCreateToken(); }}
          style={[styles.primaryButton, creating && styles.disabled]}
        >
          {creating ? <ActivityIndicator color={colors.accentInk} /> : <Text style={styles.primaryButtonText}>Generate Token</Text>}
        </Pressable>
      </View>

      <View style={styles.section}>
        <Text style={styles.heading}>Active Connectors & Tokens</Text>
        {!config?.tokens.length ? <Text style={styles.meta}>No MCP tokens or OAuth grants yet.</Text> : null}
        {config?.tokens.map((item) => {
          const isExpired = !item.revokedAt && Boolean(item.expiresAt && Date.parse(item.expiresAt) <= Date.now());
          return (
            <View key={item.id} style={styles.listRow}>
              <View style={styles.rowText}>
                <Text style={styles.cardTitle}>
                  {item.name} {item.revokedAt ? '(Revoked)' : isExpired ? '(Expired)' : ''}
                </Text>
                <Text style={styles.meta}>
                  {item.source === 'oauth' ? 'OAuth 2.1' : 'Bearer'} · {item.tokenPrefix}… · {item.scopes.join(', ')}
                </Text>
                <Text style={styles.meta}>
                  Created {item.createdAt.slice(0, 10)}
                  {item.lastUsedAt ? ` · Last used ${item.lastUsedAt.slice(0, 10)}` : ''}
                  {item.expiresAt ? ` · Expires ${item.expiresAt.slice(0, 10)}` : ' · No expiry'}
                </Text>
              </View>
              {!item.revokedAt ? (
                <Pressable
                  accessibilityRole="button"
                  disabled={revokingId === item.id}
                  onPress={() => confirmRevoke(item.id, item.name)}
                  style={styles.revokeButton}
                >
                  <Text style={styles.revokeText}>{revokingId === item.id ? '…' : 'Revoke'}</Text>
                </Pressable>
              ) : null}
            </View>
          );
        })}
      </View>

      <View style={styles.section}>
        <Text style={styles.heading}>Recent MCP Audit Log</Text>
        {!config?.auditLogs.length ? <Text style={styles.meta}>No MCP activity recorded yet.</Text> : null}
        {config?.auditLogs.slice(0, 15).map((entry) => (
          <View key={entry.id} style={styles.listRow}>
            <View style={styles.rowText}>
              <Text style={styles.cardTitle}>
                {entry.toolName} · {entry.status.toUpperCase()}
              </Text>
              <Text style={styles.meta}>{entry.summary}</Text>
              <Text style={styles.meta}>
                {entry.timestamp.slice(0, 19).replace('T', ' ')} · {entry.authMethod}
                {entry.actorEmail ? ` · ${entry.actorEmail}` : ''}
              </Text>
            </View>
          </View>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { marginBottom: 24 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  heading: { color: colors.text, fontSize: 17, fontWeight: '700', marginBottom: 8 },
  body: { color: colors.muted, fontSize: 13, lineHeight: 19, marginBottom: 12 },
  card: { padding: 12, borderRadius: 4, backgroundColor: colors.panel, borderWidth: 1, borderColor: colors.line, gap: 6 },
  cardTitle: { color: colors.text, fontSize: 14, fontWeight: '600' },
  meta: { color: colors.muted, fontSize: 12, lineHeight: 17, marginTop: 2 },
  mono: { fontFamily: 'monospace', color: colors.accent },
  codeBox: { padding: 12, borderRadius: 4, backgroundColor: colors.panel, borderWidth: 1, borderColor: colors.line, marginBottom: 10 },
  codeLabel: { color: colors.muted, fontSize: 11, marginBottom: 4 },
  codeText: { color: colors.accent, fontFamily: 'monospace', fontSize: 12 },
  secretBanner: { padding: 12, borderRadius: 4, backgroundColor: colors.panelAlt, borderWidth: 1, borderColor: colors.accent, marginBottom: 20, gap: 6 },
  rowActions: { flexDirection: 'row', gap: 8, marginTop: 8 },
  smallButton: { paddingVertical: 6, paddingHorizontal: 10, borderRadius: 4, backgroundColor: colors.panelAlt, borderWidth: 1, borderColor: colors.line },
  smallButtonText: { color: colors.accent, fontSize: 12, fontWeight: '600' },
  label: { color: colors.muted, fontSize: 12, marginTop: 10, marginBottom: 6 },
  input: { minHeight: 44, paddingHorizontal: 12, color: colors.text, backgroundColor: colors.panel, borderRadius: 4, borderWidth: 1, borderColor: colors.line },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingVertical: 8, paddingHorizontal: 11, borderRadius: 4, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.panel },
  chipActive: { borderColor: colors.accent, backgroundColor: colors.panelAlt },
  chipText: { color: colors.muted, fontSize: 12 },
  chipTextActive: { color: colors.accent, fontWeight: '700' },
  primaryButton: { marginTop: 14, minHeight: 44, borderRadius: 4, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  primaryButtonText: { color: colors.accentInk, fontWeight: '700', fontSize: 14 },
  disabled: { opacity: 0.5 },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  rowText: { flex: 1 },
  revokeButton: { paddingVertical: 7, paddingHorizontal: 11, borderRadius: 4, borderWidth: 1, borderColor: colors.danger, backgroundColor: colors.panelAlt },
  revokeText: { color: colors.danger, fontSize: 12, fontWeight: '600' },
});
