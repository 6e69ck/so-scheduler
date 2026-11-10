import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect, type Href } from 'expo-router';
import { Screen } from '../../components/ui';
import { colors } from '../../components/theme';
import { useHub } from '../../lib/hub-context';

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

      return <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={`Open notification: ${item.title}`} onPress={() => { void markNotificationRead(item.id).catch(() => {}); if (item.postId) router.push(`/post/${item.postId}` as Href); }} style={[styles.cell, cellAccentStyle]}>
        <View style={styles.meta}>
          <Text style={[styles.type, typeStyle]}>
            {isHigh ? 'High Priority' : item.type === 'event' ? 'Event' : 'Info'}
          </Text>
          <Text style={styles.date}>{new Date(item.createdAt).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' })}</Text>
        </View>
        <Text style={styles.title}>{item.title}</Text>
        <Text style={styles.body}>{item.body}</Text>
        {!item.readAt ? <Text style={[styles.unread, isHigh ? styles.typeHighPriority : isEvent ? styles.typeEvent : styles.unreadNormal]}>Unread</Text> : null}
      </Pressable>;
    })}
    {!sorted.length ? <Text style={styles.body}>No notifications.</Text> : null}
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
  unread: { fontSize: 12, marginTop: 6, fontWeight: '500' },
  unreadNormal: { color: colors.muted },
});
