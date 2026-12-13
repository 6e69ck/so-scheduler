import { UserAvatar } from '../../components/user-avatar';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { colors } from '../../components/theme';
import { useHub } from '../../lib/hub-context';
import type { EventDetails, RosterMember, User } from '../../lib/data';
import { AdminEventPanel } from '../../components/admin-event-panel';
import { VectorIcon } from '../../components/vector-icon';

function MemberList({ title, members, collapsed = false }: { title: string; members: RosterMember[]; collapsed?: boolean }) {
  const [open, setOpen] = useState(!collapsed);
  return <View style={styles.memberGroup}>
    <Pressable accessibilityRole="button" accessibilityLabel={`${open ? 'Hide' : 'Show'} ${title.toLowerCase()}`} accessibilityState={{ expanded: open }} onPress={() => setOpen((value) => !value)} style={[styles.memberHeading, open && styles.memberHeadingOpen]}><Text style={styles.memberHeadingText}>{title} · {members.length}</Text><VectorIcon name={open ? 'up' : 'down'} color={colors.accent} /></Pressable>
    {open ? members.length ? <View style={styles.memberList}>{members.map((member) => <Pressable key={member.id} accessibilityRole="button" accessibilityLabel={`View ${member.displayName} profile`} onPress={() => router.push({ pathname: '/member/[id]', params: { id: member.id, name: member.displayName, username: member.username, isRegistered: String(member.isRegistered !== false) } } as Href)} style={styles.memberRow}><UserAvatar userId={member.id} name={member.displayName} registered={member.isRegistered !== false} size={26} /><Text style={styles.memberName}>{member.displayName}</Text></Pressable>)}</View> : <Text style={styles.empty}>No members yet.</Text> : null}
  </View>;
}

function withResponse(detail: EventDetails, user: User, response: 'going' | 'no'): EventDetails {
  const member = [...detail.roster.going, ...detail.roster.notGoing, ...detail.roster.pending].find((item) => item.id === user.id)
    || { id: user.id, displayName: user.displayName, username: user.username || '', isRegistered: true };
  const withoutUser = (members: RosterMember[]) => members.filter((item) => item.id !== user.id);
  return {
    ...detail,
    event: {
      ...detail.event,
      goingUserIds: [...detail.event.goingUserIds.filter((id) => id !== user.id), ...(response === 'going' ? [user.id] : [])],
      noUserIds: [...detail.event.noUserIds.filter((id) => id !== user.id), ...(response === 'no' ? [user.id] : [])],
    },
    roster: {
      going: [...withoutUser(detail.roster.going), ...(response === 'going' ? [member] : [])],
      notGoing: [...withoutUser(detail.roster.notGoing), ...(response === 'no' ? [member] : [])],
      pending: withoutUser(detail.roster.pending),
    },
  };
}

