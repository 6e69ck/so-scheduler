import { ActivityIndicator, Image, StyleSheet, Text, View } from 'react-native';
import { useEffect, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { Screen } from '../../components/ui';
import { colors } from '../../components/theme';
import { useHub } from '../../lib/hub-context';

export default function MemberProfileScreen() {
  const { id, name, username, isRegistered } = useLocalSearchParams<{ id: string; name?: string; username?: string; isRegistered?: string }>();
  const { users, memberProfile } = useHub();
  const memberId = Array.isArray(id) ? id[0] : id;
  const fallbackName = Array.isArray(name) ? name[0] : name;
  const fallbackUsername = Array.isArray(username) ? username[0] : username;
  const registeredParam = Array.isArray(isRegistered) ? isRegistered[0] : isRegistered;
  const member = users.find((user) => user.id === memberId);
  const isRegisteredMember = member ? true : registeredParam !== 'false';
  const [profile, setProfile] = useState<Awaited<ReturnType<typeof memberProfile>> | null>(null);
  const [profileError, setProfileError] = useState('');
  useEffect(() => {
    if (!isRegisteredMember || !memberId) return;
    let current = true;
    void memberProfile(memberId).then((result) => { if (current) setProfile(result); }).catch((caught) => { if (current) setProfileError(caught instanceof Error ? caught.message : 'Could not load profile.'); });
    return () => { current = false; };
  }, [isRegisteredMember, memberId, memberProfile]);
  const displayName = profile?.displayName || member?.displayName || fallbackName || 'N/A';

  return <Screen>
    <View style={styles.identity}>
      {profile?.pfp ? <Image source={{ uri: profile.pfp }} style={styles.avatar} /> : <View style={[styles.avatar, styles.avatarFallback]}><Text style={styles.initial}>{displayName.slice(0, 1).toUpperCase()}</Text></View>}
      <View style={styles.identityText}><Text style={styles.name}>{displayName}</Text>{(profile?.username || member?.username || fallbackUsername) ? <Text style={styles.username}>@{profile?.username || member?.username || fallbackUsername}</Text> : null}</View>
    </View>
    {isRegisteredMember ? <View style={styles.profileFields}>{profileError ? <Text accessibilityRole="alert" style={styles.note}>{profileError}</Text> : null}{profile?.description ? <ProfileField label="About" value={profile.description} /> : null}<ProfileField label="Username" value={profile?.username || member?.username || fallbackUsername ? `@${profile?.username || member?.username || fallbackUsername}` : 'N/A'} /><ProfileField label="Member ID" value={profile?.id || member?.id || 'N/A'} />{!profile && !profileError ? <ActivityIndicator style={styles.loading} color={colors.accent} /> : null}</View> : <View style={styles.profileFields}><ProfileField label="Profile" value="N/A" /><Text style={styles.note}>This RSVP entry does not match a Hub user account.</Text></View>}
  </Screen>;
}

function ProfileField({ label, value }: { label: string; value: string }) {
  return <View style={styles.field}><Text style={styles.label}>{label}</Text><Text selectable style={styles.value}>{value}</Text></View>;
}

const styles = StyleSheet.create({
  identity: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  avatar: { width: 68, height: 68, borderRadius: 34 },
  avatarFallback: { backgroundColor: colors.panelAlt, alignItems: 'center', justifyContent: 'center' },
  initial: { color: colors.accent, fontSize: 24 },
  identityText: { flex: 1 },
  name: { color: colors.text, fontSize: 18, fontWeight: '600' },
  username: { color: colors.muted, fontSize: 13, marginTop: 4 },
  profileFields: { marginTop: 8 },
  field: { paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  label: { color: colors.muted, fontSize: 12, marginBottom: 4 },
  value: { color: colors.text, fontSize: 14 },
  note: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 10 },
  loading: { alignSelf: 'flex-start', marginTop: 10 },
});
