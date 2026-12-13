import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { router, useNavigation, usePreventRemove, type Href } from 'expo-router';
import { colors } from '../components/theme';
import { useHub } from '../lib/hub-context';
import { MaterialDateField } from '../components/material-date-time-picker';
import { VectorIcon } from '../components/vector-icon';
import { GenderPicker, formatGender } from '../components/gender-picker';

export default function ProfileScreen() {
  const { currentUser, logout, updateProfile } = useHub();
  const navigation = useNavigation();
  const [editing, setEditing] = useState(false);
  const [displayName, setDisplayName] = useState(currentUser.displayName);
  const [fullName, setFullName] = useState(currentUser.fullName);
  const [description, setDescription] = useState(currentUser.description || '');
  const [birthdate, setBirthdate] = useState(currentUser.birthdate || '');
  const [gender, setGender] = useState(currentUser.gender || '');
  const [phone, setPhone] = useState(currentUser.phone || '');
  const [pfp, setPfp] = useState(currentUser.pfp || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const original = useMemo(() => ({ displayName: currentUser.displayName, fullName: currentUser.fullName, description: currentUser.description || '', birthdate: currentUser.birthdate || '', gender: currentUser.gender || '', phone: currentUser.phone || '', pfp: currentUser.pfp || '' }), [currentUser]);
  const dirty = editing && (displayName !== original.displayName || fullName !== original.fullName || description !== original.description || birthdate !== original.birthdate || gender !== original.gender || phone !== original.phone || pfp !== original.pfp);

  useEffect(() => {
    setDisplayName(currentUser.displayName); setFullName(currentUser.fullName); setDescription(currentUser.description || '');
    setBirthdate(currentUser.birthdate || ''); setGender(currentUser.gender || ''); setPhone(currentUser.phone || ''); setPfp(currentUser.pfp || '');
  }, [currentUser]);

  const reset = useCallback(() => {
    setDisplayName(currentUser.displayName); setFullName(currentUser.fullName); setDescription(currentUser.description || '');
    setBirthdate(currentUser.birthdate || ''); setGender(currentUser.gender || ''); setPhone(currentUser.phone || ''); setPfp(currentUser.pfp || '');
    setError('');
  }, [currentUser]);
  usePreventRemove(dirty || busy, ({ data }) => {
    if (busy) {
      Alert.alert('Profile update in progress', 'Wait for the current profile update to finish before leaving this page.', [{ text: 'OK' }]);
      return;
    }
    Alert.alert('Discard changes?', 'Your profile changes haven’t been saved.', [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: () => { reset(); setEditing(false); navigation.dispatch(data.action); } },
    ]);
  });
  async function choosePhoto() {
    setError('');
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) { setError('Allow photo library access to choose a profile picture.'); return; }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: false, quality: 0.9 });
    if (result.canceled || !result.assets[0]) return;
    setBusy(true);
    try {
      const asset = result.assets[0];
      const side = Math.min(asset.width, asset.height);
      const image = await ImageManipulator.manipulateAsync(asset.uri, [{ crop: { originX: Math.floor((asset.width - side) / 2), originY: Math.floor((asset.height - side) / 2), width: side, height: side } }, { resize: { width: 512, height: 512 } }], { compress: 0.72, format: ImageManipulator.SaveFormat.JPEG, base64: true });
      if (!image.base64 || image.base64.length > 850_000) throw new Error('This image is still too large. Choose a smaller photo.');
      setPfp(`data:image/jpeg;base64,${image.base64}`);
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Could not process this photo.'); }
    finally { setBusy(false); }
  }
  async function save() {
    setBusy(true); setError('');
    try {
      await updateProfile({ displayName: displayName.trim(), fullName: fullName.trim(), description: description.trim(), birthdate: birthdate || null, gender: gender.trim() || null, phone: phone.trim() || null, pfp: pfp || null });
      setEditing(false);
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Could not update profile.'); }
    finally { setBusy(false); }
  }
  function signOut() {
    if (!dirty) { void logout(); return; }
    Alert.alert('Discard changes and sign out?', 'Your profile changes haven’t been saved.', [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard and sign out', style: 'destructive', onPress: () => { reset(); setEditing(false); void logout(); } },
    ]);
  }

  return <View style={styles.screen}><ScrollView contentInsetAdjustmentBehavior="never" contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
    <View style={styles.heading}><Text style={styles.headingTitle}>Profile</Text><Pressable accessibilityRole="button" disabled={busy} onPress={() => { if (editing && dirty) { Alert.alert('Discard changes?', 'Your profile changes haven’t been saved.', [{ text: 'Keep editing', style: 'cancel' }, { text: 'Discard', style: 'destructive', onPress: () => { reset(); setEditing(false); } }]); return; } if (editing) reset(); setEditing((value) => !value); }}><Text style={[styles.edit, busy && styles.disabled]}>{editing ? 'Cancel' : 'Edit'}</Text></Pressable></View>
    {editing ? <>
      <View style={styles.photoRow}>{pfp ? <Image source={{ uri: pfp }} style={styles.avatar} /> : <View style={[styles.avatar, styles.placeholder]}><Text style={styles.initial}>{displayName.slice(0, 1).toUpperCase()}</Text></View>}<View style={styles.photoActions}><Pressable accessibilityRole="button" disabled={busy} onPress={() => { void choosePhoto(); }} style={styles.secondaryButton}><Text style={styles.buttonText}>{busy ? 'Preparing photo…' : 'Choose profile picture'}</Text></Pressable>{pfp ? <Pressable accessibilityRole="button" onPress={() => setPfp('')}><Text style={styles.removePhoto}>Remove photo</Text></Pressable> : null}</View></View>
      <Field label="Display name" value={displayName} onChangeText={setDisplayName} />
      <Field label="Full name" value={fullName} onChangeText={setFullName} />
      <Field label="Description" value={description} onChangeText={setDescription} multiline />
      <MaterialDateField label="Birthdate" value={birthdate || ''} onChange={setBirthdate} />
      <GenderPicker label="Gender" value={gender} onChange={setGender} />
      <Field label="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
      <ReadOnly label="Email" value={currentUser.email || ''} />
      <ReadOnly label="Member ID" value={currentUser.id} />
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      <View style={styles.formBottomSpace} />
    </> : <>
      <View style={styles.identity}>{currentUser.pfp ? <Image source={{ uri: currentUser.pfp }} style={styles.avatar} /> : <View style={[styles.avatar, styles.placeholder]}><Text style={styles.initial}>{currentUser.displayName.slice(0, 1).toUpperCase()}</Text></View>}<View><Text style={styles.name}>{currentUser.displayName}</Text><Text style={styles.secondary}>{currentUser.fullName}</Text></View></View>
      {currentUser.description ? <Text style={styles.description}>{currentUser.description}</Text> : null}
      <ReadOnly label="Member ID" value={currentUser.id} /><ReadOnly label="Role" value={currentUser.role === 'admin' ? 'Admin' : 'Member'} />
      {currentUser.email ? <ReadOnly label="Email" value={currentUser.email} /> : null}
      {currentUser.gender ? <ReadOnly label="Gender" value={formatGender(currentUser.gender)} /> : null}
      {currentUser.birthdate ? <ReadOnly label="Date of birth" value={currentUser.birthdate} /> : null}
      {currentUser.phone ? <ReadOnly label="Phone" value={currentUser.phone} /> : null}
    </>}
    {!editing && currentUser.role === 'admin' ? (
      <Pressable accessibilityRole="button" onPress={() => router.push('/settings' as Href)} style={styles.settingsCard}>
        <View style={styles.settingsIcon}><VectorIcon name="settings" color={colors.accent} size={20} /></View>
        <View style={styles.settingsText}>
          <Text style={styles.settingsTitle}>Hub Settings</Text>
          <Text style={styles.secondary}>AI & MCP Connectors (OAuth 2.1 & Tokens)</Text>
        </View>
        <VectorIcon name="next" color={colors.muted} size={18} />
      </Pressable>
    ) : null}
    <View style={styles.actions}><Pressable accessibilityRole="button" disabled={busy} onPress={signOut} style={[styles.signOutButton, busy && styles.disabled]}><Text style={styles.signOutText}>Sign Out</Text></Pressable></View>
  </ScrollView>{editing ? <Pressable accessibilityRole="button" accessibilityLabel="Save profile" disabled={busy || !dirty} onPress={() => { void save(); }} style={[styles.saveFab, (!dirty || busy) && styles.disabled]}>{busy ? <ActivityIndicator color={colors.accentInk} /> : <VectorIcon name="save" color={colors.accentInk} size={22} />}</Pressable> : null}</View>;
}

