import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { useHub } from '../lib/hub-context';
import { parseReceiptAmount, receiptApi, uploadReceiptScan, type Receipt } from '../lib/receipts';
import { colors } from './theme';
import { VectorIcon } from './vector-icon';
import { MaterialDateField } from './material-date-time-picker';
import { ReceiptScanner } from './receipt-scanner';
export function ReceiptForm({ receipt, onClose, onSaved, config }: { receipt?: Receipt; onClose: () => void; onSaved: () => void; config: { storageConfigured: boolean; analysisConfigured: boolean } }) {
  const { token, users, managementUsers } = useHub();
  const [directory, setDirectory] = useState(users);
  useEffect(() => { let active = true; if (receipt) void managementUsers().then((members) => { if (active) setDirectory(members.map((member) => ({ ...member, username: member.username || member.id }))); }).catch(() => {}); return () => { active = false; }; }, [receipt?.id, managementUsers]);
  const [amount, setAmount] = useState(receipt ? (receipt.amountCents / 100).toFixed(2) : '');
  const [date, setDate] = useState(receipt?.transactionDate || '');
  const [description, setDescription] = useState(receipt?.description || '');
  const [userId, setUserId] = useState(receipt?.userId || '');
  const [userMenu, setUserMenu] = useState(false); const [userQuery, setUserQuery] = useState('');
  const [original, setOriginal] = useState(''); const [scan, setScan] = useState(''); const [imageKey, setImageKey] = useState('');
  const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [note, setNote] = useState('');
  async function choose(camera: boolean) {
    setError('');
    try {
      if (camera && !(await ImagePicker.requestCameraPermissionsAsync()).granted) throw new Error('Camera access is needed to photograph a receipt. You can also choose a photo.');
      const result = camera ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1, allowsEditing: false }) : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1, allowsEditing: false });
      if (result.canceled) return;
      const asset = result.assets[0]; if (!asset) return;
      setBusy(true);
      const max = 2000; const resize = asset.width >= asset.height ? { width: Math.min(max, asset.width) } : { height: Math.min(max, asset.height) };
      const processed = await ImageManipulator.manipulateAsync(asset.uri, [{ resize }], { base64: true, format: ImageManipulator.SaveFormat.JPEG, compress: 0.9 });
      if (!processed.base64) throw new Error('Could not prepare this image.');
      setOriginal(processed.base64);
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Could not open the image.'); }
    finally { setBusy(false); }
  }
  function choosePhoto() { Alert.alert('Receipt image', 'Choose an image to scan.', [{ text: 'Camera', onPress: () => { void choose(true); } }, { text: 'Photo library', onPress: () => { void choose(false); } }, { text: 'Cancel', style: 'cancel' }]); }
  async function ensureUpload() { if (imageKey) return imageKey; if (!scan) throw new Error('Scan a receipt image first.'); const key = await uploadReceiptScan(scan, token); setImageKey(key); return key; }
  async function analyze() {
    setBusy(true); setError('');
    try {
      const key = await ensureUpload();
      const { suggestion } = await receiptApi.request<{ suggestion: { amountCents: number | null; transactionDate: string | null; currency: string | null } }>('/receipts/analyze', { method: 'POST', token, timeoutMs: 45000, body: { imageKey: key, consent: true } });
      if (suggestion.currency === 'CAD' && suggestion.amountCents) setAmount((suggestion.amountCents / 100).toFixed(2));
      if (suggestion.transactionDate) setDate(suggestion.transactionDate);
      setNote(suggestion.currency && suggestion.currency !== 'CAD' ? `The receipt appears to use ${suggestion.currency}. Enter the reimbursable CAD amount manually.` : 'Review the amount and date before submitting. Uncertain values are left for you to enter.');
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Could not read the receipt. Enter the details manually.'); }
    finally { setBusy(false); }
  }
  async function save() {
    setBusy(true); setError('');
    try {
      const amountCents = parseReceiptAmount(amount);
      if (receipt) await receiptApi.request(`/receipts/${receipt.id}`, { method: 'PATCH', token, body: { amountCents, transactionDate: date || null, description, userId, expectedVersion: receipt.version, expectedUpdatedAt: receipt.updatedAt || receipt.submittedAt } });
      else { if (!config.storageConfigured) throw new Error('Receipt storage is not configured yet. Please contact an administrator.'); const key = await ensureUpload(); await receiptApi.request('/receipts', { method: 'POST', token, body: { amountCents, transactionDate: date || null, description, imageKey: key } }); }
      onSaved(); onClose();
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Could not save this receipt.'); }
    finally { setBusy(false); }
  }
  function close() {
    if (busy) return;
    const dirty = receipt ? amount !== (receipt.amountCents / 100).toFixed(2) || date !== (receipt.transactionDate || '') || description !== receipt.description || userId !== receipt.userId : !!(scan || amount || date || description);
    if (!dirty) { onClose(); return; }
    Alert.alert('Discard changes?', 'Your changes have not been saved.', [{ text: 'Keep editing', style: 'cancel' }, { text: 'Discard', style: 'destructive', onPress: onClose }]);
  }
  return <Modal visible presentationStyle="fullScreen" animationType="slide" onRequestClose={close}><SafeAreaView style={receiptStyles.screen}><KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <View style={receiptStyles.header}><Pressable accessibilityRole="button" accessibilityLabel="Back" disabled={busy} onPress={close} style={receiptStyles.icon}><VectorIcon name="back" color={colors.text} /></Pressable><Text style={receiptStyles.title}>{receipt ? 'Amend receipt' : 'Upload receipt'}</Text></View>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={receiptStyles.form}>
      {!receipt ? <>{scan ? <Image source={{ uri: scan }} resizeMode="contain" style={receiptStyles.image} /> : null}<Action label={scan ? 'Choose another image' : 'Scan receipt image'} onPress={choosePhoto} disabled={busy} />{scan ? <Action label="Adjust crop" disabled={busy} onPress={() => setOriginal(scan.replace('data:image/jpeg;base64,', ''))} /> : null}
      {!config.storageConfigured ? <Text style={receiptStyles.note}>Receipt uploads need R2 configuration before you can submit.</Text> : null}
      {config.analysisConfigured && scan ? <Action label="Read amount and date (AI)" disabled={busy} onPress={() => Alert.alert('Read receipt?', 'The cropped receipt image will be sent to the configured AI service. Review the results before submitting.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Read receipt', onPress: () => { void analyze(); } }])} /> : <Text style={receiptStyles.note}>Enter the details below. Automatic reading is not configured.</Text>}</> : null}
      <Text style={receiptStyles.label}>Amount (CAD)</Text><TextInput accessibilityLabel="Receipt amount in Canadian dollars" editable={!busy} keyboardType="decimal-pad" value={amount} onChangeText={setAmount} placeholder="0.00" placeholderTextColor={colors.muted} style={receiptStyles.input} />
      <View pointerEvents={busy ? 'none' : 'auto'}><MaterialDateField label="Transaction date (optional)" value={date} onChange={setDate} /></View>{date ? <Action label="Clear transaction date" onPress={() => setDate('')} disabled={busy} /> : null}
      <Text style={receiptStyles.label}>Description</Text><TextInput accessibilityLabel="Receipt description" editable={!busy} multiline maxLength={2000} value={description} onChangeText={setDescription} placeholder="What was this expense for?" placeholderTextColor={colors.muted} style={[receiptStyles.input, { minHeight: 90, textAlignVertical: 'top', paddingVertical: 10 }]} />
      {receipt ? <><Text style={receiptStyles.label}>Submitted for</Text><Action disabled={busy} label={directory.find((user) => user.id === userId)?.displayName || userId} onPress={() => setUserMenu(true)} /></> : null}
      {note ? <Text style={receiptStyles.note}>{note}</Text> : null}{error ? <Text accessibilityRole="alert" style={receiptStyles.error}>{error}</Text> : null}
    </ScrollView>
    <Pressable accessibilityRole="button" accessibilityLabel={receipt ? 'Save receipt changes' : 'Submit receipt'} disabled={busy} onPress={() => { void save(); }} style={receiptStyles.fab}>{busy ? <ActivityIndicator color={colors.accentInk} /> : <VectorIcon name="save" color={colors.accentInk} size={23} />}</Pressable>
    {original ? <ReceiptScanner base64={original} onCancel={() => setOriginal('')} onScan={(image) => { setScan(image); setImageKey(''); setOriginal(''); setNote(''); }} /> : null}
    <Modal visible={userMenu} transparent animationType="fade" onRequestClose={() => setUserMenu(false)}><View style={receiptStyles.backdrop}><View style={receiptStyles.dialog}><Text style={receiptStyles.title}>Assign to user</Text><TextInput placeholder="Search users" placeholderTextColor={colors.muted} style={receiptStyles.input} value={userQuery} onChangeText={setUserQuery} /><ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: 330 }}>{directory.filter((user) => `${user.displayName} ${user.username}`.toLowerCase().includes(userQuery.toLowerCase())).map((user) => <Action key={user.id} label={`${user.displayName} (@${user.username})`} onPress={() => { setUserId(user.id); setUserMenu(false); }} />)}</ScrollView><Action label="Cancel" onPress={() => setUserMenu(false)} /></View></View></Modal>
  </KeyboardAvoidingView></SafeAreaView></Modal>;
}
export function Action({ label, onPress, disabled = false, danger = false }: { label: string; onPress: () => void; disabled?: boolean; danger?: boolean }) { return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[receiptStyles.action, disabled && { opacity: 0.5 }]}><Text style={{ color: danger ? colors.danger : colors.accent, fontWeight: '600' }}>{label}</Text></Pressable>; }
export const receiptStyles = StyleSheet.create({ screen: { flex: 1, backgroundColor: colors.background }, header: { height: 52, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.panel, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line }, icon: { height: 48, width: 48, alignItems: 'center', justifyContent: 'center' }, title: { color: colors.text, fontSize: 18, fontWeight: '600', flexShrink: 1 }, form: { padding: 12, paddingBottom: 100 }, label: { color: colors.muted, fontSize: 12, marginBottom: 6, marginTop: 10 }, input: { minHeight: 46, borderWidth: 1, borderColor: colors.line, borderRadius: 5, paddingHorizontal: 10, color: colors.text, backgroundColor: colors.panel, marginBottom: 12 }, image: { width: '100%', height: 300, backgroundColor: colors.panelAlt }, note: { color: colors.muted, fontSize: 13, lineHeight: 19, marginVertical: 8 }, error: { color: colors.danger, marginVertical: 8, fontSize: 13 }, action: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 10, marginVertical: 3, backgroundColor: colors.panelAlt, borderRadius: 4 }, fab: { position: 'absolute', right: 20, bottom: 20, width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent, elevation: 6 }, backdrop: { flex: 1, backgroundColor: '#0009', padding: 20, justifyContent: 'center' }, dialog: { padding: 14, backgroundColor: colors.panel, borderRadius: 6, gap: 8 } });
