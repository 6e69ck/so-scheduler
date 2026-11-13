import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Image, Modal, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { useHub } from '../lib/hub-context';
import { money, receiptApi, type Receipt, type ReceiptUser, type Reimbursement } from '../lib/receipts';
import { colors } from './theme';
import { UserAvatar } from './user-avatar';
import { VectorIcon } from './vector-icon';
import { MaterialDateField } from './material-date-time-picker';
import { Action, ReceiptForm, receiptStyles as s } from './receipt-form';
const day = (date: string | null | undefined) => date ? new Date(date.length === 10 ? `${date}T12:00:00` : date).toLocaleDateString('en-CA', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Unknown date';
const sectionStyle = { flexDirection: 'row' as const, backgroundColor: colors.panel, borderBottomWidth: 1, borderColor: colors.line };
function Section({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) { return <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress} style={{ flex: 1, minHeight: 44, justifyContent: 'center', alignItems: 'center', borderBottomWidth: 2, borderColor: selected ? colors.accent : 'transparent' }}><Text style={{ color: selected ? colors.accent : colors.muted, fontSize: 13, fontWeight: '600' }}>{label}</Text></Pressable>; }
export function ReceiptsPage({ accounting = false }: { accounting?: boolean }) {
  const { token, users, currentUser } = useHub();
  const [view, setView] = useState(accounting ? 'users' : 'uploads');
  const [receipts, setReceipts] = useState<Receipt[]>([]); const [members, setMembers] = useState<ReceiptUser[]>([]); const [payments, setPayments] = useState<Reimbursement[]>([]);
  const [config, setConfig] = useState({ storageConfigured: false, analysisConfigured: false, today: new Date().toLocaleDateString('en-CA') });
  const [create, setCreate] = useState(false); const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [truncated, setTruncated] = useState(false);
  const [sort, setSort] = useState<'date' | 'amount'>('date'); const [order, setOrder] = useState<'asc' | 'desc'>('desc');
  const [showAll, setShowAll] = useState(false); const [userFilter, setUserFilter] = useState('');
  const [rangeOpen, setRangeOpen] = useState(false); const [start, setStart] = useState(''); const [end, setEnd] = useState(''); const [draftStart, setDraftStart] = useState(''); const [draftEnd, setDraftEnd] = useState('');
  const request = useRef(0);
  const load = useCallback(async () => {
    if (accounting && currentUser.role !== 'admin') return;
    const generation = ++request.current; setBusy(true); setError('');
    const params = `?sort=${sort}&order=${order}${accounting ? '&scope=all' : ''}&showAll=${showAll}${userFilter ? `&userId=${userFilter}` : ''}${start ? `&start=${start}` : ''}${end ? `&end=${end}` : ''}`;
    try {
      const [list, info, reimbursementList, userList] = await Promise.all([
        receiptApi.request<{ receipts: Receipt[]; truncated: boolean }>(`/receipts${params}`, { token }),
        receiptApi.request<typeof config>('/receipts/config', { token }),
        receiptApi.request<{ reimbursements: Reimbursement[] }>(`/receipts/reimbursements${accounting ? '?scope=all' : ''}`, { token }),
        accounting ? receiptApi.request<{ users: ReceiptUser[] }>('/receipts/users', { token }) : Promise.resolve({ users: [] }),
      ]);
      if (request.current !== generation) return;
      setReceipts(list.receipts); setTruncated(list.truncated); setConfig(info); setPayments(reimbursementList.reimbursements); setMembers(userList.users);
    } catch (caught) { if (request.current === generation) setError(caught instanceof Error ? caught.message : "Can't reach server"); }
    finally { if (request.current === generation) setBusy(false); }
  }, [token, accounting, currentUser.role, sort, order, showAll, userFilter, start, end]);
  useFocusEffect(useCallback(() => { void load(); return () => { request.current++; }; }, [load]));
  function changeSort(next: 'date' | 'amount') { if (sort === next) setOrder((old) => old === 'desc' ? 'asc' : 'desc'); else { setSort(next); setOrder('desc'); } }
  const displayed = accounting && view === 'users' ? members : !accounting && view === 'reimbursements' ? payments : receipts;
  if (accounting && currentUser.role !== 'admin') return <View style={s.screen}><Text style={s.error}>Administrator access required.</Text></View>;
  return <View style={s.screen}>
    {!accounting ? <View style={sectionStyle}><Section label="Upload" selected={view === 'uploads'} onPress={() => setView('uploads')} /><Section label="Reimbursements" selected={view === 'reimbursements'} onPress={() => setView('reimbursements')} /></View> : null}
    {accounting && view === 'receipts' ? <>
      <View style={[sectionStyle, { paddingHorizontal: 6, flexWrap: 'wrap' }]}><Section label={`Date${sort === 'date' ? order === 'desc' ? ' · latest' : ' · oldest' : ''}`} selected={sort === 'date'} onPress={() => changeSort('date')} /><Section label={`Amount${sort === 'amount' ? order === 'desc' ? ' · highest' : ' · lowest' : ''}`} selected={sort === 'amount'} onPress={() => changeSort('amount')} /><Section label="Range" selected={!!start} onPress={() => { setDraftStart(start); setDraftEnd(end); setRangeOpen(true); }} /><Section label="Show all" selected={showAll} onPress={() => setShowAll((all) => !all)} /></View>
      {start ? <Text style={[s.note, { paddingHorizontal: 12 }]}>{day(start)} – {day(end || config.today)}</Text> : null}
      {userFilter ? <Action label={`Clear user filter: ${users.find((u) => u.id === userFilter)?.displayName || userFilter}`} onPress={() => setUserFilter('')} /> : null}
    </> : null}
    {error ? <View style={{ paddingHorizontal: 12 }}><Text accessibilityRole="alert" style={s.error}>{error}</Text><Action label="Retry" onPress={() => { void load(); }} /></View> : null}
    <FlatList data={displayed as (Receipt | ReceiptUser | Reimbursement)[]} keyExtractor={(item) => item.id} contentContainerStyle={{ paddingTop: 8, paddingBottom: 90, flexGrow: 1 }} refreshControl={<RefreshControl refreshing={busy} onRefresh={() => { void load(); }} tintColor={colors.accent} colors={[colors.accent]} />} ListEmptyComponent={!busy && !error ? <Text style={[s.note, { padding: 16 }]}>{view === 'users' ? 'No team members have submitted receipts yet.' : view === 'reimbursements' ? 'No reimbursements have been recorded yet.' : 'No receipts to show.'}</Text> : undefined} ListFooterComponent={truncated && view !== 'users' && view !== 'reimbursements' ? <Text style={s.note}>Showing the first 1,000 receipts. Choose a smaller date range to see more.</Text> : undefined} renderItem={({ item }) => {
      if (view === 'users' && accounting) { const user = item as ReceiptUser; return <Pressable accessibilityRole="button" onPress={() => { setUserFilter(user.id); setStart(''); setEnd(''); setView('receipts'); }} style={{ backgroundColor: colors.panel, marginBottom: 8, padding: 12 }}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><UserAvatar userId={user.id} name={user.displayName} /><Text style={{ flex: 1, color: colors.text, fontWeight: '600' }}>{user.displayName}</Text><Text style={{ color: colors.accent, fontWeight: '700' }}>{money(user.pendingCents)}</Text></View><Text style={s.label}>Pending reimbursement</Text><View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Text style={s.note}>{day(user.lastReimbursementAt)}</Text><VectorIcon name="next" color={colors.muted} size={16} /><Text style={s.note}>{day(new Date().toISOString())}</Text></View></Pressable>; }
      if (view === 'reimbursements' && !accounting) { const payment = item as Reimbursement; return <View style={{ backgroundColor: colors.panel, padding: 12, marginBottom: 8 }}><Text style={{ color: colors.accent, fontWeight: '700' }}>{money(payment.amountCents)}</Text><Text style={s.note}>{day(payment.paidAt)}</Text>{payment.description ? <Text style={s.note}>{payment.description}</Text> : null}</View>; }
      const receipt = item as Receipt; const name = receipt.userDisplayName || users.find((u) => u.id === receipt.userId)?.displayName || (receipt.userId === currentUser.id ? currentUser.displayName : 'Team member');
      return <Pressable accessibilityRole="button" accessibilityLabel={`Receipt by ${name}, ${money(receipt.amountCents)}`} onPress={() => setSelected(receipt.id)} style={{ backgroundColor: colors.panel, marginBottom: 8, padding: 12 }}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><UserAvatar userId={receipt.userId} name={name} /><Text style={{ color: colors.text, flex: 1, fontWeight: '600' }}>{name}</Text><Text style={{ color: colors.accent, fontWeight: '700' }}>{money(receipt.amountCents)}</Text></View><Text style={s.note}>{day(receipt.transactionDate || receipt.submittedAt)}</Text>{receipt.disapproved ? <Text style={{ color: colors.danger, fontSize: 12 }}>Disapproved</Text> : receipt.reimbursementId ? <Text style={{ color: colors.muted, fontSize: 12 }}>Reimbursed</Text> : null}<Text numberOfLines={1} ellipsizeMode="tail" style={{ color: colors.muted, fontSize: 13 }}>{receipt.description || 'No description'}</Text></Pressable>;
    }} />
    {(!accounting && view === 'uploads') || (accounting && view === 'receipts') ? <Pressable accessibilityRole="button" accessibilityLabel="Upload receipt" onPress={() => setCreate(true)} style={[s.fab, accounting && { bottom: 64 }]}><VectorIcon name="plus" color={colors.accentInk} size={24} /></Pressable> : null}
    {accounting ? <View style={[sectionStyle, { borderTopWidth: 1 }]}><Section label="Users" selected={view === 'users'} onPress={() => setView('users')} /><Section label="Receipts" selected={view === 'receipts'} onPress={() => setView('receipts')} /></View> : null}
    {create ? <ReceiptForm config={config} onClose={() => setCreate(false)} onSaved={() => { void load(); }} /> : null}
    {selected ? <ReceiptDetail id={selected} config={config} onClose={() => setSelected(null)} onUpdated={() => { void load(); }} /> : null}
    <Modal visible={rangeOpen} transparent animationType="fade" onRequestClose={() => setRangeOpen(false)}><View style={s.backdrop}><View style={s.dialog}><Text style={s.title}>Receipt date range</Text><MaterialDateField label="Start date" value={draftStart} onChange={setDraftStart} /><MaterialDateField label="End date (optional; defaults to today)" value={draftEnd} onChange={setDraftEnd} /><Action label="Apply" onPress={() => { if (!draftStart || (draftEnd && draftEnd < draftStart)) { Alert.alert('Check dates', 'Choose a start date and an end date on or after it.'); return; } setStart(draftStart); setEnd(draftEnd); setRangeOpen(false); }} /><Action label="Clear range" onPress={() => { setStart(''); setEnd(''); setRangeOpen(false); }} /><Action label="Cancel" onPress={() => setRangeOpen(false)} /></View></View></Modal>
  </View>;
}
function ReceiptDetail({ id, config, onClose, onUpdated }: { id: string; config: { storageConfigured: boolean; analysisConfigured: boolean }; onClose: () => void; onUpdated: () => void }) {
  const { token, users, currentUser } = useHub(); const [receipt, setReceipt] = useState<Receipt | null>(null); const [url, setUrl] = useState<string | null>(null); const [error, setError] = useState(''); const [edit, setEdit] = useState(false); const [busy, setBusy] = useState(false); const [fullImage, setFullImage] = useState(false);
  const load = useCallback(async () => { setBusy(true); setError(''); try { const result = await receiptApi.request<{ receipt: Receipt; imageUrl: string | null }>(`/receipts/${id}`, { token }); setReceipt(result.receipt); setUrl(result.imageUrl); } catch (caught) { setError(caught instanceof Error ? caught.message : 'Could not load receipt.'); } finally { setBusy(false); } }, [id, token]);
  useEffect(() => { void load(); }, [load]);
  async function toggleDisapproval() { if (!receipt) return; setBusy(true); setError(''); try { const result = await receiptApi.request<{ receipt: Receipt }>(`/receipts/${id}`, { token, method: 'PATCH', body: { disapproved: !receipt.disapproved, expectedVersion: receipt.version, expectedUpdatedAt: receipt.updatedAt || receipt.submittedAt } }); setReceipt(result.receipt); onUpdated(); } catch (caught) { setError(caught instanceof Error ? caught.message : 'Could not update receipt.'); } finally { setBusy(false); } }
  const name = receipt?.userDisplayName || users.find((u) => u.id === receipt?.userId)?.displayName || (receipt?.userId === currentUser.id ? currentUser.displayName : 'Team member');
  return <Modal visible presentationStyle="fullScreen" animationType="slide" onRequestClose={onClose}><SafeAreaView style={s.screen}><View style={s.header}><Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onClose} style={s.icon}><VectorIcon name="back" color={colors.text} /></Pressable><Text style={s.title}>Receipt details</Text></View><ScrollView contentContainerStyle={s.form}>
    {busy ? <ActivityIndicator color={colors.accent} /> : null}{error ? <><Text style={s.error}>{error}</Text><Action label="Retry" onPress={() => { void load(); }} /></> : null}
    {receipt ? <><View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><UserAvatar userId={receipt.userId} name={name} /><Text style={{ flex: 1, color: colors.text, fontWeight: '600' }}>{name}</Text><Text style={{ color: colors.accent, fontSize: 20, fontWeight: '700' }}>{money(receipt.amountCents)}</Text></View>
    <Text style={s.label}>Transaction date</Text><Text style={s.note}>{receipt.transactionDate ? day(receipt.transactionDate) : 'Not provided'}</Text><Text style={s.label}>Submitted</Text><Text style={s.note}>{day(receipt.submittedAt)}</Text><Text style={s.label}>Description</Text><Text style={s.note}>{receipt.description || 'No description'}</Text><Text style={{ color: receipt.disapproved ? colors.danger : colors.muted }}>{receipt.disapproved ? 'Disapproved' : receipt.reimbursementId ? 'Reimbursed' : 'Pending reimbursement'}</Text>
    {url ? <Pressable accessibilityRole="button" accessibilityLabel="View full receipt image" onPress={() => setFullImage(true)}><Image source={{ uri: url }} onError={() => setUrl(null)} resizeMode="contain" style={[s.image, { marginTop: 14 }]} /></Pressable> : <Text style={s.note}>This receipt image is currently unavailable.</Text>}
    {currentUser.role === 'admin' ? <><Text style={s.label}>Administrator actions</Text><Action disabled={busy} label="Amend details" onPress={() => setEdit(true)} /><Action disabled={busy} danger={!receipt.disapproved} label={receipt.disapproved ? 'Restore receipt' : 'Disapprove receipt'} onPress={() => Alert.alert(receipt.disapproved ? 'Restore receipt?' : 'Disapprove receipt?', receipt.disapproved ? 'This receipt will be included in the default view again.' : 'It will be flagged and hidden from the default accounting view.', [{ text: 'Cancel', style: 'cancel' }, { text: receipt.disapproved ? 'Restore' : 'Disapprove', style: receipt.disapproved ? 'default' : 'destructive', onPress: () => { void toggleDisapproval(); } }])} /></> : null}</> : null}
    </ScrollView>{edit && receipt ? <ReceiptForm receipt={receipt} config={config} onClose={() => setEdit(false)} onSaved={() => { void load(); onUpdated(); }} /> : null}
    <Modal visible={fullImage} transparent animationType="fade" onRequestClose={() => setFullImage(false)}><SafeAreaView style={{ flex: 1, backgroundColor: '#000' }}><Pressable accessibilityRole="button" accessibilityLabel="Close receipt image" onPress={() => setFullImage(false)} style={[s.icon, { alignSelf: 'flex-end' }]}><VectorIcon name="close" color={colors.text} /></Pressable>{url ? <Image source={{ uri: url }} resizeMode="contain" onError={() => { setUrl(null); setFullImage(false); }} style={{ flex: 1, width: '100%' }} /> : <Text style={s.note}>Image unavailable.</Text>}</SafeAreaView></Modal>
  </SafeAreaView></Modal>;
}