function Field({ label, ...props }: { label: string; value: string; onChangeText: (value: string) => void; multiline?: boolean; keyboardType?: 'phone-pad' }) {
  return <View style={styles.field}><Text style={styles.label}>{label}</Text><TextInput {...props} placeholderTextColor={colors.muted} style={[styles.input, props.multiline && styles.multiline]} textAlignVertical={props.multiline ? 'top' : 'center'} /></View>;
}
function ReadOnly({ label, value }: { label: string; value: string }) {
  return <View style={styles.readOnlyRow}><Text style={styles.secondary}>{label}</Text><Text selectable style={styles.value}>{value}</Text></View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background }, content: { padding: 12, paddingBottom: 100 }, heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8 }, headingTitle: { color: colors.text, fontSize: 18, fontWeight: '600' }, edit: { color: colors.accent, fontSize: 14, fontWeight: '600', padding: 8 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 }, avatar: { width: 68, height: 68, borderRadius: 34 }, placeholder: { backgroundColor: colors.panelAlt, alignItems: 'center', justifyContent: 'center' }, initial: { color: colors.accent, fontSize: 24 }, name: { color: colors.text, fontSize: 18, fontWeight: '600' }, secondary: { color: colors.muted, fontSize: 13 }, description: { color: colors.text, fontSize: 14, marginBottom: 12 },
  photoRow: { flexDirection: 'row', alignItems: 'center', gap: 14, marginVertical: 12 }, photoActions: { flex: 1, alignItems: 'flex-start', gap: 7 }, secondaryButton: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 13, backgroundColor: colors.panelAlt, borderRadius: 5 }, buttonText: { color: colors.accent, fontSize: 13, fontWeight: '600' }, removePhoto: { color: colors.danger, fontSize: 12 }, field: { marginBottom: 11 }, label: { color: colors.muted, fontSize: 12, marginBottom: 5 }, input: { minHeight: 44, borderWidth: 1, borderColor: colors.line, borderRadius: 5, backgroundColor: colors.panel, color: colors.text, paddingHorizontal: 10, fontSize: 14 }, multiline: { minHeight: 88, paddingTop: 10 },
  readOnlyRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line }, value: { color: colors.text, fontSize: 14, flexShrink: 1 }, settingsCard: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 18, padding: 12, borderRadius: 5, backgroundColor: colors.panel, borderWidth: 1, borderColor: colors.line }, settingsIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.panelAlt, alignItems: 'center', justifyContent: 'center' }, settingsText: { flex: 1 }, settingsTitle: { color: colors.text, fontSize: 15, fontWeight: '600' }, error: { color: colors.danger, fontSize: 13, lineHeight: 19, marginVertical: 9 }, disabled: { opacity: 0.5 }, formBottomSpace: { height: 76 }, saveFab: { position: 'absolute', right: 20, bottom: 22, width: 56, height: 56, borderRadius: 28, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', elevation: 7, shadowColor: '#000', shadowOpacity: 0.28, shadowRadius: 5, shadowOffset: { width: 0, height: 3 } }, actions: { marginTop: 24, marginBottom: 20 }, signOutButton: { backgroundColor: colors.panelAlt, borderWidth: 1, borderColor: colors.danger, borderRadius: 5, minHeight: 46, alignItems: 'center', justifyContent: 'center' }, signOutText: { color: colors.danger, fontWeight: '600', fontSize: 14 },
});
