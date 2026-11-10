import React from 'react';
import { UserAvatar } from './user-avatar';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useHub } from '../lib/hub-context';
import { Event, Post } from '../lib/data';
import { colors } from './theme';
import { VectorIcon } from './vector-icon';
import { router, type Href } from 'expo-router';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { PostAttachmentPreview } from './post-attachment-preview';

export function Screen({ children, refreshing = false, onRefresh, edgeToEdge = false }: { children: React.ReactNode; refreshing?: boolean; onRefresh?: () => void; edgeToEdge?: boolean }) {
  return <ScrollView style={styles.screen} contentInsetAdjustmentBehavior="never" contentContainerStyle={[styles.screenContent, edgeToEdge && styles.edgeToEdge]} showsVerticalScrollIndicator={false} refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} colors={[colors.accent]} /> : undefined}>{children}</ScrollView>;
}

function formatEventDate(iso: string) {
  const date = new Date(iso);
  return { day: date.toLocaleDateString('en-CA', { day: '2-digit' }), month: date.toLocaleDateString('en-CA', { month: 'short' }).toUpperCase(), weekday: date.toLocaleDateString('en-CA', { weekday: 'long' }) };
}
function formatTime(iso: string) { return new Date(iso).toLocaleTimeString('en-CA', { hour: 'numeric', minute: '2-digit' }); }

