import { StyleSheet, Text, View } from 'react-native';
import type { Post } from '../lib/data';
import { useHub } from '../lib/hub-context';
import { UserAvatar } from './user-avatar';
import { colors } from './theme';

export function PostHeader({ post }: { post: Post }) {
  const { users, currentUser } = useHub();
  const author = post.authorId === currentUser.id ? currentUser : users.find((user) => user.id === post.authorId);
  const name = author?.displayName || 'Soaring Eagles';
  const edited = post.editedAt ? new Date(post.editedAt) : null;
  const editedLabel = edited && !Number.isNaN(edited.getTime())
    ? edited.toLocaleString('en-CA', Date.now() - edited.getTime() > 86_400_000 ? { dateStyle: 'medium' } : { timeStyle: 'short' }) : null;
  return <View style={styles.header}>
    <View style={styles.author}>
      <UserAvatar userId={post.authorId} name={name} size={28} />
      <View style={styles.identity}>
        <Text style={styles.name}>{name}{editedLabel ? <Text style={styles.edited}> (edited {editedLabel})</Text> : null}</Text>
        <Text style={styles.date}>{new Date(post.createdAt).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' })}</Text>
      </View>
    </View>
    <Text style={styles.type}>{post.type === 'event' ? 'Event' : 'Info'}</Text>
  </View>;
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginBottom: 8 },
  author: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 7 }, identity: { flex: 1 },
  name: { color: colors.text, fontSize: 13, fontWeight: '600' }, edited: { color: colors.muted, fontSize: 11, fontWeight: '400' },
  date: { color: colors.muted, fontSize: 11, marginTop: 2 }, type: { color: colors.accent, fontSize: 12, fontWeight: '500' },
});
