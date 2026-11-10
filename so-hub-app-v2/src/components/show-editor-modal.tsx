import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { CreateEventInput, EventDetails, RosterMember, Show } from '../lib/data';
import { useHub } from '../lib/hub-context';
import { colors } from './theme';
import { parseTorontoDateTime, torontoInput } from '../lib/date-time';
import { MaterialDateField, MaterialTimeField } from './material-date-time-picker';
import { VectorIcon } from './vector-icon';

type TextFieldProps = { label: string; value: string; onChangeText: (value: string) => void; multiline?: boolean; keyboardType?: 'numeric' | 'numbers-and-punctuation' | 'decimal-pad' | 'phone-pad' | 'email-address'; placeholder?: string; editable?: boolean };
function TextField({ label, ...props }: TextFieldProps) {
  return <View style={styles.field}><Text style={styles.label}>{label}</Text><TextInput {...props} editable={props.editable !== false} placeholderTextColor={colors.muted} style={[styles.input, props.multiline && styles.multiline, props.editable === false && styles.readonly]} textAlignVertical={props.multiline ? 'top' : 'center'} /></View>;
}
function Selector({ label, value, values, onChange, disabled = false }: { label: string; value: string; values: string[]; onChange: (value: string) => void; disabled?: boolean }) {
  return <View style={styles.field}><Text style={styles.label}>{label}</Text><View style={styles.selector}>{values.map((option) => <Pressable key={option} accessibilityRole="button" disabled={disabled} onPress={() => onChange(option)} style={[styles.option, value === option && styles.optionSelected, disabled && styles.disabled]}><Text style={[styles.optionText, value === option && styles.optionTextSelected]}>{option}</Text></Pressable>)}</View></View>;
}
function DisclosureSection({ title, children }: { title: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return <View style={styles.disclosure}><Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen((value) => !value)} style={styles.disclosureHeader}><Text style={styles.disclosureTitle}>{title}</Text><Text style={styles.disclosureAction}>{open ? 'Collapse' : 'Expand'}</Text></Pressable>{open ? <View style={styles.disclosureBody}>{children}</View> : null}</View>;
}
function TokenEditor({ label, values, onChange, placeholder }: { label: string; values: string[]; onChange: (values: string[]) => void; placeholder: string }) {
  const [entry, setEntry] = useState('');
  function add() { const value = entry.trim(); if (value && !values.some((item) => item.toLowerCase() === value.toLowerCase())) onChange([...values, value]); setEntry(''); }
  return <View style={styles.field}><Text style={styles.label}>{label}</Text><View style={styles.row}><View style={styles.half}><TextInput value={entry} onChangeText={setEntry} placeholder={placeholder} placeholderTextColor={colors.muted} style={styles.input} returnKeyType="done" onSubmitEditing={add} /></View><Pressable accessibilityRole="button" onPress={add} style={styles.addToken}><Text style={styles.actionText}>Add</Text></Pressable></View><View style={styles.tokens}>{values.map((value, index) => <Pressable key={`${value}-${index}`} accessibilityRole="button" accessibilityLabel={`Remove ${value}`} onPress={() => onChange(values.filter((_, i) => i !== index))} style={styles.token}><Text style={styles.tokenText}>{value}</Text><Text style={styles.removeTokenText}>Remove</Text></Pressable>)}</View></View>;
}
function ParentShowPicker({ value, shows, onChange }: { value: string; shows: Show[]; onChange: (id: string) => void }) {
  const [visible, setVisible] = useState(false);
  const selected = shows.find((item) => String(item._id) === value);
  return <View style={styles.field}><Text style={styles.label}>Parent show</Text><Pressable accessibilityRole="button" onPress={() => setVisible(true)} style={styles.timeButton}><Text style={styles.timeValue}>{selected ? `#${String(selected.eventNumber || 0).padStart(4, '0')} · ${selected.show}` : value ? 'Linked parent show' : 'Not linked'}</Text><Text style={styles.timeHint}>Choose parent</Text></Pressable>
    <Modal visible={visible} transparent animationType="fade" onRequestClose={() => setVisible(false)}><View style={styles.modalBackdrop}><View style={styles.parentModal}><Text style={styles.timeModalTitle}>Link to an existing show</Text><ScrollView style={styles.parentList}>
      <Pressable accessibilityRole="button" onPress={() => { setVisible(false); onChange(''); }} style={styles.parentOption}><Text style={styles.parentTitle}>Not linked</Text><Text style={styles.parentMeta}>Keep this as a separate show</Text></Pressable>
      {shows.filter((item) => !item.linkedId).map((item) => <Pressable key={item._id} accessibilityRole="button" onPress={() => { setVisible(false); onChange(String(item._id)); }} style={styles.parentOption}><Text style={styles.parentTitle}>#{String(item.eventNumber || 0).padStart(4, '0')} · {item.show}</Text><Text style={styles.parentMeta}>{new Date(item.date).toLocaleDateString('en-CA', { dateStyle: 'medium' })} · {item.location || 'No location'}</Text></Pressable>)}
    </ScrollView><Button label="Close" onPress={() => setVisible(false)} /></View></View></Modal>
  </View>;
}
function Button({ label, onPress, danger = false, disabled = false }: { label: string; onPress: () => void; danger?: boolean; disabled?: boolean }) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[styles.button, danger ? styles.dangerButton : styles.primaryButton, disabled && styles.disabled]}><Text style={[styles.buttonText, danger && styles.dangerText]}>{label}</Text></Pressable>;
}

