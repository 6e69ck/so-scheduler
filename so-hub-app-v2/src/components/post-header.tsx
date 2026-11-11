import { StyleSheet, Text, View } from 'react-native';
import type { Post } from '../lib/data';
import { useHub } from '../lib/hub-context';
import { UserAvatar } from './user-avatar';
import { colors } from './theme';

function postTimeLabel(iso: string, now = new Date()) {
  const created = new Date(iso);
  if (Number.isNaN(created.getTime())) return '';

  const createdDay = new Date(created.getFullYear(), created.getMonth(), created.getDate());
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dayDiff = Math.round((today.getTime() - createdDay.getTime()) / 86_400_000);

  if (dayDiff === 0) return `at ${created.toLocaleTimeString('en-CA', { hour: 'numeric', minute: '2-digit' }).toLowerCase()}`;
  if (dayDiff === 1) return 'yesterday';
  if (dayDiff > 1 && dayDiff < 7) return `${dayDiff}d ago`;
  if (dayDiff >= 7 && dayDiff < 30) return `${Math.floor(dayDiff / 7)}w ago`;
  if (dayDiff >= 30 && dayDiff < 365) return `${Math.floor(dayDiff / 30)}mo ago`;
  if (dayDiff >= 365) return `${Math.floor(dayDiff / 365)}y ago`;
  return created.toLocaleDateString('en-CA', { month: 'short', day: 'numeric' });
}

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
        <Text style={styles.date}>{postTimeLabel(post.createdAt)}</Text>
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
