import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useFocusEffect, type Href } from 'expo-router';
import { Screen } from '../../components/ui';
import { colors } from '../../components/theme';
import { useHub } from '../../lib/hub-context';
import { VectorIcon } from '../../components/vector-icon';
import { GenderPicker } from '../../components/gender-picker';
import type { User } from '../../lib/data';

const states: User['status'][] = ['active', 'inactive', 'suspended'];
export default function ManagementScreen() {
  const hub = useHub();
  const [legacyExpanded, setLegacyExpanded] = useState(false);
  const [users, setUsers] = useState<User[]>([]);
  const [selected, setSelected] = useState<User | null>(null);
  const [form, setForm] = useState<Partial<User>>({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const load = useCallback(async () => { if (hub.currentUser.role !== 'admin') return; setLoading(true); try { setUsers(await hub.managementUsers()); } catch (error) { Alert.alert('Could not load users', error instanceof Error ? error.message : 'Try again.'); } finally { setLoading(false); } }, [hub.currentUser.role, hub.managementUsers]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  if (hub.currentUser.role !== 'admin') return <Screen><Text style={styles.meta}>Administrator access is required.</Text></Screen>;
  const open = (user: User) => { setSelected(user); setForm({ email: user.email, username: user.username, displayName: user.displayName, fullName: user.fullName, birthdate: user.birthdate, gender: user.gender, description: user.description, phone: user.phone, status: ['approved'].includes(user.status) ? 'active' : user.status === 'pending' ? 'inactive' : user.status === 'rejected' ? 'suspended' : user.status, role: user.role }); };
  const save = async () => {
    if (!selected) return;
    setSaving(true);
    try {
      const updated = await hub.updateManagedUser(selected.id, {
        email: form.email, username: form.username, displayName: form.displayName, fullName: form.fullName,
        birthdate: form.birthdate, gender: form.gender, description: form.description, phone: form.phone,
      });
      setUsers((items) => items.map((item) => item.id === updated.id ? updated : item));
      if (form.role !== selected.role || form.status !== selected.status) {
        setSelected(updated);
        Alert.alert('Details saved', 'Access changes were not included. Save them separately below.');
      } else setSelected(null);
    }
    catch (error) { Alert.alert('Could not save user', error instanceof Error ? error.message : 'Try again.'); }
    finally { setSaving(false); }
  };
  const saveAccess = () => {
    if (!selected || (form.role === selected.role && form.status === selected.status)) return;
    Alert.alert('Save access changes?', 'These settings change account access. Profile details are saved separately.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Save access', onPress: () => { void (async () => {
        setSaving(true);
        try {
          const updated = await hub.updateManagedAccess(selected.id, {
            role: form.role || selected.role, status: form.status || selected.status,
            expectedRole: selected.role, expectedStatus: selected.status,
          });
          setUsers((items) => items.map((item) => item.id === updated.id ? updated : item));
          setSelected(updated);
          setForm((previous) => ({ ...previous, role: updated.role, status: updated.status }));
        } catch (error) { Alert.alert('Could not change access', error instanceof Error ? error.message : 'Try again.'); }
        finally { setSaving(false); }
      })(); } },
    ]);
  };
  const userRow = (user: User) => <Pressable key={user.id} accessibilityRole="button" onPress={() => open(user)} style={styles.row}><View style={styles.rowText}><Text style={styles.name}>{user.displayName || user.fullName}</Text><Text style={styles.meta}>@{user.username} · {user.email}</Text></View><Text style={styles.edit}>Edit</Text></Pressable>;
  return <Screen refreshing={loading} onRefresh={() => { void load(); }}>
    <Pressable accessibilityRole="button" onPress={() => router.push('/settings' as Href)} style={styles.settingsRow}>
      <View style={styles.settingsIcon}><VectorIcon name="settings" color={colors.accent} size={18} /></View>
      <View style={styles.rowText}><Text style={styles.name}>Hub Settings</Text><Text style={styles.meta}>AI & MCP Connectors (OAuth 2.1 & Tokens)</Text></View>
      <Text style={styles.edit}>Open</Text>
    </Pressable>
    {states.map((status) => {
      const group = users.filter((user) => (user.status === 'approved' ? 'active' : user.status === 'pending' ? 'inactive' : user.status === 'rejected' ? 'suspended' : user.status) === status);
      const legacy = status === 'inactive' ? group.filter((user) => !!user.legacyImportId) : [];
      const regular = status === 'inactive' ? group.filter((user) => !user.legacyImportId) : group;
      return <View key={status} style={styles.group}><Text style={styles.heading}>{status === 'active' ? 'Team members' : status === 'inactive' ? 'Waiting for approval' : 'Suspended'} <Text style={styles.count}>{group.length}</Text></Text>
        {regular.map(userRow)}
        {legacy.length ? <View><Pressable accessibilityRole="button" accessibilityState={{ expanded: legacyExpanded }} onPress={() => setLegacyExpanded((value) => !value)} style={styles.row}><View style={styles.rowText}><Text style={styles.name}>Legacy accounts</Text><Text style={styles.meta}>{legacy.length} waiting for approval</Text></View><VectorIcon name={legacyExpanded ? 'up' : 'down'} color={colors.muted} size={18} /></Pressable>{legacyExpanded ? legacy.map(userRow) : null}</View> : null}
      </View>;
    })}
    <Modal visible={!!selected} animationType="slide" onRequestClose={() => setSelected(null)}>
      <View style={styles.modal}><View style={styles.modalHeader}><Pressable onPress={() => setSelected(null)}><Text style={styles.action}>Cancel</Text></Pressable><Text style={styles.heading}>User settings</Text><Pressable onPress={() => void save()} disabled={saving}>{saving ? <ActivityIndicator color={colors.accent} /> : <Text style={styles.action}>Save</Text>}</Pressable></View>
        <ScrollView keyboardShouldPersistTaps="handled">
          <Text style={styles.meta}>User ID: {selected?.id}</Text>
          {(['email', 'username', 'displayName', 'fullName', 'birthdate'] as const).map((field) => <View key={field} style={styles.field}><Text style={styles.label}>{field === 'displayName' ? 'Display name' : field === 'fullName' ? 'Full name' : field[0]!.toUpperCase() + field.slice(1)}</Text><TextInput value={String(form[field] ?? '')} onChangeText={(value) => setForm((prev) => ({ ...prev, [field]: value }))} autoCapitalize={field === 'email' || field === 'username' ? 'none' : 'sentences'} style={styles.input} /></View>)}
          <GenderPicker label="Gender" value={String(form.gender ?? '')} onChange={(value) => setForm((prev) => ({ ...prev, gender: value }))} />
          {(['phone', 'description'] as const).map((field) => <View key={field} style={styles.field}><Text style={styles.label}>{field[0]!.toUpperCase() + field.slice(1)}</Text><TextInput value={String(form[field] ?? '')} onChangeText={(value) => setForm((prev) => ({ ...prev, [field]: value }))} autoCapitalize="sentences" style={styles.input} /></View>)}
          {selected?.id === hub.currentUser.id ? <Text style={styles.meta}>Your own account status and access role can’t be changed here.</Text> : <>
            <Text style={styles.label}>Account status</Text><View style={styles.choices}>{states.map((status) => <Pressable key={status} onPress={() => setForm((prev) => ({ ...prev, status }))} style={[styles.choice, form.status === status && styles.choiceSelected]}><Text style={[styles.choiceText, form.status === status && styles.choiceTextSelected]}>{status}</Text></Pressable>)}</View>
            <Text style={styles.label}>Access</Text>{selected?.role === 'admin'
              ? <Text style={styles.meta}>Administrator roles are retained. Suspend the account to restrict access.</Text>
              : <View style={styles.choices}>{(['member', 'admin'] as const).map((role) => <Pressable key={role} onPress={() => setForm((prev) => ({ ...prev, role }))} style={[styles.choice, form.role === role && styles.choiceSelected]}><Text style={[styles.choiceText, form.role === role && styles.choiceTextSelected]}>{role}</Text></Pressable>)}</View>}
            <Pressable accessibilityRole="button" disabled={saving || (form.role === selected?.role && form.status === selected?.status)} onPress={saveAccess} style={[styles.accessSave, (saving || (form.role === selected?.role && form.status === selected?.status)) && styles.disabled]}><Text style={styles.action}>Save access changes</Text></Pressable>
          </>}
        </ScrollView>
      </View>
    </Modal>
  </Screen>;
}
const styles = StyleSheet.create({ settingsRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, marginBottom: 18, backgroundColor: colors.panel, borderWidth: 1, borderColor: colors.line, borderRadius: 4 }, settingsIcon: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.panelAlt, alignItems: 'center', justifyContent: 'center' }, group: { marginBottom: 24 }, heading: { color: colors.text, fontSize: 17, fontWeight: '700', marginBottom: 8 }, count: { color: colors.muted, fontWeight: '400' }, row: { minHeight: 62, flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line, paddingVertical: 10 }, rowText: { flex: 1 }, name: { color: colors.text, fontSize: 15, fontWeight: '600' }, meta: { color: colors.muted, fontSize: 12, marginTop: 3 }, edit: { color: colors.accent, padding: 8 }, modal: { flex: 1, backgroundColor: colors.background, paddingTop: 50, paddingHorizontal: 16 }, modalHeader: { height: 52, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line, marginBottom: 16 }, action: { color: colors.accent, fontWeight: '700', padding: 8 }, accessSave: { alignSelf: 'flex-start', borderWidth: 1, borderColor: colors.line, borderRadius: 4, marginBottom: 20 }, disabled: { opacity: 0.45 }, field: { marginBottom: 14 }, label: { color: colors.muted, fontSize: 12, marginBottom: 5, textTransform: 'capitalize' }, input: { minHeight: 44, paddingHorizontal: 12, color: colors.text, backgroundColor: colors.panel, borderRadius: 4 }, choices: { flexDirection: 'row', gap: 8, marginTop: 8, marginBottom: 18 }, choice: { borderWidth: 1, borderColor: colors.line, paddingVertical: 9, paddingHorizontal: 12, borderRadius: 4 }, choiceSelected: { borderColor: colors.accent, backgroundColor: colors.panelAlt }, choiceText: { color: colors.muted, textTransform: 'capitalize' }, choiceTextSelected: { color: colors.accent, fontWeight: '700' } });