function initialShow(detail?: EventDetails, directory: RosterMember[] = []): Partial<Show> {
  if (detail?.admin?.show) {
    const show = detail.admin.show;
    const eventEnd = torontoInput(detail.event.endsAt).slice(0, 10);
    return { ...show, endDate: show.endDate ?? (eventEnd !== show.date.slice(0, 10) ? eventEnd : null) };
  }
  const start = detail ? torontoInput(detail.event.startsAt) : `${torontoInput(new Date().toISOString()).slice(0, 10)} 14:00`;
  const end = detail ? torontoInput(detail.event.endsAt) : `${start.slice(0, 10)} 17:00`;
  return { show: detail?.event.title || '', location: detail?.event.location || '', date: start.slice(0, 10), endDate: end.slice(0, 10) === start.slice(0, 10) ? null : end.slice(0, 10), startTime: start.slice(11, 16), endTime: end.slice(11, 16), arrivalLeadMinutes: detail?.event.arrivalLeadMinutes ?? null,
    clientName: '', companyName: '', clientPhone: '', clientEmail: '', billingAddress: '', billingName: '', billingPhone: '', salesAssoc: '', totalPrice: 0, gear: [], staff: detail?.roster.going.filter((member) => member.isRegistered !== false).map((member) => directory.find((user) => user.id === member.id)?.username || member.username || member.displayName) || [], neededPeople: detail?.event.capacity || 0, linkedId: '', surcharges: [], notes: '', status: 'Planning', isPublished: false };
}

