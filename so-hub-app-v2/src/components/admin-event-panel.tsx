import { useState } from 'react';
import { ShowEditorModal } from './show-editor-modal';
import { Alert, Linking, Modal, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import type { EventDetails, Show, Transaction } from '../lib/data';
import { API_URL } from '../lib/data';
import { useHub } from '../lib/hub-context';
import { VectorIcon } from './vector-icon';
import { colors } from './theme';
import { parseTorontoInput, torontoInput } from '../lib/date-time';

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
  const { updateEvent, updateShow, createPost, createTransaction, createInvoice, deleteInvoice, reNotifyEvent } = useHub();
  const { event } = detail;
  const show = detail.admin?.show;
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [amount, setAmount] = useState('');
  const [transactionType, setTransactionType] = useState('e-transfer');
  const [transactionCategory, setTransactionCategory] = useState('revenue');
  const [transactionAccount, setTransactionAccount] = useState('Bank');
  const [transactionIntent, setTransactionIntent] = useState('payment');
  const [transactionNotes, setTransactionNotes] = useState('');
  const basePrice = Number(show?.totalPrice || 0);
  const defaultCustomLines = show
    ? [
        `${show.show || 'Performance'} | ${basePrice.toFixed(2)}`,
        ...(show.surcharges || []).map((item) => {
          const raw = item.value?.trim() || '';
          const val = Number.parseFloat(raw) || 0;
          const calculated = raw.endsWith('%') ? (basePrice * val) / 100 : val;
          return `${item.name || 'Surcharge'} | ${calculated.toFixed(2)}`;
        }),
      ].join('\n')
    : '';
  const [customItems, setCustomItems] = useState(defaultCustomLines);
  const surchargeTotal = (show?.surcharges || []).reduce((sum, item) => {
    const raw = item.value?.trim() || '';
    const value = Number.parseFloat(raw);
    return sum + (Number.isFinite(value) ? raw.endsWith('%') ? basePrice * value / 100 : value : 0);
  }, 0);
  const paidBalance = (detail.admin?.transactions || []).filter((item) => item.category === 'revenue').reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const remaining = basePrice + surchargeTotal - paidBalance;
  async function act(task: () => Promise<unknown>, message: string) {
    setBusy(true); setError(''); setNotice('');
    try { await task(); setNotice(message); onSaved(); }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'Action failed.'); }
    finally { setBusy(false); }
  }
  function invoiceUrl(hash: string) {
    const adminOrigin = process.env.EXPO_PUBLIC_ADMIN_URL?.replace(/\/$/, '');
    return adminOrigin
      ? `${adminOrigin}/en/inv/${encodeURIComponent(hash)}`
      : `${(API_URL || 'https://api-v2.thesoaringeagles.ca').replace(/\/$/, '')}/api/v2/invoices/public/${encodeURIComponent(hash)}/view`;
  }
  function confirmDeleteInvoice(invoiceId: string, label: string) {
    Alert.alert('Delete invoice', `Delete ${label} permanently?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => { void act(() => deleteInvoice(invoiceId), 'Invoice deleted.'); } },
    ]);
  }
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

  async function sendReminder() {
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await reNotifyEvent(event.id);
      const count = typeof result?.notifiedCount === 'number' ? result.notifiedCount : undefined;
      setNotice(count !== undefined && count > 0
        ? `Show reminder pushed to ${count} ${count === 1 ? 'member' : 'members'} with notifications enabled.`
        : 'Show reminder notification pushed.');
      onSaved();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not send reminder notification.');
    } finally { setBusy(false); }
  }

  function confirmReNotify() {
    Alert.alert(
      'Re-notify members?',
      'Push a show reminder notification to all members with notifications enabled?',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Re-notify', onPress: () => { void sendReminder(); } },
      ]
    );
  }

  return <View style={styles.panel}>
    <View style={styles.heading}><Text style={styles.headingText}>Admin controls</Text><Pressable accessibilityRole="button" onPress={() => setEditing(true)}><Text style={styles.link}>Edit</Text></Pressable></View>
    {notice ? <Text style={styles.notice}>{notice}</Text> : null}
    {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    <ShowEditorModal visible={editing} detail={detail} onClose={() => setEditing(false)} onSaved={onSaved} />
    <Text style={styles.summary}>Source: {show ? `Scheduling show ${show.eventNumber ?? ''}` : 'Standalone show'} · {event.status}</Text>
    {show ? <><Text style={styles.summary}>Client: {field(show, 'clientName') || '—'} · {field(show, 'companyName') || '—'}</Text><Text style={styles.summary}>Billing: {field(show, 'billingName') || '—'} · {field(show, 'billingPhone') || '—'}</Text></> : null}
    <View style={styles.row}>
      <View style={styles.half}><Button label={busy ? 'Working…' : 'Publish event to Home'} disabled={busy} onPress={() => { void publishToHome(); }} /></View>
      <View style={styles.half}><Button label={busy ? 'Working…' : 'Re-notify'} disabled={busy} onPress={confirmReNotify} /></View>
    </View>
    {show ? <View style={styles.finance}>
      <DisclosureSection title={`Financials · ${detail.admin?.transactions.length ?? 0} transactions · ${detail.admin?.invoices.length ?? 0} invoices`}>
      <Text style={styles.summary}>Base ${basePrice.toFixed(2)} · Surcharges ${surchargeTotal.toFixed(2)}</Text>
      <Text style={styles.summary}>Paid ${paidBalance.toFixed(2)} · Remaining ${remaining.toFixed(2)} · {show.status}</Text>
      <DisclosureSection title="Transactions">
      {(detail.admin?.transactions || []).map((item) => <TransactionEditor key={String(item._id)} item={item} onSaved={onSaved} />)}
      </DisclosureSection>
      <DisclosureSection title="Invoices">
      {(detail.admin?.invoices || []).map((item) => {
        const invoiceLabel = `Invoice #${String(show?.eventNumber || 0).padStart(4, '0')} (${item.shortHash || String(item._id).slice(-6)})`;
        return (
          <View key={String(item._id)} style={styles.recordBox}>
            <View style={styles.recordHeader}>
              <Text style={styles.record}>{invoiceLabel} · {item.type}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel={`Delete ${invoiceLabel}`} disabled={busy} onPress={() => confirmDeleteInvoice(String(item._id), invoiceLabel)} style={styles.trashButton}>
                <VectorIcon name="trash" color={colors.danger} size={18} />
              </Pressable>
            </View>
            {item.hash ? <View style={styles.row}><View style={styles.half}><Button label="Open" onPress={() => { void Linking.openURL(invoiceUrl(item.hash!)).catch(() => setError('Could not open invoice.')); }} /></View><View style={styles.half}><Button label="Share" onPress={() => { void Share.share({ message: invoiceUrl(item.hash!) }).catch(() => setError('Could not share invoice.')); }} /></View></View> : null}
          </View>
        );
      })}
      {!detail.admin?.invoices.length ? <Text style={styles.summary}>No invoices yet.</Text> : null}
      </DisclosureSection>
      <DisclosureSection title="Add transaction">
      <TextField label="Amount" value={amount} onChangeText={setAmount} />
      <Selector label="Type" value={transactionType} values={['cash', 'cheque', 'e-transfer', 'credit']} onChange={setTransactionType} />
      <Selector label="Category" value={transactionCategory} values={['revenue', 'reimbursement']} onChange={setTransactionCategory} />
      <Selector label="Account" value={transactionAccount} values={['Bank', 'Member Reimbursements', 'Fees', 'Tips']} onChange={setTransactionAccount} />
      <Selector label="Intent" value={transactionIntent} values={['payment', 'tip', 'fee', 'reimbursement']} onChange={setTransactionIntent} />
      <TextField label="Notes" value={transactionNotes} onChangeText={setTransactionNotes} multiline />
      <Button label="Add transaction" disabled={busy || !amount.trim() || !Number.isFinite(Number(amount))} onPress={() => { void act(async () => { await createTransaction({ amount: Number(amount), type: transactionType, category: transactionCategory, account: transactionAccount, intent: transactionIntent, date: new Date().toISOString(), notes: transactionNotes, receiptUrl: '', eventId: event.id }); setAmount(''); setTransactionNotes(''); }, 'Transaction added.'); }} />
      </DisclosureSection>
      <DisclosureSection title="Create invoice">
      <View style={styles.row}><View style={styles.half}><Button label="Deposit invoice" disabled={busy} onPress={() => { void act(() => createInvoice({ eventId: event.id, type: 'deposit' }), 'Deposit invoice created.'); }} /></View><View style={styles.half}><Button label="Balance invoice" disabled={busy} onPress={() => { void act(() => createInvoice({ eventId: event.id, type: 'remaining' }), 'Balance invoice created.'); }} /></View></View>
      <TextField label="Custom invoice lines (Description | Amount, one per line)" value={customItems} onChangeText={setCustomItems} multiline />
      <Button label="Create custom invoice" disabled={busy} onPress={() => { void customInvoice(); }} />
      </DisclosureSection>
      </DisclosureSection>
    </View> : null}
    <Button label="Remove Hub show" danger disabled={busy} onPress={onDelete} />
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
  addToken: { minHeight: 44, paddingHorizontal: 13, justifyContent: 'center', backgroundColor: colors.panelAlt, borderRadius: 4 }, actionText: { color: colors.accent, fontSize: 12, fontWeight: '600' }, tokens: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 }, token: { backgroundColor: colors.panelAlt, paddingVertical: 7, paddingHorizontal: 9, borderRadius: 4, flexDirection: 'row', gap: 8, alignItems: 'center' }, tokenText: { color: colors.text, fontSize: 12 }, removeToken: { alignSelf: 'flex-end', backgroundColor: colors.panelAlt, borderRadius: 4, paddingHorizontal: 8, paddingVertical: 9, marginBottom: 10 }, removeTokenText: { color: colors.danger, fontSize: 11, fontWeight: '600' }, surchargeRow: { flexDirection: 'row', gap: 7, alignItems: 'flex-end' }, surchargeName: { flex: 1 }, surchargeAmount: { width: 112 }, trashButton: { minWidth: 36, minHeight: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 4, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.panel },
});
