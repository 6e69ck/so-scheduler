import { useState } from 'react';
import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from './theme';
const dateString = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const dateParts = (value: string) => /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/.exec(value);
const dateFromValue = (value: string) => {
  const parts = dateParts(value);
  return parts ? new Date(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]), 12) : new Date();
};
const timeFromValue = (value: string, dateValue?: string) => {
  const time = /^([0-2][0-9]):([0-5][0-9])$/.exec(value);
  const date = dateParts(dateValue || '');
  return new Date(date ? Number(date[1]) : 2026, date ? Number(date[2]) - 1 : 0, date ? Number(date[3]) : 1, time ? Number(time[1]) : 12, time ? Number(time[2]) : 0);
};

export function MaterialDateField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const [visible, setVisible] = useState(false);
  const [draft, setDraft] = useState(() => dateFromValue(value));
  const title = value ? dateFromValue(value).toLocaleDateString('en-CA', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) : 'Select date';
  function open() { setDraft(dateFromValue(value)); setVisible(true); }
  function select(date: Date) {
    setDraft(date);
    const formatted = dateString(date);
    if (Platform.OS === 'android') { onChange(formatted); setVisible(false); }
  }
  const picker = <DateTimePicker value={draft} mode="date" display="default" presentation="dialog" accentColor={colors.accent} themeVariant="dark" onValueChange={(_, date) => select(date)} onDismiss={() => setVisible(false)} />;
  return <View style={styles.field}>
    <Text style={styles.label}>{label}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${title}`} onPress={open} style={styles.trigger}><Text style={styles.value}>{title}</Text><Text style={styles.hint}>Choose date</Text></Pressable>
    {Platform.OS === 'android' ? visible ? picker : null : <Modal visible={visible} transparent animationType="fade" onRequestClose={() => setVisible(false)}><View style={styles.backdrop}><View style={styles.dialog}><Text style={styles.dialogTitle}>{label}</Text><DateTimePicker value={draft} mode="date" display="inline" accentColor={colors.accent} themeVariant="dark" onValueChange={(_, date) => setDraft(date)} /><View style={styles.actions}><Action label="Cancel" onPress={() => setVisible(false)} /><Action label="Set date" primary onPress={() => { onChange(dateString(draft)); setVisible(false); }} /></View></View></View></Modal>}
  </View>;
}

export function MaterialTimeField({ label, value, dateValue, onChange }: { label: string; value: string; dateValue?: string; onChange: (value: string) => void }) {
  const [visible, setVisible] = useState(false);
  const [draft, setDraft] = useState(() => timeFromValue(value, dateValue));
  const displayValue = value ? timeFromValue(value, dateValue).toLocaleTimeString('en-CA', { hour: 'numeric', minute: '2-digit' }) : 'Select time';
  function open() { setDraft(timeFromValue(value, dateValue)); setVisible(true); }
  function select(date: Date) {
    setDraft(date);
    const formatted = `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
    if (Platform.OS === 'android') { onChange(formatted); setVisible(false); }
  }
  const picker = <DateTimePicker value={draft} mode="time" display="default" presentation="dialog" is24Hour={false} accentColor={colors.accent} themeVariant="dark" onValueChange={(_, date) => select(date)} onDismiss={() => setVisible(false)} />;
  return <View style={styles.field}>
    <Text style={styles.label}>{label}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${displayValue}`} onPress={open} style={styles.trigger}><Text style={styles.value}>{displayValue}</Text><Text style={styles.hint}>Choose time</Text></Pressable>
    {Platform.OS === 'android' ? visible ? picker : null : <Modal visible={visible} transparent animationType="fade" onRequestClose={() => setVisible(false)}><View style={styles.backdrop}><View style={styles.dialog}><Text style={styles.dialogTitle}>{label}</Text><DateTimePicker value={draft} mode="time" display="default" is24Hour={false} accentColor={colors.accent} themeVariant="dark" onValueChange={(_, date) => setDraft(date)} /><View style={styles.actions}><Action label="Cancel" onPress={() => setVisible(false)} /><Action label="Set time" primary onPress={() => { onChange(`${String(draft.getHours()).padStart(2, '0')}:${String(draft.getMinutes()).padStart(2, '0')}`); setVisible(false); }} /></View></View></View></Modal>}
  </View>;
}

function Action({ label, onPress, primary = false }: { label: string; onPress: () => void; primary?: boolean }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={[styles.action, primary && styles.actionPrimary]}><Text style={[styles.actionText, primary && styles.actionPrimaryText]}>{label}</Text></Pressable>;
}

const styles = StyleSheet.create({ field: { marginBottom: 10, flex: 1 }, label: { color: colors.muted, fontSize: 12, marginBottom: 5 }, trigger: { minHeight: 46, borderWidth: 1, borderColor: colors.line, borderRadius: 5, backgroundColor: colors.panel, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }, value: { color: colors.text, fontSize: 14, fontWeight: '600', flexShrink: 1 }, hint: { color: colors.accent, fontSize: 11 }, backdrop: { flex: 1, backgroundColor: '#0009', justifyContent: 'center', alignItems: 'center', padding: 18 }, dialog: { width: '100%', maxWidth: 420, backgroundColor: colors.panel, borderRadius: 24, padding: 20, borderWidth: 1, borderColor: colors.line }, dialogTitle: { color: colors.text, fontSize: 18, fontWeight: '600', marginBottom: 10 }, actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 12 }, action: { minWidth: 80, height: 42, paddingHorizontal: 12, borderRadius: 21, alignItems: 'center', justifyContent: 'center' }, actionPrimary: { backgroundColor: colors.accent }, actionText: { color: colors.accent, fontSize: 13, fontWeight: '600' }, actionPrimaryText: { color: colors.accentInk } });
