import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Event } from '../lib/data';
import { colors } from './theme';
import { parseTorontoDateTime } from '../lib/date-time';
import { VectorIcon } from './vector-icon';

type EventInput = Pick<Event, 'title' | 'description' | 'startsAt' | 'endsAt' | 'location' | 'capacity'>;

export function CreateEventModal({ visible, onClose, onSubmit }: { visible: boolean; onClose: () => void; onSubmit: (input: EventInput, publishToFeed: boolean) => Promise<void> }) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState('');
  const [date, setDate] = useState('');
  const [start, setStart] = useState('14:00');
  const [end, setEnd] = useState('17:00');
  const [capacity, setCapacity] = useState('');
  const [publishToFeed, setPublishToFeed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save() {
    const startsAt = parseTorontoDateTime(date, start), endsAt = parseTorontoDateTime(date, end);
    if (!title.trim() || !location.trim() || !startsAt || !endsAt || endsAt <= startsAt) { setError('Add a title, location, and valid same-day start/end times.'); return; }
    const count = capacity.trim() ? Number(capacity) : null;
    if (count !== null && (!Number.isInteger(count) || count < 1)) { setError('Capacity must be a positive whole number.'); return; }
    setError(''); setBusy(true);
    try {
      await onSubmit({ title: title.trim(), description: description.trim(), startsAt, endsAt, location: location.trim(), capacity: count }, publishToFeed);
      setTitle(''); setDescription(''); setLocation(''); setDate(''); setStart('14:00'); setEnd('17:00'); setCapacity(''); setPublishToFeed(false);
      onClose();
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Could not create event.'); }
    finally { setBusy(false); }
  }

  return <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}><KeyboardAvoidingView style={styles.safe} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={styles.header}><Text style={styles.headerTitle}>New event</Text><Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={styles.close}><VectorIcon name="close" color={colors.text} /></Pressable></View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <Text style={styles.helper}>An Event can appear in Events without a Home post. Times are Toronto local time.</Text>
        <Field label="Event title *" value={title} onChangeText={setTitle} placeholder="Harbourfront Festival" />
        <Field label="Description" value={description} onChangeText={setDescription} placeholder="What should members know?" multiline />
        <Field label="Location *" value={location} onChangeText={setLocation} placeholder="Venue or address" />
        <Field label="Date * (YYYY-MM-DD)" value={date} onChangeText={setDate} placeholder="2026-11-21" />
        <View style={styles.row}><View style={styles.half}><Field label="Start (HH:MM)" value={start} onChangeText={setStart} placeholder="14:00" /></View><View style={styles.half}><Field label="End (HH:MM)" value={end} onChangeText={setEnd} placeholder="17:00" /></View></View>
        <Field label="Capacity (optional)" value={capacity} onChangeText={setCapacity} placeholder="Unlimited" keyboardType="numeric" />
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: publishToFeed }} onPress={() => setPublishToFeed(!publishToFeed)} style={styles.checkboxRow}><View style={[styles.checkbox, publishToFeed && styles.checked]}>{publishToFeed ? <VectorIcon name="check" color={colors.accentInk} size={14} /> : null}</View><Text style={styles.checkboxLabel}>Also publish a post on Home</Text></Pressable>
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        <Pressable accessibilityRole="button" disabled={busy} onPress={() => { void save(); }} style={[styles.save, busy && styles.disabled]}><Text style={styles.saveText}>{busy ? 'Creating…' : 'Create event'}</Text></Pressable>
      </ScrollView>
    </KeyboardAvoidingView></SafeAreaView>
  </Modal>;
}

function Field({ label, ...props }: { label: string; value: string; onChangeText: (text: string) => void; placeholder: string; multiline?: boolean; keyboardType?: 'numeric' }) {
  return <View style={styles.field}><Text style={styles.label}>{label}</Text><TextInput {...props} placeholderTextColor={colors.muted} style={[styles.input, props.multiline && styles.multiline]} textAlignVertical={props.multiline ? 'top' : 'center'} /></View>;
}
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background }, header: { height: 52, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.panel, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  headerTitle: { color: colors.text, fontSize: 19, fontWeight: '600', flex: 1 }, close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  content: { padding: 16, paddingBottom: 36 }, helper: { color: colors.muted, fontSize: 13, lineHeight: 19, marginBottom: 12 },
  field: { marginBottom: 12 }, label: { color: colors.text, fontSize: 12, fontWeight: '600', marginBottom: 6 }, input: { height: 44, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.panel, color: colors.text, borderRadius: 5, paddingHorizontal: 11, fontSize: 14 }, multiline: { height: 82, paddingTop: 10 },
  row: { flexDirection: 'row', gap: 10 }, half: { flex: 1 }, checkboxRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10 }, checkbox: { width: 20, height: 20, borderWidth: 1, borderColor: colors.line, borderRadius: 4, alignItems: 'center', justifyContent: 'center' }, checked: { backgroundColor: colors.accent, borderColor: colors.accent }, checkboxLabel: { color: colors.text, fontSize: 14 },
  error: { color: colors.danger, fontSize: 13, marginTop: 8 }, save: { height: 48, backgroundColor: colors.accent, borderRadius: 5, alignItems: 'center', justifyContent: 'center', marginTop: 16 }, saveText: { color: colors.accentInk, fontSize: 15, fontWeight: '700' }, disabled: { opacity: 0.5 },
});
