import { useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import type { ActiveShow, User } from '../lib/data';
import { colors } from './theme';
import { VectorIcon } from './vector-icon';

function clock(value: string) {
  return new Date(value).toLocaleTimeString('en-CA', { hour: 'numeric', minute: '2-digit' });
}
function phone(value: string) {
  const digits = value.replace(/\D/g, '');
  return digits.length === 10 ? `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}` : value;
}

export function ActiveShowCard({ show, currentUser }: { show: ActiveShow; currentUser: User }) {
  const [checkedGear, setCheckedGear] = useState<Record<number, boolean>>({});
  const identity = new Set([currentUser.displayName, currentUser.fullName, currentUser.email?.split('@')[0]].map((name) => name?.trim().toLocaleLowerCase('en-CA')).filter(Boolean));
  const mapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(show.location || show.title)}`;
  const start = new Date(show.startsAt);
  const arrivalAt = show.arrivalAt || new Date(start.getTime() - (show.arrivalLeadMinutes ?? 30) * 60_000).toISOString();
  const arrival = new Date(arrivalAt);
  const arrivalLabel = `${arrival.toDateString() !== start.toDateString() ? `${arrival.toLocaleDateString('en-CA', { month: 'short', day: 'numeric' })} · ` : ''}${clock(arrivalAt)}`;
  async function openMap() {
    const destination = encodeURIComponent(show.location || show.title);
    const nativeUrl = Platform.OS === 'ios' ? `maps://?q=${destination}` : `geo:0,0?q=${destination}`;
    try { await Linking.openURL(nativeUrl); }
    catch { await Linking.openURL(mapUrl).catch(() => {}); }
  }

  return <View style={styles.card}>
    <View style={styles.header}><View style={styles.liveMark} /><Text style={styles.kicker}>Active show</Text><Text style={styles.status}>{show.status}</Text></View>
    <Text style={styles.title}>{show.title}</Text>
    <Text style={styles.schedule}>{start.toLocaleDateString('en-CA', { weekday: 'long', month: 'long', day: 'numeric' })}</Text>
    <View style={styles.timing}><View style={styles.timeBlock}><Text style={styles.label}>ARRIVAL</Text><Text style={styles.timeValue}>{arrivalLabel}</Text></View><View style={styles.timeBlock}><Text style={styles.label}>SHOW</Text><Text style={styles.timeValue}>{clock(show.startsAt)} – {clock(show.endsAt)}</Text></View></View>
    {show.location ? <View style={styles.row}><View style={styles.flex}><Text style={styles.label}>Location</Text><Text style={styles.value}>{show.location}</Text></View><Action label="Open map" onPress={() => { void openMap(); }} /></View> : null}
    {show.clientName || show.clientPhone || show.clientEmail ? <View style={styles.contact}>
      <Text style={styles.label}>Client contact</Text>
      {show.clientName ? <Text style={styles.value}>{show.clientName}</Text> : null}
      <View style={styles.contactActions}>
        {show.clientPhone ? <Action label={`Call ${phone(show.clientPhone)}`} onPress={() => { void Linking.openURL(`tel:${show.clientPhone}`).catch(() => {}); }} /> : null}
        {show.clientEmail ? <Action label="Email" onPress={() => { void Linking.openURL(`mailto:${show.clientEmail}`).catch(() => {}); }} /> : null}
      </View>
    </View> : null}
    {show.notes ? <View style={styles.notes}><Text style={styles.label}>Show notes</Text><Text style={styles.value}>{show.notes}</Text></View> : null}
    {show.gear.length ? <View style={styles.section}>
      <Text style={styles.label}>Gear checklist</Text>
      {show.gear.map((item, index) => <Pressable key={`${item}-${index}`} accessibilityRole="checkbox" accessibilityState={{ checked: !!checkedGear[index] }} onPress={() => setCheckedGear((prior) => ({ ...prior, [index]: !prior[index] }))} style={styles.gearRow}>
        <View style={[styles.checkBox, checkedGear[index] && styles.checked]}>{checkedGear[index] ? <VectorIcon name="check" color={colors.accentInk} size={14} /> : null}</View><Text style={[styles.gearText, checkedGear[index] && styles.gearDone]}>{item}</Text>
      </Pressable>)}
    </View> : null}
    {show.staff.length ? <View style={styles.section}>
      <Text style={styles.label}>On-site team · {show.staff.length}{show.neededPeople ? ` / ${show.neededPeople}` : ''}</Text>
      <View style={styles.roster}>{show.staff.map((name, index) => <Text key={`${name}-${index}`} style={[styles.member, identity.has(name.trim().toLocaleLowerCase('en-CA')) && styles.memberCurrent]}>{name}{identity.has(name.trim().toLocaleLowerCase('en-CA')) ? ' · You' : ''}</Text>)}</View>
    </View> : null}
  </View>;
}

function Action({ label, onPress }: { label: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={styles.action}><Text style={styles.actionText}>{label}</Text></Pressable>;
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.panel, padding: 12, marginBottom: 10 },
  timing: { flexDirection: 'row', gap: 20, marginTop: 12 }, timeBlock: { flex: 1 }, timeValue: { color: colors.text, fontSize: 18, fontWeight: '600', marginTop: 3 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 6 }, liveMark: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.accent },
  kicker: { color: colors.accent, fontSize: 12, fontWeight: '700', flex: 1 }, status: { color: colors.muted, fontSize: 11 },
  title: { color: colors.text, fontSize: 18, fontWeight: '700', marginTop: 6 }, schedule: { color: colors.muted, fontSize: 13, marginTop: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 }, flex: { flex: 1 }, label: { color: colors.muted, fontSize: 11, fontWeight: '600' }, value: { color: colors.text, fontSize: 13, lineHeight: 19, marginTop: 3 },
  action: { minHeight: 38, justifyContent: 'center', paddingHorizontal: 11, borderRadius: 4, backgroundColor: colors.panelAlt }, actionText: { color: colors.accent, fontSize: 12, fontWeight: '600' },
  contact: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, marginTop: 12, paddingTop: 10 }, contactActions: { flexDirection: 'row', gap: 8, marginTop: 8 },
  notes: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, marginTop: 12, paddingTop: 10 }, section: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, marginTop: 12, paddingTop: 10 },
  gearRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 38 }, checkBox: { width: 20, height: 20, borderWidth: 1, borderColor: colors.line, borderRadius: 3, alignItems: 'center', justifyContent: 'center' }, checked: { backgroundColor: colors.accent, borderColor: colors.accent }, gearText: { color: colors.text, fontSize: 13 }, gearDone: { color: colors.muted, textDecorationLine: 'line-through' },
  roster: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 7 }, member: { color: colors.text, fontSize: 11, backgroundColor: colors.panelAlt, paddingVertical: 5, paddingHorizontal: 8, borderRadius: 4 }, memberCurrent: { color: colors.accent, borderWidth: 1, borderColor: colors.accent },
});
