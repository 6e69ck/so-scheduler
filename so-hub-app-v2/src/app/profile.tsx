import { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { Screen } from '../components/ui';
import { colors } from '../components/theme';
import { useHub } from '../lib/hub-context';
import { MaterialDateField } from '../components/material-date-time-picker';

export default function ProfileScreen() {
  const { currentUser, logout, updateProfile } = useHub();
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

  useEffect(() => {
    setDisplayName(currentUser.displayName); setFullName(currentUser.fullName); setDescription(currentUser.description || '');
    setBirthdate(currentUser.birthdate || ''); setGender(currentUser.gender || ''); setPhone(currentUser.phone || ''); setPfp(currentUser.pfp || '');
  }, [currentUser]);

  function reset() {
    setDisplayName(currentUser.displayName); setFullName(currentUser.fullName); setDescription(currentUser.description || '');
    setBirthdate(currentUser.birthdate || ''); setGender(currentUser.gender || ''); setPhone(currentUser.phone || ''); setPfp(currentUser.pfp || '');
    setError('');
  }
  async function choosePhoto() {
    setError('');
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) { setError('Allow photo library access to choose a profile picture.'); return; }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.9 });
    if (result.canceled || !result.assets[0]) return;
    setBusy(true);
    try {
      const image = await ImageManipulator.manipulateAsync(result.assets[0].uri, [{ resize: { width: 512, height: 512 } }], { compress: 0.72, format: ImageManipulator.SaveFormat.JPEG, base64: true });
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

  return <Screen>
    <View style={styles.heading}><Text style={styles.headingTitle}>Profile</Text><Pressable accessibilityRole="button" onPress={() => { if (editing) reset(); setEditing((value) => !value); }}><Text style={styles.edit}>{editing ? 'Cancel' : 'Edit'}</Text></Pressable></View>
    {editing ? <>
      <View style={styles.photoRow}>{pfp ? <Image source={{ uri: pfp }} style={styles.avatar} /> : <View style={[styles.avatar, styles.placeholder]}><Text style={styles.initial}>{displayName.slice(0, 1).toUpperCase()}</Text></View>}<View style={styles.photoActions}><Pressable accessibilityRole="button" disabled={busy} onPress={() => { void choosePhoto(); }} style={styles.secondaryButton}><Text style={styles.buttonText}>{busy ? 'Preparing photo…' : 'Choose profile picture'}</Text></Pressable>{pfp ? <Pressable accessibilityRole="button" onPress={() => setPfp('')}><Text style={styles.removePhoto}>Remove photo</Text></Pressable> : null}</View></View>
      <Field label="Display name" value={displayName} onChangeText={setDisplayName} />
      <Field label="Full name" value={fullName} onChangeText={setFullName} />
      <Field label="Description" value={description} onChangeText={setDescription} multiline />
      <MaterialDateField label="Birthdate" value={birthdate || ''} onChange={setBirthdate} />
      <Field label="Gender" value={gender} onChangeText={setGender} />
      <Field label="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
      <ReadOnly label="Email" value={currentUser.email || ''} />
      <ReadOnly label="Member ID" value={currentUser.id} />
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      <Pressable accessibilityRole="button" disabled={busy} onPress={() => { void save(); }} style={[styles.primaryButton, busy && styles.disabled]}><Text style={styles.primaryButtonText}>{busy ? 'Saving…' : 'Save profile'}</Text></Pressable>
    </> : <>
      <View style={styles.identity}>{currentUser.pfp ? <Image source={{ uri: currentUser.pfp }} style={styles.avatar} /> : <View style={[styles.avatar, styles.placeholder]}><Text style={styles.initial}>{currentUser.displayName.slice(0, 1).toUpperCase()}</Text></View>}<View><Text style={styles.name}>{currentUser.displayName}</Text><Text style={styles.secondary}>{currentUser.fullName}</Text></View></View>
      {currentUser.description ? <Text style={styles.description}>{currentUser.description}</Text> : null}
      <ReadOnly label="Member ID" value={currentUser.id} /><ReadOnly label="Role" value={currentUser.role === 'admin' ? 'Admin' : 'Member'} />
      {currentUser.email ? <ReadOnly label="Email" value={currentUser.email} /> : null}
      {currentUser.gender ? <ReadOnly label="Gender" value={currentUser.gender} /> : null}
      {currentUser.birthdate ? <ReadOnly label="Date of birth" value={currentUser.birthdate} /> : null}
      {currentUser.phone ? <ReadOnly label="Phone" value={currentUser.phone} /> : null}
    </>}
    <View style={styles.actions}><Pressable accessibilityRole="button" onPress={logout} style={styles.signOutButton}><Text style={styles.signOutText}>Sign Out</Text></Pressable></View>
  </Screen>;
}

