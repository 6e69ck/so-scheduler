import { useCallback, useEffect, useState } from 'react';
import { Alert, Linking, Modal, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import type { EventDetails, Show, Transaction } from '../lib/data';
import { API_URL } from '../lib/data';
import { useHub } from '../lib/hub-context';
import { colors } from './theme';
import { parseTorontoDateTime, parseTorontoInput, torontoInput } from '../lib/date-time';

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
function TimeField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const [visible, setVisible] = useState(false);
  const [hour, setHour] = useState(Number(value.split(':')[0]) || 0);
  const [minute, setMinute] = useState(Number(value.split(':')[1]) || 0);
  function open() { setHour(Number(value.split(':')[0]) || 0); setMinute(Number(value.split(':')[1]) || 0); setVisible(true); }
  function display() { const suffix = hour < 12 ? 'AM' : 'PM'; return `${hour % 12 || 12}:${String(minute).padStart(2, '0')} ${suffix}`; }
  return <View style={styles.field}>
    <Text style={styles.label}>{label}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel={`${label}, ${value || 'not set'}`} onPress={open} style={styles.timeButton}><Text style={styles.timeValue}>{/^\d{2}:\d{2}$/.test(value) ? display() : 'Select time'}</Text><Text style={styles.timeHint}>Choose time</Text></Pressable>
    <Modal visible={visible} transparent animationType="fade" onRequestClose={() => setVisible(false)}>
      <View style={styles.modalBackdrop}><View style={styles.timeModal}>
        <Text style={styles.timeModalTitle}>Select {label.toLowerCase()}</Text><Text style={styles.timePreview}>{String(hour).padStart(2, '0')}:{String(minute).padStart(2, '0')} · {display()}</Text>
        <Text style={styles.label}>Hour</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.timeOptions}>{Array.from({ length: 24 }, (_, n) => <Pressable key={n} accessibilityRole="button" accessibilityState={{ selected: hour === n }} onPress={() => setHour(n)} style={[styles.timeOption, hour === n && styles.timeOptionSelected]}><Text style={[styles.timeOptionText, hour === n && styles.optionTextSelected]}>{String(n).padStart(2, '0')}</Text></Pressable>)}</ScrollView>
        <Text style={styles.label}>Minute</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.timeOptions}>{Array.from({ length: 60 }, (_, n) => <Pressable key={n} accessibilityRole="button" accessibilityState={{ selected: minute === n }} onPress={() => setMinute(n)} style={[styles.timeOption, minute === n && styles.timeOptionSelected]}><Text style={[styles.timeOptionText, minute === n && styles.optionTextSelected]}>{String(n).padStart(2, '0')}</Text></Pressable>)}</ScrollView>
        <View style={styles.row}><View style={styles.half}><Button label="Cancel" onPress={() => setVisible(false)} /></View><View style={styles.half}><Button label="Set time" onPress={() => { onChange(`${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`); setVisible(false); }} /></View></View>
      </View></View>
    </Modal>
  </View>;
}
function TokenEditor({ label, values, onChange, placeholder }: { label: string; values: string[]; onChange: (values: string[]) => void; placeholder: string }) {
  const [entry, setEntry] = useState('');
  function add() { const value = entry.trim(); if (value && !values.some((item) => item.toLowerCase() === value.toLowerCase())) onChange([...values, value]); setEntry(''); }
  return <View style={styles.field}><Text style={styles.label}>{label}</Text><View style={styles.row}><View style={styles.half}><TextInput value={entry} onChangeText={setEntry} placeholder={placeholder} placeholderTextColor={colors.muted} style={styles.input} returnKeyType="done" onSubmitEditing={add} /></View><Pressable accessibilityRole="button" onPress={add} style={styles.addToken}><Text style={styles.actionText}>Add</Text></Pressable></View><View style={styles.tokens}>{values.map((value, index) => <Pressable key={`${value}-${index}`} accessibilityRole="button" accessibilityLabel={`Remove ${value}`} onPress={() => onChange(values.filter((_, i) => i !== index))} style={styles.token}><Text style={styles.tokenText}>{value}</Text><Text style={styles.removeTokenText}>Remove</Text></Pressable>)}</View></View>;
}
function ParentShowPicker({ value, shows, onChange }: { value: string; shows: Show[]; onChange: (id: string) => void }) {
  const [visible, setVisible] = useState(false);
  const selected = shows.find((item) => String(item._id) === value);
  return <View style={styles.field}><Text style={styles.label}>Parent show</Text><Pressable accessibilityRole="button" onPress={() => setVisible(true)} style={styles.timeButton}><Text style={styles.timeValue}>{selected ? `#${String(selected.eventNumber || 0).padStart(4, '0')} · ${selected.show}` : 'Not linked'}</Text><Text style={styles.timeHint}>Choose parent</Text></Pressable>
    <Modal visible={visible} transparent animationType="fade" onRequestClose={() => setVisible(false)}><View style={styles.modalBackdrop}><View style={styles.parentModal}><Text style={styles.timeModalTitle}>Link to an existing show</Text><ScrollView style={styles.parentList}>
      <Pressable accessibilityRole="button" onPress={() => { setVisible(false); onChange(''); }} style={styles.parentOption}><Text style={styles.parentTitle}>Not linked</Text><Text style={styles.parentMeta}>Keep this as a separate show</Text></Pressable>
      {shows.filter((item) => !item.linkedId).map((item) => <Pressable key={item._id} accessibilityRole="button" onPress={() => { setVisible(false); onChange(String(item._id)); }} style={styles.parentOption}><Text style={styles.parentTitle}>#{String(item.eventNumber || 0).padStart(4, '0')} · {item.show}</Text><Text style={styles.parentMeta}>{new Date(item.date).toLocaleDateString('en-CA', { dateStyle: 'medium' })} · {item.location || 'No location'}</Text></Pressable>)}
    </ScrollView><Button label="Close" onPress={() => setVisible(false)} /></View></View></Modal>
  </View>;
}
function Button({ label, onPress, danger = false, disabled = false }: { label: string; onPress: () => void; danger?: boolean; disabled?: boolean }) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[styles.button, danger ? styles.dangerButton : styles.primaryButton, disabled && styles.disabled]}><Text style={[styles.buttonText, danger && styles.dangerText]}>{label}</Text></Pressable>;
}
function TransactionEditor({ item, onSaved }: { item: Transaction; onSaved: () => void }) {
  const { updateTransaction, deleteTransaction } = useHub();
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(String(item.amount));
  const [type, setType] = useState(item.type);
  const [category, setCategory] = useState(item.category);
  const [account, setAccount] = useState(item.account);
  const [intent, setIntent] = useState(item.intent);
  const [date, setDate] = useState(torontoInput(item.date));
  const [notes, setNotes] = useState(item.notes || '');
  const [receiptUrl, setReceiptUrl] = useState(item.receiptUrl || '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function save() {
    const parsed = parseTorontoInput(date);
    if (!parsed || !amount.trim() || !Number.isFinite(Number(amount))) { setError('Use a valid signed amount and Toronto date/time.'); return; }
    setBusy(true); setError('');
    try { await updateTransaction(String(item._id), { amount: Number(amount), type, category, account, intent, date: parsed, notes, receiptUrl }); setOpen(false); onSaved(); }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'Could not update transaction.'); }
    finally { setBusy(false); }
  }
  function remove() { Alert.alert('Delete transaction?', 'This cannot be undone.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => { void deleteTransaction(String(item._id)).then(onSaved).catch((caught) => setError(caught instanceof Error ? caught.message : 'Could not delete transaction.')); } }]); }
  return <View style={styles.recordBox}>
    <Pressable accessibilityRole="button" onPress={() => setOpen(!open)} style={styles.recordHeader}><Text style={styles.record}>{item.category} · ${Number(item.amount).toFixed(2)} · {item.type}</Text><Text style={styles.link}>{open ? 'Close' : 'Edit'}</Text></Pressable>
    {open ? <View>
      <TextField label="Amount" value={amount} onChangeText={setAmount} />
      <Selector label="Type" value={type} values={['cash', 'cheque', 'e-transfer', 'credit']} onChange={setType} />
      <Selector label="Category" value={category} values={['revenue', 'reimbursement']} onChange={setCategory} />
      <Selector label="Account" value={account} values={['Bank', 'Member Reimbursements', 'Fees', 'Tips']} onChange={setAccount} />
      <Selector label="Intent" value={intent} values={['payment', 'tip', 'fee', 'reimbursement']} onChange={setIntent} />
      <TextField label="Date (Toronto YYYY-MM-DD HH:MM)" value={date} onChangeText={setDate} />
      <TextField label="Notes" value={notes} onChangeText={setNotes} multiline />
      <TextField label="Receipt URL" value={receiptUrl} onChangeText={setReceiptUrl} />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Button label={busy ? 'Saving…' : 'Save transaction'} disabled={busy} onPress={() => { void save(); }} />
      <Button label="Delete transaction" danger disabled={busy} onPress={remove} />
    </View> : null}
  </View>;
}
const field = (show: Show, name: keyof Show) => String(show[name] ?? '');
export function AdminEventPanel({ detail, onSaved, onDelete }: { detail: EventDetails; onSaved: () => void; onDelete: () => void }) {
  const { updateEvent, updateShow, createPost, createTransaction, createInvoice, listShows } = useHub();
  const { event } = detail;
  const show = detail.admin?.show;
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [form, setForm] = useState<Partial<Show>>({});
  const [availableShows, setAvailableShows] = useState<Show[]>([]);
  const [showListError, setShowListError] = useState('');
  const [gear, setGear] = useState<string[]>([]);
  const [staff, setStaff] = useState<string[]>([]);
  const [surcharges, setSurcharges] = useState<{ name: string; value: string }[]>([]);
  const [standalone, setStandalone] = useState({ title: event.title, description: event.description, startsAt: torontoInput(event.startsAt), endsAt: torontoInput(event.endsAt), location: event.location, capacity: event.capacity === null ? '' : String(event.capacity), status: event.status });
  const [linkedVisibility, setLinkedVisibility] = useState(event.status);
  const [amount, setAmount] = useState('');
  const [transactionType, setTransactionType] = useState('e-transfer');
  const [transactionCategory, setTransactionCategory] = useState('revenue');
  const [transactionAccount, setTransactionAccount] = useState('Bank');
  const [transactionIntent, setTransactionIntent] = useState('payment');
  const [transactionNotes, setTransactionNotes] = useState('');
  const [customItems, setCustomItems] = useState('');
  const basePrice = Number(show?.totalPrice || 0);
  const surchargeTotal = (show?.surcharges || []).reduce((sum, item) => {
    const raw = item.value?.trim() || '';
    const value = Number.parseFloat(raw);
    return sum + (Number.isFinite(value) ? raw.endsWith('%') ? basePrice * value / 100 : value : 0);
  }, 0);
  const paidBalance = (detail.admin?.transactions || []).filter((item) => item.category === 'revenue').reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const remaining = basePrice + surchargeTotal - paidBalance;
  const hasTransactionsOnThisShow = !!show && !show.linkedId && (detail.admin?.transactions || []).some((item) => String(item.eventId || '') === String(show._id));

  useEffect(() => {
    if (show) { setForm(show); setGear(show.gear || []); setStaff(show.staff || []); setSurcharges(show.surcharges || []); }
    setStandalone({ title: event.title, description: event.description, startsAt: torontoInput(event.startsAt), endsAt: torontoInput(event.endsAt), location: event.location, capacity: event.capacity === null ? '' : String(event.capacity), status: event.status });
    setLinkedVisibility(event.status);
  }, [show, event]);
  useEffect(() => {
    if (!editing || !show) return;
    let current = true;
    setShowListError('');
    void listShows().then((items) => { if (current) setAvailableShows(items); }).catch((caught) => { if (current) setShowListError(caught instanceof Error ? caught.message : 'Could not load shows.'); });
    return () => { current = false; };
  }, [editing, listShows, show]);
  const change = (name: keyof Show, value: any) => setForm((prev) => ({ ...prev, [name]: value }));
  const raw = (name: keyof Show) => String(form[name] ?? '');

  const resetEditor = useCallback(() => {
    if (show) { setForm(show); setGear(show.gear || []); setStaff(show.staff || []); setSurcharges(show.surcharges || []); }
    setStandalone({ title: event.title, description: event.description, startsAt: torontoInput(event.startsAt), endsAt: torontoInput(event.endsAt), location: event.location, capacity: event.capacity === null ? '' : String(event.capacity), status: event.status });
    setLinkedVisibility(event.status);
    setError('');
  }, [show, event]);

  function toggleEditing() {
    resetEditor();
    setEditing((value) => !value);
  }

  function selectParent(parentId: string) {
    const currentParentId = String(form.linkedId || '');
    if (parentId === currentParentId) return;
    if (!parentId) {
      Alert.alert('Unlink this show?', 'It will become an independent show with its own billing and price fields.', [
        { text: 'Cancel', style: 'cancel' }, { text: 'Unlink', onPress: () => setForm((prev) => ({ ...prev, linkedId: '', eventNumber: undefined })) },
      ]);
      return;
    }
    if (hasTransactionsOnThisShow) { setError('This show has ledger entries and cannot be linked.'); return; }
    const parent = availableShows.find((item) => String(item._id) === parentId);
    if (!parent) { setError('The selected parent show is unavailable.'); return; }
    Alert.alert('Link to this show?', `Client, billing, and price details will be inherited from “${parent.show}” and locked here.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Link show', onPress: () => { setForm((prev) => ({ ...prev, linkedId: parentId, clientName: parent.clientName, companyName: parent.companyName, clientPhone: parent.clientPhone, clientEmail: parent.clientEmail, totalPrice: parent.totalPrice, salesAssoc: parent.salesAssoc, eventNumber: parent.eventNumber, billingAddress: parent.billingAddress, billingName: parent.billingName, billingPhone: parent.billingPhone, surcharges: parent.surcharges })); setSurcharges(parent.surcharges || []); } },
    ]);
  }

  function updateSurcharge(index: number, key: 'name' | 'value', value: string) {
    setSurcharges((items) => items.map((item, position) => position === index ? { ...item, [key]: value } : item));
  }

  async function act(task: () => Promise<unknown>, message: string) {
    setBusy(true); setError(''); setNotice('');
    try { await task(); setNotice(message); onSaved(); }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'Action failed.'); }
    finally { setBusy(false); }
  }
  async function save() {
    if (show) {
      const date = raw('date').slice(0, 10);
      const startTime = raw('startTime'), endTime = raw('endTime');
      const startsAt = parseTorontoDateTime(date, startTime), endsAt = parseTorontoDateTime(date, endTime);
      const totalPrice = Number(form.totalPrice || 0), neededPeople = Number(form.neededPeople || 0);
      if (!startsAt || !endsAt) { setError('Choose a valid date and start/end time. This local time may not exist because of a daylight-saving change.'); return; }
      if (!Number.isFinite(totalPrice) || !Number.isInteger(neededPeople) || neededPeople < 0) { setError('Enter a valid price and performer count.'); return; }
      if (surcharges.some((item) => !item.name.trim() || !/^-?(?:\d+(?:\.\d*)?|\.\d+)%?$/.test(item.value.trim()) || !Number.isFinite(Number.parseFloat(item.value)))) { setError('Each surcharge needs a name and a numeric amount or percentage.'); return; }
      await act(async () => {
        await updateShow(String(show._id), { ...form, date: `${date}T00:00:00.000Z`, startTime, endTime, totalPrice, neededPeople, gear, staff, surcharges });
        if (linkedVisibility !== event.status) await updateEvent(event.id, { status: linkedVisibility });
        setEditing(false);
      }, 'Show and event saved.');
    } else {
      const startsAt = parseTorontoInput(`${standalone.startsAt.slice(0, 10)} ${standalone.startsAt.slice(11, 16)}`);
      let endsAt = parseTorontoInput(`${standalone.endsAt.slice(0, 10)} ${standalone.endsAt.slice(11, 16)}`);
      const capacity = standalone.capacity.trim() ? Number(standalone.capacity) : null;
      if (startsAt && endsAt && endsAt <= startsAt) endsAt = new Date(Date.parse(endsAt) + 86400000).toISOString();
      if (!startsAt || !endsAt || endsAt <= startsAt || (capacity !== null && (!Number.isInteger(capacity) || capacity < 1))) { setError('Check date, start/end time, and capacity.'); return; }
      await act(async () => { await updateEvent(event.id, { title: standalone.title.trim(), description: standalone.description.trim(), startsAt, endsAt, location: standalone.location.trim(), capacity, status: standalone.status }); setEditing(false); }, 'Event saved.');
    }
  }
  function invoiceUrl(hash: string) { return `${API_URL}/api/v2/invoices/public/${encodeURIComponent(hash)}/view`; }
  async function customInvoice() {
    const lines = customItems.split('\n').map((line) => line.trim()).filter(Boolean).map((line) => {
      const [description, ...amountParts] = line.split('|');
      return { description: description.trim(), amount: Number(amountParts.join('|').trim()) };
    });
    if (!lines.length || lines.some((line) => !line.description || !Number.isFinite(line.amount))) { setError('Enter each invoice line as Description | Amount.'); return; }
    await act(async () => { await createInvoice({ eventId: event.id, type: 'custom', customLineItems: lines, customTotal: lines.reduce((sum, line) => sum + line.amount, 0) }); setCustomItems(''); }, 'Custom invoice created.');
  }
  async function publishToHome() {
    setBusy(true); setError(''); setNotice('');
    let stage: 'event' | 'post' | 'metadata' = 'event';
    try {
      if (event.status !== 'published') await updateEvent(event.id, { status: 'published' });
      stage = 'post';
      await createPost({ type: 'event', title: event.title, description: event.description, body: event.description || 'New event', eventId: event.id });
      stage = 'metadata';
      if (show) await updateShow(String(show._id), { isPublished: true, publishedAt: new Date().toISOString() });
      setNotice('Event post published.');
      onSaved();
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : 'Action failed.';
      setError(stage === 'metadata' ? `The Home post was published, but show metadata could not be updated: ${message}` : stage === 'post' ? `The event is visible in Events, but its Home post could not be published: ${message}` : message);
      onSaved();
    } finally { setBusy(false); }
  }

  return <View style={styles.panel}>
    <View style={styles.heading}><Text style={styles.headingText}>Admin controls</Text><Pressable accessibilityRole="button" onPress={toggleEditing}><Text style={styles.link}>{editing ? 'Cancel' : 'Edit'}</Text></Pressable></View>
    {notice ? <Text style={styles.notice}>{notice}</Text> : null}
    {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    {editing ? <View>
      {show ? <>
        <View style={styles.linkSection}>
          <Text style={styles.sectionTitle}>Linked show</Text>
          <Text style={styles.helper}>Choose a parent show to share client, billing, and price details. Those fields will be inherited and locked here.</Text>
          <ParentShowPicker value={raw('linkedId')} shows={availableShows.filter((item) => String(item._id) !== String(show._id))} onChange={selectParent} />
          {show.linkedId ? <Text style={styles.linkedSummary}>Linked to {availableShows.find((item) => String(item._id) === String(show.linkedId))?.show || `show #${String(show.eventNumber || 0).padStart(4, '0')}`}. Schedule and staffing stay independent.</Text> : null}
          {hasTransactionsOnThisShow && !show.linkedId ? <Text style={styles.warning}>This show has ledger entries, so it cannot be linked to a parent.</Text> : null}
          {showListError ? <Text style={styles.error}>Could not load parent shows: {showListError}</Text> : null}
        </View>
        <TextField label="Show name" value={raw('show')} onChangeText={(value) => change('show', value)} placeholder="Name members will recognize" />
        <TextField label="Performance location" value={raw('location')} onChangeText={(value) => change('location', value)} placeholder="Venue or address" />
        <Selector label="Scheduling status" value={raw('status') || 'None'} values={['None', 'Planning', 'Confirmed', 'Completed']} onChange={(value) => change('status', value)} />
        <TextField label="Performers needed (0 = no limit)" value={raw('neededPeople')} onChangeText={(value) => change('neededPeople', value.replace(/[^0-9]/g, ''))} keyboardType="numeric" />
        <TokenEditor label="Assigned performers" values={staff} onChange={setStaff} placeholder="Add a member name" />
        <TokenEditor label="Required gear" values={gear} onChange={setGear} placeholder="Add a gear item" />
        <TextField label="Private show notes" value={raw('notes')} onChangeText={(value) => change('notes', value)} multiline placeholder="Notes for the team and administrators" />

        <DisclosureSection title="Date / Time">
          <TextField label="Show date" value={raw('date').slice(0, 10)} onChangeText={(value) => change('date', value)} placeholder="YYYY-MM-DD" keyboardType="numbers-and-punctuation" />
          <View style={styles.row}><View style={styles.half}><TimeField label="Start time" value={raw('startTime')} onChange={(value) => change('startTime', value)} /></View><View style={styles.half}><TimeField label="End time" value={raw('endTime')} onChange={(value) => change('endTime', value)} /></View></View>
        </DisclosureSection>

        <DisclosureSection title="Billing">
          <TextField label="Sales associate" value={raw('salesAssoc')} onChangeText={(value) => change('salesAssoc', value)} editable={!form.linkedId} placeholder="Account representative" />
          <TextField label="Billing address" value={raw('billingAddress')} onChangeText={(value) => change('billingAddress', value)} editable={!form.linkedId} multiline placeholder="Address for invoices" />
        </DisclosureSection>
        <DisclosureSection title="Client Contact">
          <TextField label="Client name" value={raw('clientName')} onChangeText={(value) => change('clientName', value)} editable={!form.linkedId} placeholder="Contact person" />
          <TextField label="Company or organization" value={raw('companyName')} onChangeText={(value) => change('companyName', value)} editable={!form.linkedId} placeholder="Optional" />
          <TextField label="Client phone" value={raw('clientPhone')} onChangeText={(value) => change('clientPhone', value)} editable={!form.linkedId} keyboardType="phone-pad" placeholder="Phone number" />
          <TextField label="Client email" value={raw('clientEmail')} onChangeText={(value) => change('clientEmail', value)} editable={!form.linkedId} keyboardType="email-address" placeholder="name@example.com" />
        </DisclosureSection>
        <DisclosureSection title="Billing Contact">
          <TextField label="Billing contact name" value={raw('billingName')} onChangeText={(value) => change('billingName', value)} editable={!form.linkedId} placeholder="Name on invoice" />
          <TextField label="Billing contact phone" value={raw('billingPhone')} onChangeText={(value) => change('billingPhone', value)} editable={!form.linkedId} keyboardType="phone-pad" placeholder="Phone number" />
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
        <Selector label="Event visibility" value={linkedVisibility} values={['draft', 'published']} onChange={setLinkedVisibility} />
      </> : <>
        <Text style={styles.subheading}>Standalone event</Text>
        <TextField label="Event title" value={standalone.title} onChangeText={(value) => setStandalone((prev) => ({ ...prev, title: value }))} />
        <TextField label="Description" value={standalone.description} onChangeText={(value) => setStandalone((prev) => ({ ...prev, description: value }))} multiline />
        <DisclosureSection title="Date / Time">
          <TextField label="Event date" value={standalone.startsAt.slice(0, 10)} onChangeText={(value) => setStandalone((prev) => ({ ...prev, startsAt: `${value} ${prev.startsAt.slice(11, 16)}`, endsAt: `${value} ${prev.endsAt.slice(11, 16)}` }))} placeholder="YYYY-MM-DD" keyboardType="numbers-and-punctuation" />
          <View style={styles.row}><View style={styles.half}><TimeField label="Start time" value={standalone.startsAt.slice(11, 16)} onChange={(time) => setStandalone((prev) => ({ ...prev, startsAt: `${prev.startsAt.slice(0, 10)} ${time}` }))} /></View><View style={styles.half}><TimeField label="End time" value={standalone.endsAt.slice(11, 16)} onChange={(time) => setStandalone((prev) => ({ ...prev, endsAt: `${prev.endsAt.slice(0, 10)} ${time}` }))} /></View></View>
        </DisclosureSection>
        <TextField label="Location" value={standalone.location} onChangeText={(value) => setStandalone((prev) => ({ ...prev, location: value }))} />
        <TextField label="Capacity" value={standalone.capacity} onChangeText={(value) => setStandalone((prev) => ({ ...prev, capacity: value.replace(/[^0-9]/g, '') }))} keyboardType="numeric" />
        <Selector label="Visibility" value={standalone.status} values={['draft', 'published']} onChange={(value) => setStandalone((prev) => ({ ...prev, status: value }))} />
      </>}
      <Button label={busy ? 'Saving…' : 'Save changes'} disabled={busy} onPress={() => { void save(); }} />
    </View> : <>
      <Text style={styles.summary}>Source: {show ? `Scheduling show ${show.eventNumber ?? ''}` : 'Standalone event'} · {event.status}</Text>
      {show ? <><Text style={styles.summary}>Client: {field(show, 'clientName') || '—'} · {field(show, 'companyName') || '—'}</Text><Text style={styles.summary}>Billing: {field(show, 'billingName') || '—'} · {field(show, 'billingPhone') || '—'}</Text><Text style={styles.summary}>Base ${basePrice.toFixed(2)} · Surcharges ${surchargeTotal.toFixed(2)}</Text><Text style={styles.summary}>Paid ${paidBalance.toFixed(2)} · Remaining ${remaining.toFixed(2)} · {show.status}</Text></> : null}
    </>}
    <Button label={busy ? 'Working…' : 'Publish event to Home'} disabled={busy} onPress={() => { void publishToHome(); }} />
    {show ? <View style={styles.finance}>
      <Text style={styles.subheading}>Financials</Text>
      <Text style={styles.summary}>Transactions: {detail.admin?.transactions.length ?? 0} · Invoices: {detail.admin?.invoices.length ?? 0}</Text>
      {(detail.admin?.transactions || []).map((item) => <TransactionEditor key={String(item._id)} item={item} onSaved={onSaved} />)}
      {(detail.admin?.invoices || []).map((item) => <View key={String(item._id)} style={styles.recordBox}><Text style={styles.record}>Invoice {item.shortHash || String(item._id).slice(-6)} · {item.type}</Text>{item.hash ? <View style={styles.row}><View style={styles.half}><Button label="Open" onPress={() => { void Linking.openURL(invoiceUrl(item.hash!)).catch(() => setError('Could not open invoice.')); }} /></View><View style={styles.half}><Button label="Share" onPress={() => { void Share.share({ message: invoiceUrl(item.hash!) }).catch(() => setError('Could not share invoice.')); }} /></View></View> : null}</View>)}
      <TextField label="New transaction amount" value={amount} onChangeText={setAmount} />
      <Selector label="Type" value={transactionType} values={['cash', 'cheque', 'e-transfer', 'credit']} onChange={setTransactionType} />
      <Selector label="Category" value={transactionCategory} values={['revenue', 'reimbursement']} onChange={setTransactionCategory} />
      <Selector label="Account" value={transactionAccount} values={['Bank', 'Member Reimbursements', 'Fees', 'Tips']} onChange={setTransactionAccount} />
      <Selector label="Intent" value={transactionIntent} values={['payment', 'tip', 'fee', 'reimbursement']} onChange={setTransactionIntent} />
      <TextField label="Notes" value={transactionNotes} onChangeText={setTransactionNotes} multiline />
      <Button label="Add transaction" disabled={busy || !amount.trim() || !Number.isFinite(Number(amount))} onPress={() => { void act(async () => { await createTransaction({ amount: Number(amount), type: transactionType, category: transactionCategory, account: transactionAccount, intent: transactionIntent, date: new Date().toISOString(), notes: transactionNotes, receiptUrl: '', eventId: event.id }); setAmount(''); setTransactionNotes(''); }, 'Transaction added.'); }} />
      <View style={styles.row}><View style={styles.half}><Button label="Deposit invoice" disabled={busy} onPress={() => { void act(() => createInvoice({ eventId: event.id, type: 'deposit' }), 'Deposit invoice created.'); }} /></View><View style={styles.half}><Button label="Balance invoice" disabled={busy} onPress={() => { void act(() => createInvoice({ eventId: event.id, type: 'remaining' }), 'Balance invoice created.'); }} /></View></View>
      <TextField label="Custom invoice lines (Description | Amount, one per line)" value={customItems} onChangeText={setCustomItems} multiline />
      <Button label="Create custom invoice" disabled={busy} onPress={() => { void customInvoice(); }} />
    </View> : null}
    <Button label="Delete event" danger disabled={busy} onPress={onDelete} />
  </View>;
}

const styles = StyleSheet.create({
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
