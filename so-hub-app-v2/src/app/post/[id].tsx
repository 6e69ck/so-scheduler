import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Linking, Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { colors } from '../../components/theme';
import { useHub } from '../../lib/hub-context';
import type { Post } from '../../lib/data';
import { VectorIcon } from '../../components/vector-icon';
import { Markdown } from '../../components/markdown';
import { EditPostModal } from '../../components/edit-post-modal';

export default function PostDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { postDetails, updatePost, users, events, currentUser } = useHub();
  const [post, setPost] = useState<Post | null>(null);
  const [error, setError] = useState('');
  const [opening, setOpening] = useState(false);
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [editVisible, setEditVisible] = useState(false);
  const { width, height } = useWindowDimensions();
  const requestSerial = useRef(0);
  const postId = Array.isArray(id) ? id[0] : id;

  const reload = useCallback(async () => {
    if (!postId) return;
    const serial = ++requestSerial.current;
    try {
      const next = await postDetails(postId);
      if (serial === requestSerial.current) { setPost(next); setError(''); }
    } catch (caught) {
      if (serial === requestSerial.current) setError(caught instanceof Error ? caught.message : 'Could not load post.');
    }
  }, [postId, postDetails]);
  useEffect(() => { const serial = requestSerial; void reload(); return () => { serial.current++; }; }, [reload]);

  if (!post && !error) return <View style={styles.center}><ActivityIndicator color={colors.accent} /></View>;
  if (!post) return <View style={styles.center}><Text accessibilityRole="alert" style={styles.error}>{error}</Text><Pressable accessibilityRole="button" onPress={() => { void reload(); }} style={styles.button}><Text style={styles.buttonText}>Retry</Text></Pressable></View>;

  const author = users.find((user) => user.id === post.authorId);
  const event = post.eventId ? events.find((item) => item.id === post.eventId) : null;
  const openAttachment = async (url: string) => {
    setOpening(true);
    try { await Linking.openURL(url); }
    catch { setError('Could not open this attachment.'); }
    finally { setOpening(false); }
  };

  const editedAt = post.editedAt ? new Date(post.editedAt).toLocaleString('en-CA', { dateStyle: 'medium', timeStyle: 'short' }) : null;
  return <View style={styles.container}><ScrollView style={styles.screen} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
    <View style={styles.metadata}><Text style={styles.kind}>{post.type === 'event' ? 'Event' : 'Info'}</Text><Text style={styles.date}>{new Date(post.createdAt).toLocaleString('en-CA', { dateStyle: 'medium', timeStyle: 'short' })}</Text></View>
    <Text style={styles.title}>{post.title}</Text>
    {post.description ? <Markdown value={post.description} /> : null}
    <Markdown value={post.body} />
    {editedAt ? <Text style={styles.edited}>Edited at {editedAt}{post.editedBy !== post.authorId ? ` by @${post.editedByUsername || 'admin'}` : ''}</Text> : null}
    {event ? <Pressable accessibilityRole="button" onPress={() => router.push(`/event/${event.id}` as Href)} style={styles.event}>
      <Text style={styles.eventLabel}>Event details</Text><Text style={styles.eventTitle}>{event.title}</Text>
      <Text style={styles.eventMeta}>{new Date(event.startsAt).toLocaleString('en-CA', { dateStyle: 'medium', timeStyle: 'short' })}</Text>
      {event.location ? <Text style={styles.eventMeta}>{event.location}</Text> : null}
      <View style={styles.openRow}><Text style={styles.openEvent}>Open event</Text><VectorIcon name="next" color={colors.accent} size={16} /></View>
    </Pressable> : null}
    {post.attachments.length ? <View style={styles.attachments}><Text style={styles.sectionTitle}>Attachments</Text>{post.attachments.map((attachment, index) => attachment.type === 'image' ? <Pressable key={`${attachment.url}-${index}`} accessibilityRole="button" accessibilityLabel={`Open image ${attachment.title || index + 1}`} onPress={() => setImageUri(attachment.url)} style={styles.attachment}>
      <Image source={{ uri: attachment.url }} style={styles.imagePreview} resizeMode="cover" /><Text numberOfLines={2} style={styles.attachmentTitle}>{attachment.title || 'Image'}</Text>
    </Pressable> : <Pressable key={`${attachment.url}-${index}`} accessibilityRole="link" disabled={opening} onPress={() => { void openAttachment(attachment.url); }} style={styles.attachment}>
      <Text style={styles.attachmentType}>{attachment.type === 'video' ? 'VIDEO' : 'LINK'}</Text><Text numberOfLines={2} style={styles.attachmentTitle}>{attachment.title || attachment.url}</Text><View style={styles.openRow}><Text style={styles.openEvent}>{attachment.type === 'video' ? 'Play video' : 'Open link'}</Text><VectorIcon name="next" color={colors.accent} size={16} /></View>
    </Pressable>)}</View> : null}
    <Modal visible={!!imageUri} animationType="fade" presentationStyle="fullScreen" onRequestClose={() => setImageUri(null)}>
      <View style={styles.imageViewer}><Pressable accessibilityRole="button" accessibilityLabel="Close image" onPress={() => setImageUri(null)} style={styles.imageClose}><VectorIcon name="close" color={colors.text} /></Pressable>{imageUri ? <Image source={{ uri: imageUri }} style={{ width, height }} resizeMode="contain" /> : null}</View>
    </Modal>
    <View style={styles.author}><View style={styles.avatar}><Text style={styles.avatarText}>{author?.displayName.slice(0, 1).toUpperCase() || 'S'}</Text></View><Text style={styles.authorText}>Posted by {author?.displayName || 'Soaring Eagles'}</Text></View>
    {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
  </ScrollView>{currentUser.role === 'admin' ? <Pressable accessibilityRole="button" accessibilityLabel="Edit post" onPress={() => setEditVisible(true)} style={styles.editFab}><VectorIcon name="edit" color={colors.accentInk} size={21} /></Pressable> : null}<EditPostModal post={post} visible={editVisible} onClose={() => setEditVisible(false)} onSave={async (patch) => { const updated = await updatePost(post.id, patch); setPost(updated); }} /></View>;
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background }, screen: { flex: 1, backgroundColor: colors.background }, content: { padding: 12, paddingBottom: 90 },
  center: { flex: 1, backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center', padding: 20 },
  metadata: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  kind: { color: colors.accent, fontSize: 12, fontWeight: '600' }, date: { color: colors.muted, fontSize: 12 },
  title: { color: colors.text, fontSize: 20, fontWeight: '700', lineHeight: 27 },
  event: { backgroundColor: colors.panel, borderLeftWidth: 3, borderLeftColor: colors.accent, padding: 12, marginTop: 18 },
  eventLabel: { color: colors.accent, fontSize: 12, fontWeight: '600' }, eventTitle: { color: colors.text, fontSize: 16, fontWeight: '600', marginTop: 5 },
  eventMeta: { color: colors.muted, fontSize: 13, marginTop: 4 }, openEvent: { color: colors.accent, fontSize: 12, marginTop: 8, fontWeight: '600' }, openRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  attachments: { marginTop: 20 }, sectionTitle: { color: colors.text, fontSize: 14, fontWeight: '600', marginBottom: 8 },
  attachment: { backgroundColor: colors.panel, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, borderRadius: 5, padding: 10, marginBottom: 7 },
  attachmentType: { color: colors.muted, fontSize: 10, fontWeight: '700' }, attachmentTitle: { color: colors.text, fontSize: 13, marginTop: 4 }, imagePreview: { width: '100%', height: 220, backgroundColor: colors.panelAlt, borderRadius: 4 }, imageViewer: { flex: 1, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center' }, imageClose: { position: 'absolute', zIndex: 1, top: 24, right: 16, width: 44, height: 44, borderRadius: 22, backgroundColor: '#222', alignItems: 'center', justifyContent: 'center' },
  author: { flexDirection: 'row', alignItems: 'center', gap: 8, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.line, paddingTop: 12, marginTop: 22 },
  edited: { color: colors.muted, fontSize: 11, marginTop: 10 }, editFab: { position: 'absolute', right: 20, bottom: 22, width: 56, height: 56, borderRadius: 28, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', elevation: 7 },
  avatar: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.panelAlt, alignItems: 'center', justifyContent: 'center' }, avatarText: { color: colors.accent, fontSize: 13 }, authorText: { color: colors.muted, fontSize: 12 },
  error: { color: colors.danger, fontSize: 13, marginTop: 10 }, button: { backgroundColor: colors.panelAlt, paddingHorizontal: 22, paddingVertical: 11, borderRadius: 5, marginTop: 14 }, buttonText: { color: colors.text },
});