function Field({ label, ...props }: { label: string; value: string; onChangeText: (value: string) => void; multiline?: boolean; keyboardType?: 'phone-pad' }) {
  return <View style={styles.field}><Text style={styles.label}>{label}</Text><TextInput {...props} placeholderTextColor={colors.muted} style={[styles.input, props.multiline && styles.multiline]} textAlignVertical={props.multiline ? 'top' : 'center'} /></View>;
}
function ReadOnly({ label, value }: { label: string; value: string }) {
  return <View style={styles.readOnlyRow}><Text style={styles.secondary}>{label}</Text><Text selectable style={styles.value}>{value}</Text></View>;
}

const styles = StyleSheet.create({
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8 }, headingTitle: { color: colors.text, fontSize: 18, fontWeight: '600' }, edit: { color: colors.accent, fontSize: 14, fontWeight: '600', padding: 8 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 }, avatar: { width: 68, height: 68, borderRadius: 34 }, placeholder: { backgroundColor: colors.panelAlt, alignItems: 'center', justifyContent: 'center' }, initial: { color: colors.accent, fontSize: 24 }, name: { color: colors.text, fontSize: 18, fontWeight: '600' }, secondary: { color: colors.muted, fontSize: 13 }, description: { color: colors.text, fontSize: 14, marginBottom: 12 },
  photoRow: { flexDirection: 'row', alignItems: 'center', gap: 14, marginVertical: 12 }, photoActions: { flex: 1, alignItems: 'flex-start', gap: 7 }, secondaryButton: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 13, backgroundColor: colors.panelAlt, borderRadius: 5 }, buttonText: { color: colors.accent, fontSize: 13, fontWeight: '600' }, removePhoto: { color: colors.danger, fontSize: 12 }, field: { marginBottom: 11 }, label: { color: colors.muted, fontSize: 12, marginBottom: 5 }, input: { minHeight: 44, borderWidth: 1, borderColor: colors.line, borderRadius: 5, backgroundColor: colors.panel, color: colors.text, paddingHorizontal: 10, fontSize: 14 }, multiline: { minHeight: 88, paddingTop: 10 },
  readOnlyRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line }, value: { color: colors.text, fontSize: 14, flexShrink: 1 }, error: { color: colors.danger, fontSize: 13, lineHeight: 19, marginVertical: 9 }, primaryButton: { minHeight: 48, backgroundColor: colors.accent, borderRadius: 5, alignItems: 'center', justifyContent: 'center', marginTop: 12 }, primaryButtonText: { color: colors.accentInk, fontSize: 14, fontWeight: '700' }, disabled: { opacity: 0.5 }, actions: { marginTop: 24, marginBottom: 20 }, signOutButton: { backgroundColor: colors.panelAlt, borderWidth: 1, borderColor: colors.danger, borderRadius: 5, minHeight: 46, alignItems: 'center', justifyContent: 'center' }, signOutText: { color: colors.danger, fontWeight: '600', fontSize: 14 },
});