export default function EventDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { eventDetails, currentUser, rsvp, deleteEvent } = useHub();
  const [detail, setDetail] = useState<EventDetails | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [optimisticResponse, setOptimisticResponse] = useState<'going' | 'no' | undefined>(undefined);
  const requestSerial = useRef(0);
  const responseInFlight = useRef(false);
  const eventId = Array.isArray(id) ? id[0] : id;

  const reload = useCallback(async () => {
    if (!eventId) return;
    const serial = ++requestSerial.current;
    try { const next = await eventDetails(eventId); if (serial === requestSerial.current) { setDetail(next); setError(''); } }
    catch (caught) { if (serial === requestSerial.current) setError(caught instanceof Error ? caught.message : 'Could not load event.'); }
  }, [eventId, eventDetails]);
  useEffect(() => { const serial = requestSerial; void reload(); return () => { serial.current++; }; }, [reload]);
  useEffect(() => {
    if (error !== 'Could not save response. Reverted.') return;
    const timer = setTimeout(() => setError(''), 2800);
    return () => clearTimeout(timer);
  }, [error]);

  async function respond(response: 'going' | 'no') {
    if (!eventId || !detail || responseInFlight.current) return;
    responseInFlight.current = true;
    ++requestSerial.current; // Ignore a refresh started before this response.
    setOptimisticResponse(response); setBusy(true); setError('');
    try {
      await rsvp(eventId, response);
      // Keep the accepted response even if the following roster refresh fails.
      setDetail((current) => current && current.event.id === eventId ? withResponse(current, currentUser, response) : current);
      setOptimisticResponse(undefined);
      await reload();
    }
    catch { setOptimisticResponse(undefined); setError('Could not save response. Reverted.'); }
    finally { responseInFlight.current = false; setBusy(false); }
  }

  function confirmDelete() {
    Alert.alert('Remove Hub show?', 'This removes the Hub show and its RSVPs. The scheduling record stays in the admin terminal.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => { if (eventId) void deleteEvent(eventId).then(() => router.back()).catch((caught) => setError(caught instanceof Error ? caught.message : 'Could not delete event.')); } },
    ]);
  }

  if (!detail && !error) return <View style={styles.center}><ActivityIndicator color={colors.accent} /></View>;
  if (!detail) return <View style={styles.center}><Text style={styles.error}>{error}</Text><Pressable onPress={() => { void reload(); }} style={styles.button}><Text style={styles.buttonText}>Retry</Text></Pressable></View>;
  const displayed = optimisticResponse ? withResponse(detail, currentUser, optimisticResponse) : detail;
  const event = displayed.event;
  const response = event.goingUserIds.includes(currentUser.id) ? 'going' : event.noUserIds.includes(currentUser.id) ? 'no' : null;
  const goingCount = event.goingUserIds.length;
  const starts = new Date(event.startsAt), ends = new Date(event.endsAt);
  return <ScrollView style={styles.screen} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
    <Text style={styles.title}>{event.title}</Text>
    <View style={styles.metaCard}>
      <Text style={styles.metaLabel}>WHEN</Text><Text style={styles.metaValue}>{starts.toLocaleDateString('en-CA', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</Text>
      <Text style={styles.metaValue}>Arrival · {new Date(starts.getTime() - (event.arrivalLeadMinutes ?? 30) * 60_000).toLocaleString('en-CA', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</Text>
      <Text style={styles.metaValue}>Show · {starts.toLocaleTimeString('en-CA', { hour: 'numeric', minute: '2-digit' })} – {ends.toLocaleTimeString('en-CA', { hour: 'numeric', minute: '2-digit' })}</Text>
      <View style={styles.divider} /><Text style={styles.metaLabel}>WHERE</Text><Text style={styles.metaValue}>{event.location}</Text>
    </View>
    {event.description ? <Text style={styles.description}>{event.description}</Text> : null}
    <View style={styles.responseHeader}><Text style={styles.count}>{goingCount} going{event.capacity ? ` · ${event.capacity} needed` : ''}</Text></View>
    <View style={styles.actions}><Pressable accessibilityRole="button" disabled={busy} onPress={() => { void respond('going'); }} style={[styles.choice, response === 'going' && styles.choiceActive]}><View style={styles.choiceContent}>{response === 'going' ? <VectorIcon name="check" color={colors.accentInk} size={16} /> : null}<Text style={[styles.choiceText, response === 'going' && styles.choiceTextActive]}>Going</Text></View></Pressable><Pressable accessibilityRole="button" disabled={busy} onPress={() => { void respond('no'); }} style={[styles.choice, response === 'no' ? styles.choiceNo : styles.choiceNoOutline]}><Text style={[styles.choiceText, response === 'no' ? styles.choiceTextActive : null]}>No</Text></Pressable></View>
    {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    <MemberList title="Going" members={displayed.roster.going} />
    <MemberList title="Not going" members={displayed.roster.notGoing} />
    <MemberList title="Pending response" members={displayed.roster.pending} collapsed />
    {currentUser.role === 'admin' ? <AdminEventPanel detail={detail} onSaved={() => { void reload(); }} onDelete={confirmDelete} /> : null}
  </ScrollView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background }, content: { padding: 12, paddingBottom: 40 }, center: { flex: 1, backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center', padding: 20 },
  title: { color: colors.text, fontSize: 18, fontWeight: '600', marginBottom: 12 },
  metaCard: { backgroundColor: colors.panel, borderColor: colors.line, borderWidth: 1, borderRadius: 6, padding: 12 }, metaLabel: { color: colors.muted, fontSize: 11, fontWeight: '600', marginBottom: 5 }, metaValue: { color: colors.text, fontSize: 14, lineHeight: 20 }, divider: { height: 1, backgroundColor: colors.line, marginVertical: 12 },
  description: { color: colors.muted, fontSize: 14, lineHeight: 20, marginTop: 12 }, responseHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', marginTop: 14, marginBottom: 7 }, count: { color: colors.muted, fontSize: 12 },
  actions: { flexDirection: 'row', gap: 8 }, choice: { flex: 1, height: 44, borderRadius: 5, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' }, choiceActive: { backgroundColor: colors.accent, borderColor: colors.accent }, choiceNo: { backgroundColor: colors.danger, borderColor: colors.danger }, choiceNoOutline: { borderColor: colors.line }, choiceText: { color: colors.text, fontSize: 14, fontWeight: '600' }, choiceTextActive: { color: colors.accentInk }, error: { color: colors.danger, fontSize: 13, marginTop: 12 }, button: { backgroundColor: colors.panelAlt, paddingHorizontal: 22, paddingVertical: 11, borderRadius: 5, marginTop: 14 }, buttonText: { color: colors.text },
  memberGroup: { borderBottomWidth: 1, borderBottomColor: colors.line }, memberHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 10, paddingBottom: 10 }, memberHeadingOpen: { paddingBottom: 4 }, memberHeadingText: { color: colors.text, fontSize: 14, fontWeight: '600' }, memberList: { paddingBottom: 6 }, memberRow: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 4 }, memberAvatar: { height: 25, width: 25, borderRadius: 13, backgroundColor: colors.panelAlt, alignItems: 'center', justifyContent: 'center' }, memberInitial: { color: colors.accent, fontSize: 12 }, memberName: { color: colors.muted, fontSize: 13, flex: 1 }, empty: { color: colors.muted, fontSize: 12, paddingTop: 2, paddingBottom: 10 }, choiceContent: { flexDirection: 'row', alignItems: 'center', gap: 7 },
});