export function EventCard({ event, responseOnly = false }: { event: Event; responseOnly?: boolean }) {
  const { currentUser, rsvp, users } = useHub();
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const [optimisticResponse, setOptimisticResponse] = React.useState<'going' | 'no' | null | undefined>(undefined);
  const date = formatEventDate(event.startsAt);
  const serverResponse = event.goingUserIds.includes(currentUser.id) ? 'going' : event.noUserIds.includes(currentUser.id) ? 'no' : null;
  const response = optimisticResponse === undefined ? serverResponse : optimisticResponse;
  const goingCount = event.goingUserIds.length + (serverResponse === 'going' && response !== 'going' ? -1 : serverResponse !== 'going' && response === 'going' ? 1 : 0);
  const goingIds = response === 'going' ? [...event.goingUserIds, ...(event.goingUserIds.includes(currentUser.id) ? [] : [currentUser.id])] : event.goingUserIds.filter((id) => id !== currentUser.id);
  React.useEffect(() => { setOptimisticResponse(undefined); }, [serverResponse]);
  async function choose(next: 'going' | 'no') {
    const previous = response;
    setOptimisticResponse(next); setBusy(true); setError('');
    try { await rsvp(event.id, next); }
    catch { setOptimisticResponse(previous); setError('Could not save response. Reverted.'); setTimeout(() => setError(''), 2800); }
    finally { setBusy(false); }
  }
  return <View style={responseOnly ? styles.postEventActions : styles.eventCard}>
    {responseOnly ? <View style={styles.attendance}><View style={styles.avatarStack}>{goingIds.slice(0, 3).map((id, index) => <View key={id} style={[styles.stackedAvatar, { marginLeft: index ? -9 : 0, zIndex: 3 - index }]}><UserAvatar userId={id} name={users.find((user) => user.id === id)?.displayName || 'N/A'} size={28} /></View>)}</View><Text style={styles.goingCountText}>{goingCount} going</Text></View> : <Pressable accessibilityRole="button" accessibilityLabel={`View details for ${event.title}`} onPress={() => router.push(`/event/${event.id}` as Href)}>
      <View style={styles.eventTop}><View><Text style={styles.eventMonth}>{date.month}</Text><Text style={styles.eventDay}>{date.day}</Text></View><View style={styles.eventCount}><Text style={styles.goingCountText}>{goingCount} going</Text><VectorIcon name="next" color={colors.muted} size={13} /></View></View>
      <View style={styles.quoteBlock}><Text style={styles.eventTitle}>{event.title}</Text><Text style={styles.eventMeta}>{date.weekday} · {formatTime(event.startsAt)} – {formatTime(event.endsAt)}</Text><Text style={styles.eventMeta}>{event.location}</Text></View>
    </Pressable>}
    <View style={styles.eventActions}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Going to ${event.title}`} accessibilityState={{ selected: response === 'going' }} disabled={busy} onPress={() => choose('going')} style={[styles.action, response === 'going' ? styles.actionSelected : styles.actionOutline]}><Text style={[styles.actionText, response === 'going' ? styles.actionTextSelected : null]}>Going</Text></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={`Not going to ${event.title}`} accessibilityState={{ selected: response === 'no' }} disabled={busy} onPress={() => choose('no')} style={[styles.action, response === 'no' ? styles.actionNoSelected : styles.actionOutline]}><Text style={[styles.actionText, response === 'no' && styles.actionTextSelected]}>No</Text></Pressable>
    </View>
    {error ? <Text style={styles.error}>{error}</Text> : null}
  </View>;
}

export function PostCard({ post }: { post: Post }) {
  const { users, events } = useHub();
  const author = users.find((user) => user.id === post.authorId);
  const event = events.find((item) => item.id === post.eventId);
  const editedAt = post.editedAt ? new Date(post.editedAt).toLocaleString('en-CA', { dateStyle: 'medium', timeStyle: 'short' }) : null;
  const shortDescription = post.description.trim();
  return <View style={styles.postCard}>
    <Pressable accessibilityRole="button" accessibilityLabel={`View details for ${post.title}`} onPress={() => router.push(`/post/${post.id}` as Href)}>
      <View style={styles.postTop}><Text style={styles.typeText}>{post.type === 'event' ? 'Event' : 'Info'}</Text><Text style={styles.postDate}>{new Date(post.createdAt).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' })}</Text></View>
      <Text style={styles.postTitle}>{post.title}</Text>
      {shortDescription ? <Text style={styles.postDescription}>{shortDescription}</Text> : <View style={styles.postPreview}>
        <PostBodyPreview value={post.body} />
        <Svg pointerEvents="none" style={styles.postPreviewFade}>
          <Defs><LinearGradient id={`post-fade-${post.id}`} x1="0%" y1="0%" x2="0%" y2="100%"><Stop offset="0%" stopColor={colors.panel} stopOpacity="0" /><Stop offset="100%" stopColor={colors.panel} stopOpacity="1" /></LinearGradient></Defs>
          <Rect width="100%" height="100%" fill={`url(#post-fade-${post.id})`} />
        </Svg>
      </View>}
      {event ? <View style={styles.postEvent}><Text style={styles.postEventText}>Show · {new Date(event.startsAt).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' })} · {event.location}</Text></View> : null}
      <View style={styles.postFooter}><UserAvatar userId={post.authorId} name={author?.displayName ?? 'Soaring Eagles'} size={24} /><Text style={styles.postAuthor}>Posted by {author?.displayName ?? 'Soaring Eagles'}</Text></View>
      {editedAt ? <Text style={styles.postEdited}>Edited at {editedAt}{post.editedBy !== post.authorId ? ` by @${post.editedByUsername || 'admin'}` : ''}</Text> : null}
    </Pressable>
    {post.attachments.length ? <View style={styles.postAttachments}>{post.attachments.map((attachment, index) => <PostAttachmentPreview key={`${attachment.url}-${index}`} attachment={attachment} compact onImagePress={() => router.push(`/post/${post.id}` as Href)} />)}</View> : null}
    {post.type === 'event' && event?.status === 'published' ? <EventCard key={event.id} event={event} responseOnly /> : null}
  </View>;
}

function PostBodyPreview({ value }: { value: string }) {
  return <Text style={styles.postBody}>{value.split(/\r?\n/).map((line, index) => {
    const heading = /^(#{1,6})\s+(.+)$/.exec(line);
    return <Text key={index}>{index ? '\n' : ''}{heading ? <Text style={styles.postBodyHeading}>{heading[2]}</Text> : line}</Text>;
  })}</Text>;
}

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  screenContent: { padding: 12, paddingBottom: 20 },
  edgeToEdge: { paddingHorizontal: 0, paddingTop: 10 },
  eventCard: { backgroundColor: colors.panel, borderRadius: 6, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, padding: 12, marginBottom: 8 },
  eventTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 },
  eventMonth: { color: colors.accent, fontWeight: '600', fontSize: 12 },
  eventDay: { color: colors.text, fontWeight: '600', fontSize: 28, lineHeight: 34 },
  goingCountText: { color: colors.muted, fontSize: 12 },
  eventCount: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  quoteBlock: { borderLeftWidth: 2, borderLeftColor: colors.accent, paddingLeft: 10, marginBottom: 10 },
  eventTitle: { color: colors.text, fontSize: 16, fontWeight: '600', marginBottom: 4 },
  eventMeta: { color: colors.muted, fontSize: 13, marginTop: 3, lineHeight: 18 },
  postEventActions: { marginTop: 12 },
  attendance: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8, minHeight: 32 },
  avatarStack: { flexDirection: 'row' },
  stackedAvatar: { borderWidth: 2, borderColor: colors.panel, borderRadius: 16 },
  eventActions: { flexDirection: 'row', gap: 8 },
  action: { borderRadius: 4, minHeight: 44, justifyContent: 'center', flex: 1, alignItems: 'center' },
  actionOutline: { borderWidth: 1, borderColor: colors.line },
  actionSelected: { backgroundColor: colors.accent },
  actionNoSelected: { backgroundColor: colors.danger, borderColor: colors.danger },
  actionText: { color: colors.text, fontWeight: '600', fontSize: 14 },
  actionTextSelected: { color: colors.accentInk },
  error: { color: colors.danger, fontSize: 12, marginTop: 8 },
  postCard: { backgroundColor: colors.panel, padding: 12, marginBottom: 8 },
  postTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  typeText: { color: colors.accent, fontSize: 12, fontWeight: '500' },
  postDate: { color: colors.muted, fontSize: 12 },
  postTitle: { color: colors.text, fontWeight: '600', fontSize: 18 },
  postDescription: { color: colors.text, fontSize: 14, marginTop: 4 },
  postPreview: { height: 60, overflow: 'hidden', position: 'relative', marginTop: 8 },
  postPreviewFade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 22, width: '100%' },
  postBody: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  postBodyHeading: { color: colors.text, fontWeight: '700' },
  postAttachments: { marginTop: 8, gap: 5 },
  postEvent: { borderLeftWidth: 2, borderLeftColor: colors.accent, paddingLeft: 8, marginTop: 10 },
  postEventText: { color: colors.text, fontSize: 13 },
  postFooter: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 },
  smallAvatar: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.panelAlt, alignItems: 'center', justifyContent: 'center' },
  smallAvatarText: { color: colors.accent, fontSize: 11 },
  postAuthor: { color: colors.muted, fontSize: 12 },
  postEdited: { color: colors.muted, fontSize: 11, marginTop: 6 },
});