export function ShowEditorModal({ visible, detail, onClose, onCreated, onSaved, allowPublishToFeed = true }: {
  visible: boolean; detail?: EventDetails; onClose: () => void; allowPublishToFeed?: boolean;
  onCreated?: (input: CreateEventInput, publishToFeed: boolean) => Promise<void>;
  onSaved?: () => void;
}) {
  const { createShow, updateShow, updateEvent, createPost, listShows, users } = useHub();
  const show = detail?.admin?.show;
  const [form, setForm] = useState<Partial<Show>>(() => initialShow(detail, users));
  const [gear, setGear] = useState<string[]>([]);
  const [staff, setStaff] = useState<string[]>([]);
  const [surcharges, setSurcharges] = useState<{ name: string; value: string }[]>([]);
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState('published');
  const [publishToFeed, setPublishToFeed] = useState(false);
  const [availableShows, setAvailableShows] = useState<Show[]>([]);
  const [showListError, setShowListError] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const createdShowId = useRef<string | null>(null);
  const saving = useRef(false);
  const initialSnapshot = useRef('');
  const hasTransactionsOnThisShow = !!show && !show.linkedId && (detail?.admin?.transactions || []).some((item) => String(item.eventId || '') === String(show._id));
  useEffect(() => {
    if (!visible) return;
    const initial = initialShow(detail, users);
    setForm(initial); setGear(initial.gear || []); setStaff(initial.staff || []); setSurcharges(initial.surcharges || []);
    setDescription(detail?.event.description || ''); setVisibility(detail?.event.status || 'published'); setPublishToFeed(false); setError(''); createdShowId.current = null;
    initialSnapshot.current = JSON.stringify({ form: initial, gear: initial.gear || [], staff: initial.staff || [], surcharges: initial.surcharges || [], description: detail?.event.description || '', visibility: detail?.event.status || 'published', publishToFeed: false });
    // Reset only when the editor opens or changes to another event; a refresh must not replace draft edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, detail?.event.id]);
  useEffect(() => {
    if (!visible) return;
    let active = true;
    setShowListError('');
    void listShows().then((shows) => { if (active) setAvailableShows(shows); }).catch((caught) => { if (active) setShowListError(caught instanceof Error ? caught.message : 'Could not load shows.'); });
    return () => { active = false; };
  }, [visible, listShows]);
  const raw = (name: keyof Show) => String(form[name] ?? '');
  const change = (name: keyof Show, value: any) => setForm((previous) => ({ ...previous, [name]: value }));
  function updateSurcharge(index: number, key: 'name' | 'value', value: string) { setSurcharges((items) => items.map((item, position) => position === index ? { ...item, [key]: value } : item)); }
  function selectParent(parentId: string) {
    if (parentId === String(form.linkedId || '')) return;
    if (!parentId) { Alert.alert('Unlink this show?', 'It will have independent client, billing, and price details.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Unlink', onPress: () => setForm((previous) => ({ ...previous, linkedId: '', eventNumber: undefined })) }]); return; }
    if (hasTransactionsOnThisShow) { setError('This show has ledger entries and cannot be linked.'); return; }
    const parent = availableShows.find((item) => item._id === parentId);
    if (!parent) { setError('The parent show is unavailable.'); return; }
    Alert.alert('Link to this show?', `Client, billing, and price details will be inherited from “${parent.show}”.`, [{ text: 'Cancel', style: 'cancel' }, { text: 'Link show', onPress: () => {
      setForm((previous) => ({ ...previous, linkedId: parentId, clientName: parent.clientName, companyName: parent.companyName, clientPhone: parent.clientPhone, clientEmail: parent.clientEmail, totalPrice: parent.totalPrice, salesAssoc: parent.salesAssoc, eventNumber: parent.eventNumber, billingAddress: parent.billingAddress, billingName: parent.billingName, billingPhone: parent.billingPhone })); setSurcharges(parent.surcharges || []);
    } }]);
  }
  function close() {
    if (busy) return;
    if (JSON.stringify({ form, gear, staff, surcharges, description, visibility, publishToFeed }) === initialSnapshot.current) { onClose(); return; }
    Alert.alert('Discard show changes?', 'Your unsaved edits will be lost.', [{ text: 'Keep editing', style: 'cancel' }, { text: 'Discard', style: 'destructive', onPress: onClose }]);
  }
  async function save() {
    if (saving.current) return;
    const date = raw('date').slice(0, 10), endDate = raw('endDate').slice(0, 10), startTime = raw('startTime'), endTime = raw('endTime');
    const arrivalLeadMinutes = raw('arrivalLeadMinutes').trim() ? Number(form.arrivalLeadMinutes) : null;
    const totalPrice = Number(form.totalPrice || 0), neededPeople = Number(form.neededPeople || 0);
    if (!raw('show').trim() || !parseTorontoDateTime(date, startTime) || !parseTorontoDateTime(endDate || date, endTime) || (endDate && parseTorontoDateTime(endDate, endTime)! <= parseTorontoDateTime(date, startTime)!)) { setError('Choose a show name and valid date and start/end times. End times before the start continue into the next day.'); return; }
    if (arrivalLeadMinutes !== null && (!Number.isInteger(arrivalLeadMinutes) || arrivalLeadMinutes < 0 || arrivalLeadMinutes > 1440)) { setError('Arrival lead time must be 0–1440 minutes.'); return; }
    if (!Number.isFinite(totalPrice) || totalPrice < 0 || !Number.isInteger(neededPeople) || neededPeople < 0) { setError('Enter a valid contract amount and whole staffing target.'); return; }
    if (surcharges.some((item) => !item.name.trim() || !/^-?(?:\d+(?:\.\d*)?|\.\d+)%?$/.test(item.value.trim()) || !Number.isFinite(Number.parseFloat(item.value)))) { setError('Each surcharge needs a name and numeric amount or percentage.'); return; }
    saving.current = true; setBusy(true); setError('');
    try {
      const payload = { ...form, date: `${date}T00:00:00.000Z`, endDate: endDate ? `${endDate}T00:00:00.000Z` : null, startTime, endTime, arrivalLeadMinutes, totalPrice, neededPeople, gear, staff, surcharges };
      const existingId = show?._id || createdShowId.current;
      const saved = existingId ? await updateShow(existingId, payload) : await createShow(payload);
      createdShowId.current = saved._id;
      const status = publishToFeed ? 'published' : visibility;
      if (detail) {
        await updateEvent(detail.event.id, { ...(show ? {} : { sourceShowId: saved._id, preserveResponses: true }), description: description.trim(), status });
        if (publishToFeed) {
          await createPost({ type: 'event', title: raw('show').trim(), description: description.trim(), body: description.trim() || 'New show', eventId: detail.event.id });
          try { await updateShow(saved._id, { isPublished: true, publishedAt: new Date().toISOString() }); }
          catch { Alert.alert('Show saved', 'The Home post was published, but the announcement status could not be refreshed.'); }
        }
        onSaved?.();
      } else {
        if (!onCreated) throw new Error('The creation action is unavailable.');
        await onCreated({ sourceShowId: saved._id, description: description.trim(), status }, publishToFeed);
        if (publishToFeed) {
          try { await updateShow(saved._id, { isPublished: true, publishedAt: new Date().toISOString() }); }
          catch { Alert.alert('Show created', 'The show and Home post were created, but the announcement status could not be refreshed.'); }
        }
      }
      onClose();
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Could not save show.'); }
    finally { saving.current = false; setBusy(false); }
  }
  return <Modal visible={visible} animationType="slide" onRequestClose={close}><SafeAreaView style={styles.safe} edges={['top', 'bottom']}><KeyboardAvoidingView style={styles.safe} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <View style={styles.header}><Text style={styles.headerTitle}>{detail ? 'Edit show' : 'New show'}</Text><Pressable accessibilityRole="button" accessibilityLabel="Close show editor" disabled={busy} onPress={close} style={styles.close}><VectorIcon name="close" color={colors.text} /></Pressable></View>
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled"><Text style={styles.helper}>Times use Toronto local time. Arrival defaults to 30 minutes before show time.</Text>
        <View style={styles.linkSection}>
          <Text style={styles.sectionTitle}>Linked show</Text>
          <Text style={styles.helper}>Choose a parent show to share client, billing, and price details. Those fields will be inherited and locked here.</Text>
          <ParentShowPicker value={raw('linkedId')} shows={availableShows.filter((item) => String(item._id) !== String(show?._id || ''))} onChange={selectParent} />
          {form.linkedId ? <Text style={styles.linkedSummary}>Linked to {availableShows.find((item) => String(item._id) === String(form.linkedId))?.show || `show #${String(form.eventNumber || 0).padStart(4, '0')}`}. Schedule and staffing stay independent.</Text> : null}
          {hasTransactionsOnThisShow && !show?.linkedId ? <Text style={styles.warning}>This show has ledger entries, so it cannot be linked to a parent.</Text> : null}
          {showListError ? <Text style={styles.error}>Could not load parent shows: {showListError}</Text> : null}
        </View>
        <TextField label="Show name" value={raw('show')} onChangeText={(value) => change('show', value)} placeholder="Name members will recognize" />
        <TextField label="Public Hub description" value={description} onChangeText={setDescription} multiline placeholder="What should members know?" />
        <TextField label="Performance location" value={raw('location')} onChangeText={(value) => change('location', value)} placeholder="Venue or address" />
        <Selector label="Scheduling status" value={raw('status') || 'None'} values={['None', 'Planning', 'Confirmed', 'Completed']} onChange={(value) => change('status', value)} />
        <TextField label="People needed (optional target; 0 = unset)" value={raw('neededPeople')} onChangeText={(value) => change('neededPeople', value.replace(/[^0-9]/g, ''))} keyboardType="numeric" />
        <TokenEditor label="Assigned performers" values={staff} onChange={setStaff} placeholder="Add a member name" />
        <TokenEditor label="Required gear" values={gear} onChange={setGear} placeholder="Add a gear item" />
        <TextField label="Private show notes" value={raw('notes')} onChangeText={(value) => change('notes', value)} multiline placeholder="Visible to administrators only" />

        <DisclosureSection title="Date / Time">
          <TextField label="Arrival minutes before show (optional)" value={raw('arrivalLeadMinutes')} onChangeText={(value) => change('arrivalLeadMinutes', value)} placeholder="30" keyboardType="numeric" />
          <MaterialDateField label="Show date" value={raw('date').slice(0, 10)} onChange={(value) => change('date', value)} />
          <MaterialDateField label="End date (optional for same-day or overnight)" value={raw('endDate').slice(0, 10)} onChange={(value) => change('endDate', value)} />
          {form.endDate ? <Pressable accessibilityRole="button" onPress={() => change('endDate', null)}><Text style={styles.helper}>Use same-day / overnight default</Text></Pressable> : null}
          <View style={styles.row}><MaterialTimeField label="Start time" value={raw('startTime')} dateValue={raw('date').slice(0, 10)} onChange={(value) => change('startTime', value)} /><MaterialTimeField label="End time" value={raw('endTime')} dateValue={raw('endDate').slice(0, 10) || raw('date').slice(0, 10)} onChange={(value) => change('endTime', value)} /></View>
        </DisclosureSection>

        <DisclosureSection title="Billing & Billing Contact">
          <TextField label="Sales associate" value={raw('salesAssoc')} onChangeText={(value) => change('salesAssoc', value)} editable={!form.linkedId} placeholder="Account representative" />
          <TextField label="Billing address" value={raw('billingAddress')} onChangeText={(value) => change('billingAddress', value)} editable={!form.linkedId} multiline placeholder="Address for invoices" />
          <TextField label="Billing contact name" value={raw('billingName')} onChangeText={(value) => change('billingName', value)} editable={!form.linkedId} placeholder="Name on invoice" />
          <TextField label="Billing contact phone" value={raw('billingPhone')} onChangeText={(value) => change('billingPhone', value)} editable={!form.linkedId} keyboardType="phone-pad" placeholder="Phone number" />
        </DisclosureSection>
        <DisclosureSection title="Client Contact">
          <TextField label="Client name" value={raw('clientName')} onChangeText={(value) => change('clientName', value)} editable={!form.linkedId} placeholder="Contact person" />
          <TextField label="Company or organization" value={raw('companyName')} onChangeText={(value) => change('companyName', value)} editable={!form.linkedId} placeholder="Optional" />
          <TextField label="Client phone" value={raw('clientPhone')} onChangeText={(value) => change('clientPhone', value)} editable={!form.linkedId} keyboardType="phone-pad" placeholder="Phone number" />
          <TextField label="Client email" value={raw('clientEmail')} onChangeText={(value) => change('clientEmail', value)} editable={!form.linkedId} keyboardType="email-address" placeholder="name@example.com" />
        </DisclosureSection>
        <DisclosureSection title="Price">
          <TextField label="Contract amount (CAD)" value={raw('totalPrice')} onChangeText={(value) => change('totalPrice', value.replace(/[^0-9.]/g, ''))} editable={!form.linkedId} keyboardType="decimal-pad" placeholder="0.00" />
          {surcharges.map((item, index) => <View key={`surcharge-${index}`} style={styles.surchargeRow}>
            <View style={styles.surchargeName}><TextField label={`Surcharge ${index + 1}`} value={item.name} onChangeText={(value) => updateSurcharge(index, 'name', value)} editable={!form.linkedId} placeholder="Name" /></View>
            <View style={styles.surchargeAmount}><TextField label="Amount or %" value={item.value} onChangeText={(value) => updateSurcharge(index, 'value', value)} editable={!form.linkedId} keyboardType="numbers-and-punctuation" placeholder="25 or 10%" /></View>
            {!form.linkedId ? <Pressable accessibilityRole="button" accessibilityLabel={`Remove surcharge ${index + 1}`} onPress={() => setSurcharges((items) => items.filter((_, position) => position !== index))} style={styles.removeToken}><Text style={styles.removeTokenText}>Remove</Text></Pressable> : null}
          </View>)}
          {!form.linkedId ? <Button label="Add surcharge" onPress={() => setSurcharges((items) => [...items, { name: '', value: '' }])} /> : <Text style={styles.helper}>Price and surcharge details come from the parent show.</Text>}
        </DisclosureSection>
        <Text style={styles.sectionTitle}>Hub visibility</Text>
        <Selector label="Show announcement on the Hub" value={form.isPublished ? 'Published' : 'Not published'} values={['Not published', 'Published']} onChange={(value) => setForm((prev) => ({ ...prev, isPublished: value === 'Published', publishedAt: value === 'Published' ? new Date().toISOString() : null }))} />
        <Selector label="Show visibility" value={visibility} values={['draft', 'published']} onChange={setVisibility} />

      {allowPublishToFeed ? <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: publishToFeed }} disabled={busy} onPress={() => setPublishToFeed((value) => !value)} style={styles.disclosureHeader}><Text style={styles.disclosureTitle}>Also publish a new post on Home</Text><VectorIcon name={publishToFeed ? 'check' : 'plus'} color={colors.accent} size={18} /></Pressable> : null}
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    </ScrollView>
    <Pressable accessibilityRole="button" accessibilityLabel={detail ? 'Save show' : 'Create show'} disabled={busy} onPress={() => { void save(); }} style={[styles.saveFab, busy && styles.disabled]}>{busy ? <ActivityIndicator color={colors.accentInk} /> : <VectorIcon name="save" color={colors.accentInk} size={23} />}</Pressable>
  </KeyboardAvoidingView></SafeAreaView></Modal>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background }, header: { height: 52, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.panel, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line }, headerTitle: { color: colors.text, fontSize: 18, fontWeight: '600', flex: 1 }, close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }, content: { padding: 12, paddingBottom: 96 }, saveFab: { position: 'absolute', right: 20, bottom: 16, width: 56, height: 56, borderRadius: 28, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', elevation: 7 },
  panel: { borderTopWidth: 1, borderTopColor: colors.line, marginTop: 28, paddingTop: 18 }, heading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }, headingText: { color: colors.accent, fontSize: 18, fontWeight: '700' }, link: { color: colors.accent, fontSize: 14 },
  subheading: { color: colors.text, fontSize: 15, fontWeight: '700', marginTop: 20, marginBottom: 10 }, summary: { color: colors.muted, fontSize: 13, lineHeight: 20, marginBottom: 3 }, record: { color: colors.text, fontSize: 13, paddingVertical: 6, borderBottomWidth: 1, borderColor: colors.line },
  field: { marginBottom: 10 }, label: { color: colors.muted, fontSize: 12, marginBottom: 5 }, input: { minHeight: 44, backgroundColor: colors.panel, borderWidth: 1, borderColor: colors.line, borderRadius: 4, paddingHorizontal: 10, color: colors.text, fontSize: 14 }, multiline: { minHeight: 70, paddingTop: 10 }, readonly: { opacity: 0.55 },
  selector: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 }, option: { paddingHorizontal: 10, minHeight: 36, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.line, borderRadius: 4 }, optionSelected: { backgroundColor: colors.accent, borderColor: colors.accent }, optionText: { color: colors.muted, fontSize: 12 }, optionTextSelected: { color: colors.accentInk, fontWeight: '700' },
  button: { minHeight: 44, borderRadius: 4, alignItems: 'center', justifyContent: 'center', marginTop: 11, paddingHorizontal: 8 }, primaryButton: { backgroundColor: colors.accent }, dangerButton: { borderWidth: 1, borderColor: colors.danger }, buttonText: { color: colors.accentInk, fontWeight: '700', fontSize: 13 }, dangerText: { color: colors.danger }, disabled: { opacity: 0.5 },
  error: { color: colors.danger, fontSize: 13, marginVertical: 8 }, notice: { color: colors.accent, fontSize: 13, marginVertical: 8 }, finance: { marginTop: 9 }, row: { flexDirection: 'row', gap: 7 }, half: { flex: 1 }, recordBox: { paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.line }, recordHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  linkSection: { backgroundColor: colors.panel, borderWidth: 1, borderColor: colors.line, borderRadius: 5, padding: 11, marginBottom: 12 }, sectionTitle: { color: colors.text, fontSize: 14, fontWeight: '700', marginBottom: 6 }, helper: { color: colors.muted, fontSize: 12, lineHeight: 18, marginBottom: 8 }, linkedSummary: { color: colors.accent, fontSize: 12, lineHeight: 18, marginTop: 5 }, warning: { color: '#f9e2af', fontSize: 12, marginTop: 7 },
  disclosure: { borderWidth: 1, borderColor: colors.line, borderRadius: 5, marginBottom: 8, overflow: 'hidden' }, disclosureHeader: { minHeight: 48, paddingHorizontal: 11, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.panel }, disclosureTitle: { color: colors.text, fontSize: 14, fontWeight: '600' }, disclosureAction: { color: colors.accent, fontSize: 12, fontWeight: '600' }, disclosureBody: { padding: 10, backgroundColor: colors.background },
  timeButton: { minHeight: 46, borderWidth: 1, borderColor: colors.line, borderRadius: 4, backgroundColor: colors.panel, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, timeValue: { color: colors.text, fontSize: 15, fontWeight: '600' }, timeHint: { color: colors.accent, fontSize: 12 },
  modalBackdrop: { flex: 1, backgroundColor: '#0009', alignItems: 'center', justifyContent: 'center', padding: 16 }, timeModal: { width: '100%', maxWidth: 440, backgroundColor: colors.background, borderWidth: 1, borderColor: colors.line, borderRadius: 8, padding: 14 }, timeModalTitle: { color: colors.text, fontSize: 17, fontWeight: '700' }, timePreview: { color: colors.accent, fontSize: 20, fontWeight: '700', marginVertical: 12 }, timeOptions: { gap: 6, paddingVertical: 8 }, timeOption: { width: 42, height: 42, borderWidth: 1, borderColor: colors.line, borderRadius: 4, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.panel }, timeOptionSelected: { borderColor: colors.accent, backgroundColor: colors.accent }, timeOptionText: { color: colors.text, fontSize: 13 }, parentModal: { width: '100%', maxWidth: 480, maxHeight: '82%', backgroundColor: colors.background, borderWidth: 1, borderColor: colors.line, borderRadius: 8, padding: 14 }, parentList: { marginTop: 8 }, parentOption: { paddingVertical: 11, paddingHorizontal: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line }, parentTitle: { color: colors.text, fontSize: 14, fontWeight: '600' }, parentMeta: { color: colors.muted, fontSize: 12, marginTop: 3 },
  addToken: { minHeight: 44, paddingHorizontal: 13, justifyContent: 'center', backgroundColor: colors.panelAlt, borderRadius: 4 }, actionText: { color: colors.accent, fontSize: 12, fontWeight: '600' }, tokens: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 }, token: { backgroundColor: colors.panelAlt, paddingVertical: 7, paddingHorizontal: 9, borderRadius: 4, flexDirection: 'row', gap: 8, alignItems: 'center' }, tokenText: { color: colors.text, fontSize: 12 }, removeToken: { alignSelf: 'flex-end', backgroundColor: colors.panelAlt, borderRadius: 4, paddingHorizontal: 8, paddingVertical: 9, marginBottom: 10 }, removeTokenText: { color: colors.danger, fontSize: 11, fontWeight: '600' }, surchargeRow: { flexDirection: 'row', gap: 7, alignItems: 'flex-end' }, surchargeName: { flex: 1 }, surchargeAmount: { width: 112 },
});
