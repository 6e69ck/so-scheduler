import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors } from './theme';
import { VectorIcon } from './vector-icon';

const minYear = 1900;
const maxYear = 9999;
const monthNames = Array.from({ length: 12 }, (_, month) => new Date(2020, month, 1).toLocaleDateString('en-CA', { month: 'short' }));

export function PeriodNavigator({ value, mode = 'month', onChange }: { value: Date; mode?: 'month' | 'year'; onChange: (value: Date) => void }) {
  const [open, setOpen] = useState(false);
  const [yearText, setYearText] = useState(String(value.getFullYear()));
  const [month, setMonth] = useState(value.getMonth());
  const [error, setError] = useState('');
  const year = Number(yearText);
  const validYear = /^\d{4}$/.test(yearText) && year >= minYear && year <= maxYear;
  const title = mode === 'year' ? String(value.getFullYear()) : value.toLocaleDateString('en-CA', { month: 'long', year: 'numeric' });
  const previous = new Date(value.getFullYear() - (mode === 'year' ? 1 : 0), value.getMonth() - (mode === 'month' ? 1 : 0), 1, 12);
  const next = new Date(value.getFullYear() + (mode === 'year' ? 1 : 0), value.getMonth() + (mode === 'month' ? 1 : 0), 1, 12);
  function choose() {
    if (!validYear) { setError('Enter a four-digit year from 1900 to 9999.'); return; }
    onChange(new Date(year, month, 1, 12)); setOpen(false);
  }
  function shiftDraftYear(delta: number) {
    const current = validYear ? year : value.getFullYear();
    setYearText(String(Math.max(minYear, Math.min(maxYear, current + delta)))); setError('');
  }
  return <View>
    <View style={styles.navigator}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Previous ${mode}`} disabled={previous.getFullYear() < minYear} onPress={() => onChange(previous)} style={styles.arrow}><VectorIcon name="previous" color={colors.accent} /></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={`Choose ${mode === 'year' ? 'year' : 'month and year'}: ${title}`} onPress={() => { setYearText(String(value.getFullYear())); setMonth(value.getMonth()); setError(''); setOpen(true); }} style={styles.period}><Text numberOfLines={1} style={styles.periodText}>{title}</Text><VectorIcon name="down" color={colors.accent} size={16} /></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={`Next ${mode}`} disabled={next.getFullYear() > maxYear} onPress={() => onChange(next)} style={styles.arrow}><VectorIcon name="next" color={colors.accent} /></Pressable>
    </View>
    <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
      <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <Pressable accessibilityRole="button" accessibilityLabel="Dismiss period picker" onPress={() => setOpen(false)} style={StyleSheet.absoluteFill} />
        <View accessibilityViewIsModal style={styles.dialog}>
          <Text accessibilityRole="header" style={styles.title}>{mode === 'year' ? 'Choose year' : 'Choose month and year'}</Text>
          <Text style={styles.label}>Year</Text>
          <View style={styles.yearRow}>
            <Pressable accessibilityRole="button" accessibilityLabel="Previous year" disabled={validYear && year === minYear} onPress={() => shiftDraftYear(-1)} style={styles.arrow}><VectorIcon name="previous" color={colors.accent} /></Pressable>
            <TextInput accessibilityLabel="Year" value={yearText} onChangeText={(text) => { setYearText(text.replace(/\D/g, '').slice(0, 4)); setError(''); }} keyboardType="number-pad" maxLength={4} selectTextOnFocus style={styles.yearInput} returnKeyType="done" onSubmitEditing={choose} />
            <Pressable accessibilityRole="button" accessibilityLabel="Next year" disabled={validYear && year === maxYear} onPress={() => shiftDraftYear(1)} style={styles.arrow}><VectorIcon name="next" color={colors.accent} /></Pressable>
          </View>
          {mode === 'month' ? <View style={styles.monthGrid}>{monthNames.map((name, index) => <View key={name} style={styles.monthCell}><Pressable accessibilityRole="button" accessibilityLabel={new Date(2020, index, 1).toLocaleDateString('en-CA', { month: 'long' })} accessibilityState={{ selected: month === index }} onPress={() => setMonth(index)} style={[styles.month, month === index && styles.selectedMonth]}><Text style={[styles.monthText, month === index && styles.selectedMonthText]}>{name}</Text></Pressable></View>)}</View> : null}
          {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
          <View style={styles.actions}><Pressable accessibilityRole="button" onPress={() => setOpen(false)} style={styles.action}><Text style={styles.actionText}>Cancel</Text></Pressable><Pressable accessibilityRole="button" onPress={choose} style={[styles.action, styles.primary]}><Text style={styles.primaryText}>Set {mode}</Text></Pressable></View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  </View>;
}

const styles = StyleSheet.create({
  navigator: { minHeight: 52, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 6 },
  arrow: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  period: { flex: 1, minHeight: 42, borderWidth: 1, borderColor: colors.line, borderRadius: 5, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: colors.panel },
  periodText: { color: colors.text, fontSize: 15, fontWeight: '600', flexShrink: 1 },
  backdrop: { flex: 1, backgroundColor: '#0009', justifyContent: 'center', alignItems: 'center', padding: 18 },
  dialog: { width: '100%', maxWidth: 420, borderRadius: 24, padding: 20, backgroundColor: colors.panel, borderWidth: 1, borderColor: colors.line },
  title: { color: colors.text, fontSize: 18, fontWeight: '600', marginBottom: 16 },
  label: { color: colors.muted, fontSize: 12, marginBottom: 5 },
  yearRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
  yearInput: { flex: 1, minHeight: 48, borderWidth: 1, borderColor: colors.accent, borderRadius: 5, color: colors.text, backgroundColor: colors.panelAlt, textAlign: 'center', fontSize: 20, fontWeight: '600', paddingHorizontal: 12 },
  monthGrid: { flexDirection: 'row', flexWrap: 'wrap' }, monthCell: { width: '33.3333%', padding: 3 },
  month: { minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22 }, selectedMonth: { backgroundColor: colors.accent },
  monthText: { color: colors.text, fontSize: 14 }, selectedMonthText: { color: colors.accentInk, fontWeight: '600' },
  error: { color: colors.danger, fontSize: 12, marginTop: 8 }, actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 12 },
  action: { minHeight: 44, minWidth: 80, paddingHorizontal: 14, borderRadius: 22, alignItems: 'center', justifyContent: 'center' }, actionText: { color: colors.accent, fontSize: 13, fontWeight: '600' },
  primary: { backgroundColor: colors.accent }, primaryText: { color: colors.accentInk, fontSize: 13, fontWeight: '600' },
});
