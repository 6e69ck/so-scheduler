import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Screen } from '../components/ui';
import { colors } from '../components/theme';
import { useHub } from '../lib/hub-context';

export default function ProfileScreen() {
  const { currentUser, logout, isAuthenticated, promptAuth } = useHub();
  const isUserLoggedIn = isAuthenticated || Boolean(currentUser?.email);

  return <Screen>
    <View style={styles.identity}>
      {currentUser.pfp ? <Image source={{ uri: currentUser.pfp }} style={styles.avatar} /> : <View style={[styles.avatar, styles.placeholder]}><Text style={styles.initial}>{currentUser.displayName.slice(0, 1).toUpperCase()}</Text></View>}
      <View><Text style={styles.name}>{currentUser.displayName}</Text><Text style={styles.secondary}>{currentUser.fullName}</Text></View>
    </View>
    {currentUser.description ? <Text style={styles.description}>{currentUser.description}</Text> : null}
    <View style={styles.row}><Text style={styles.secondary}>Member ID</Text><Text style={styles.value}>{currentUser.id}</Text></View>
    <View style={styles.row}><Text style={styles.secondary}>Role</Text><Text style={styles.value}>{currentUser.role === 'admin' ? 'Admin' : 'Member'}</Text></View>
    {currentUser.email ? <View style={styles.row}><Text style={styles.secondary}>Email</Text><Text style={styles.value}>{currentUser.email}</Text></View> : null}
    {currentUser.gender ? <View style={styles.row}><Text style={styles.secondary}>Gender</Text><Text style={styles.value}>{currentUser.gender}</Text></View> : null}
    {currentUser.birthdate ? <View style={styles.row}><Text style={styles.secondary}>Date of Birth</Text><Text style={styles.value}>{currentUser.birthdate}</Text></View> : null}

    <View style={styles.actions}>
      {isUserLoggedIn ? (
        <Pressable accessibilityRole="button" onPress={logout} style={styles.signOutButton}>
          <Text style={styles.signOutText}>Sign Out</Text>
        </Pressable>
      ) : (
        <Pressable accessibilityRole="button" onPress={promptAuth} style={styles.signInButton}>
          <Text style={styles.signInText}>Sign In / Register</Text>
        </Pressable>
      )}
    </View>
  </Screen>;
}

const styles = StyleSheet.create({
  identity: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  avatar: { width: 56, height: 56, borderRadius: 28 },
  placeholder: { backgroundColor: colors.panelAlt, alignItems: 'center', justifyContent: 'center' },
  initial: { color: colors.accent, fontSize: 24 },
  name: { color: colors.text, fontSize: 18, fontWeight: '600' },
  secondary: { color: colors.muted, fontSize: 14 },
  description: { color: colors.text, fontSize: 14, marginBottom: 12 },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  value: { color: colors.text, fontSize: 14 },
  actions: { marginTop: 24 },
  signOutButton: {
    backgroundColor: colors.panelAlt,
    borderWidth: 1,
    borderColor: colors.danger,
    borderRadius: 6,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  signOutText: {
    color: colors.danger,
    fontWeight: '600',
    fontSize: 14,
  },
  signInButton: {
    backgroundColor: colors.accent,
    borderRadius: 6,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  signInText: {
    color: colors.accentInk,
    fontWeight: '700',
    fontSize: 14,
  },
});
