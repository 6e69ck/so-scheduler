import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect, type Href } from 'expo-router';
import { Screen } from '../../components/ui';
import { colors } from '../../components/theme';
import { useHub } from '../../lib/hub-context';
import Svg, { Circle, Path } from 'react-native-svg';

export default function NotificationsScreen() {
  const { notifications, refresh, markNotificationRead } = useHub();
  const [refreshing, setRefreshing] = useState(false);
  const refreshNotifications = useCallback(async () => { setRefreshing(true); try { await refresh(); } finally { setRefreshing(false); } }, [refresh]);
  useFocusEffect(useCallback(() => { void refreshNotifications().catch(() => {}); }, [refreshNotifications]));
  const sorted = notifications.slice().sort((a, b) => Number(b.priority === 'high') - Number(a.priority === 'high') || b.createdAt.localeCompare(a.createdAt));
  return <Screen refreshing={refreshing} onRefresh={() => { void refreshNotifications(); }}>
    {sorted.map((item) => {
      const isHigh = item.priority === 'high';
      const isEvent = !isHigh && item.type === 'event';
      const cellAccentStyle = isHigh ? styles.cellHighPriority : isEvent ? styles.cellEvent : null;
      const typeStyle = isHigh ? styles.typeHighPriority : isEvent ? styles.typeEvent : styles.typeNormal;

      return <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={`Open notification: ${item.title}`} onPress={() => { void markNotificationRead(item.id).catch(() => {}); if (item.eventId) router.push(`/event/${item.eventId}` as Href); else if (item.postId) router.push(`/post/${item.postId}` as Href); }} style={[styles.cell, cellAccentStyle]}>
        <View style={styles.meta}>
          <Text style={[styles.type, typeStyle]}>
            {isHigh ? (item.eventId ? 'Show Reminder' : 'High Priority') : item.type === 'event' ? 'Event' : 'Info'}
          </Text>
          <Text style={styles.date}>{new Date(item.createdAt).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' })}</Text>
        </View>
        <Text style={styles.title}>{item.title}</Text>
        <Text style={styles.body}>{item.body}</Text>
        {!item.readAt ? <Text style={[styles.unread, isHigh ? styles.typeHighPriority : isEvent ? styles.typeEvent : styles.unreadNormal]}>Unread</Text> : null}
      </Pressable>;
    })}
    {!sorted.length ? <View style={styles.emptyState}>
      <Svg width={124} height={124} viewBox="0 0 124 124" accessibilityElementsHidden>
        <Path d="M62 18c-17 0-30 14-30 33v12c0 8-4 14-10 19h80c-6-5-10-11-10-19V51c0-19-13-33-30-33Z" fill={colors.panelAlt} stroke={colors.accent} strokeWidth={3} strokeLinejoin="round" />
        <Path d="M39 73c5 11 13 17 23 17s18-6 23-17" fill="none" stroke={colors.accent} strokeWidth={3} strokeLinecap="round" />
        <Circle cx={51} cy={52} r={9} fill={colors.background} stroke={colors.accent} strokeWidth={3} />
        <Circle cx={73} cy={52} r={9} fill={colors.background} stroke={colors.accent} strokeWidth={3} />
        <Circle cx={51} cy={52} r={3} fill={colors.accent} /><Circle cx={73} cy={52} r={3} fill={colors.accent} />
        <Path d="m57 63 5-5 5 5-5 4-5-4Z" fill={colors.danger} />
        <Circle cx={91} cy={91} r={17} fill={colors.background} stroke={colors.accent} strokeWidth={4} />
        <Path d="m103 103 11 11" stroke={colors.accent} strokeWidth={5} strokeLinecap="round" />
      </Svg>
      <Text style={styles.emptyTitle}>Nothing to see here</Text>
      <Text style={styles.emptyCopy}>Our owl can’t find any notifications right now.</Text>
    </View> : null}
  </Screen>;
}

const styles = StyleSheet.create({
  cell: { backgroundColor: colors.panel, borderColor: colors.line, borderWidth: StyleSheet.hairlineWidth, borderRadius: 6, padding: 12, marginBottom: 8 },
  cellHighPriority: { borderLeftColor: colors.danger, borderLeftWidth: 3 },
  cellEvent: { borderLeftColor: colors.accent, borderLeftWidth: 3 },
  meta: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, marginBottom: 6 },
  type: { fontSize: 12, fontWeight: '600', flexShrink: 1 },
  typeHighPriority: { color: colors.danger },
  typeEvent: { color: colors.accent },
  typeNormal: { color: colors.muted, fontWeight: '400' },
  date: { color: colors.muted, fontSize: 12 },
  title: { color: colors.text, fontSize: 15, fontWeight: '600' },
  body: { color: colors.muted, fontSize: 14, lineHeight: 20, marginTop: 4 },
  emptyState: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20, paddingVertical: 52, minHeight: 300 },
  emptyTitle: { color: colors.text, fontSize: 17, fontWeight: '600', marginTop: 12 },
  emptyCopy: { color: colors.muted, fontSize: 14, textAlign: 'center', lineHeight: 20, marginTop: 5 },
  unread: { fontSize: 12, marginTop: 6, fontWeight: '500' },
  unreadNormal: { color: colors.muted },
});
