import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useHub } from '../lib/hub-context';
import { colors } from './theme';
import { VectorIcon } from './vector-icon';

export function TopBar({ title, profile = false, back = false, history, onBack }: { title: string; profile?: boolean; back?: boolean; onBack?: () => void; history?: { active: boolean; onToggle: () => void } }) {
  const { currentUser } = useHub();
  return <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeArea}>
    <View style={styles.bar}>
      {back ? <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={onBack || (() => router.back())} style={styles.back}><VectorIcon name="back" color={colors.accent} size={18} /></Pressable> : null}
      <Text accessibilityRole="header" style={styles.title}>{title}</Text>
      {history ? <Pressable accessibilityRole="button" accessibilityLabel={history.active ? 'Show upcoming shows and calendar' : 'Show past shows'} accessibilityState={{ selected: history.active }} onPress={history.onToggle} hitSlop={2} style={[styles.history, history.active && styles.historyActive]}><VectorIcon name="eye" color={history.active ? colors.accentInk : colors.accent} size={21} /></Pressable> : null}
      {profile ? <Pressable accessibilityRole="button" accessibilityLabel="Open your profile" onPress={() => router.push('/profile' as Href)} style={styles.profile}>
        {currentUser.pfp ? <Image source={{ uri: currentUser.pfp }} style={styles.avatar} /> : <View style={[styles.avatar, styles.placeholder]}><Text style={styles.initial}>{currentUser.displayName.slice(0, 1).toUpperCase()}</Text></View>}
      </Pressable> : null}
    </View>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safeArea: { backgroundColor: colors.panel },
  bar: { minHeight: 52, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  title: { color: colors.text, fontSize: 19, fontWeight: '600', flex: 1 },
  history: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.panelAlt },
  historyActive: { backgroundColor: colors.accent },
  profile: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  avatar: { width: 32, height: 32, borderRadius: 16 },
  placeholder: { backgroundColor: colors.panelAlt, alignItems: 'center', justifyContent: 'center' },
  initial: { color: colors.accent, fontSize: 16, fontWeight: '600' },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginLeft: -10, marginRight: 2 },
});
