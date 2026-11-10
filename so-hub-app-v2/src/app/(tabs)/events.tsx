import { useMemo, useRef, useState, type ComponentRef } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { EventCard } from '../../components/ui';
import { colors } from '../../components/theme';
import { useHub } from '../../lib/hub-context';
import { calendarSnapTarget } from '../../lib/calendar-scroll';
import { CreateEventModal } from '../../components/create-event-modal';
import { VectorIcon } from '../../components/vector-icon';

const weekdays = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
function monthDays(year: number, month: number) {
  const first = (new Date(year, month, 1).getDay() + 6) % 7;
  const count = new Date(year, month + 1, 0).getDate();
  return [...Array(first).fill(null), ...Array.from({ length: count }, (_, index) => index + 1)] as (number | null)[];
}

export default function EventsScreen() {
  const { events, currentUser, createEvent, createPost } = useHub();
  const [createVisible, setCreateVisible] = useState(false);
  const [showPast, setShowPast] = useState(false);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const pendingSnap = useRef<number | null>(null);
  const eventPositions = useRef<Record<string, number>>({});
  const isExpandedRef = useRef(true);
  const [calendarHeight, setCalendarHeight] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(0);
  const [expanded, setExpanded] = useState(true);
  const [monthOffset, setMonthOffset] = useState(0);
  const [today] = useState(() => new Date());

  const viewed = useMemo(() => new Date(today.getFullYear(), today.getMonth() + monthOffset, 1), [today, monthOffset]);
  const days = useMemo(() => monthDays(viewed.getFullYear(), viewed.getMonth()), [viewed]);
  const eventDays = useMemo(() => new Set(events.filter((event) => { const d = new Date(event.startsAt); return d.getFullYear() === viewed.getFullYear() && d.getMonth() === viewed.getMonth(); }).map((event) => new Date(event.startsAt).getDate())), [events, viewed]);
  const visible = useMemo(() => events.filter((event) => showPast || new Date(event.endsAt).getTime() >= today.getTime()).sort((a, b) => a.startsAt.localeCompare(b.startsAt)), [events, today, showPast]);

  function snapTo(y: number) {
    if (pendingSnap.current === y) return;
    pendingSnap.current = y;
    const willBeExpanded = y < calendarHeight - 1;
    if (isExpandedRef.current !== willBeExpanded) {
      isExpandedRef.current = willBeExpanded;
      setExpanded(willBeExpanded);
    }
    scroll.current?.scrollTo({ y, animated: true });
  }

  function settle(event: NativeSyntheticEvent<NativeScrollEvent>, velocity = 0) {
    const offset = event.nativeEvent.contentOffset.y;
    const target = calendarSnapTarget(offset, calendarHeight, velocity);
    if (target !== null && Math.abs(offset - target) > 2) snapTo(target);
  }

  function selectDay(day: number) {
    const selected = new Date(viewed.getFullYear(), viewed.getMonth(), day);
    const sameDay = visible.find((event) => {
      const starts = new Date(event.startsAt);
      return starts.getFullYear() === selected.getFullYear() && starts.getMonth() === selected.getMonth() && starts.getDate() === selected.getDate();
    });
    const target = sameDay ?? visible.find((event) => new Date(event.startsAt).getTime() >= selected.getTime());
    if (!target) return;
    const y = calendarHeight + 32 + (eventPositions.current[target.id] ?? 0);
    isExpandedRef.current = false;
    setExpanded(false);
    pendingSnap.current = y;
    scroll.current?.scrollTo({ y, animated: true });
  }

  return <View style={styles.screen}>
    <ScrollView
      ref={scroll}
      contentInsetAdjustmentBehavior="never"
      onLayout={(event) => setViewportHeight(event.nativeEvent.layout.height)}
      contentContainerStyle={{ minHeight: viewportHeight + calendarHeight }}
      stickyHeaderIndices={[1]}
      showsVerticalScrollIndicator={false}
      scrollEventThrottle={16}
      decelerationRate="normal"
      onScroll={(event) => {
        if (calendarHeight) {
          const next = event.nativeEvent.contentOffset.y < calendarHeight - 1;
          if (isExpandedRef.current !== next) {
            isExpandedRef.current = next;
            setExpanded(next);
          }
        }
      }}
      onScrollBeginDrag={() => { pendingSnap.current = null; }}
      onScrollEndDrag={(event) => settle(event, event.nativeEvent.velocity?.y ?? 0)}
      onMomentumScrollEnd={(event) => {
        if (pendingSnap.current !== null) {
          pendingSnap.current = null;
          return;
        }
        settle(event);
      }}
    >
      <View onLayout={(event) => {
        const height = Math.round(event.nativeEvent.layout.height);
        setCalendarHeight((prev) => (prev === height ? prev : height));
      }}>
        <View style={styles.monthRow}>
          <Text style={styles.monthTitle}>{viewed.toLocaleDateString('en-CA', { month: 'long', year: 'numeric' })}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Previous month" onPress={() => setMonthOffset((n) => n - 1)} style={styles.monthArrow}><VectorIcon name="previous" color={colors.accent} /></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Next month" onPress={() => setMonthOffset((n) => n + 1)} style={styles.monthArrow}><VectorIcon name="next" color={colors.accent} /></Pressable>
        </View>
        <View style={styles.weekRow}>{weekdays.map((day, index) => <Text key={`${day}-${index}`} style={styles.weekday}>{day}</Text>)}</View>
        <View style={styles.grid}>{days.map((day, index) => {
          const isToday = day === today.getDate() && viewed.getMonth() === today.getMonth() && viewed.getFullYear() === today.getFullYear();
          return <View key={index} style={styles.dayCell}>{day ? <Pressable accessibilityRole="button" accessibilityLabel={`Show scheduled for ${viewed.toLocaleDateString('en-CA', { month: 'long' })} ${day}`} onPress={() => selectDay(day)} style={[styles.dayNumber, isToday && styles.today, eventDays.has(day) && styles.hasEvents]}>
            <Text style={[styles.dayText, isToday && styles.todayText]}>{day}</Text>
            {eventDays.has(day) ? <View style={[styles.dayDot, isToday && styles.todayDot]} /> : null}
          </Pressable> : null}</View>;
        })}</View>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={expanded ? 'Collapse calendar' : 'Expand calendar'}
        accessibilityState={{ expanded }}
        onPress={() => snapTo(expanded ? calendarHeight : 0)}
        style={styles.handle}
      ><VectorIcon name={expanded ? 'up' : 'down'} color={colors.accent} /></Pressable>
      <View style={styles.events}>
        {currentUser.role === 'admin' ? <Pressable accessibilityRole="button" onPress={() => setShowPast((value) => !value)} style={styles.pastToggle}><Text style={styles.pastToggleText}>{showPast ? 'Showing all shows · Hide past' : 'Upcoming shows · Show past'}</Text></Pressable> : null}
        {visible.length ? visible.map((event) => <View key={event.id} onLayout={(layout) => { eventPositions.current[event.id] = layout.nativeEvent.layout.y; }}><EventCard event={event} /></View>) : <Text style={styles.empty}>No upcoming shows.</Text>}
      </View>
    </ScrollView>
    {currentUser.role === 'admin' ? <Pressable accessibilityRole="button" accessibilityLabel="Create show" onPress={() => setCreateVisible(true)} style={styles.fab}><VectorIcon name="plus" color={colors.accentInk} size={24} /></Pressable> : null}
    {currentUser.role === 'admin' ? <CreateEventModal visible={createVisible} onClose={() => setCreateVisible(false)} onSubmit={async (input, publishToFeed) => {
      const created = await createEvent(input);
      if (publishToFeed) {
        try { await createPost({ type: 'event', title: created.title, description: created.description, body: created.description || 'New event', eventId: created.id }); }
        catch { Alert.alert('Show created', 'The show is in Shows, but its Home post could not be published. You can publish it from Show details.'); }
      }
    }} /> : null}
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  monthRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, minHeight: 48 },
  monthTitle: { color: colors.text, fontSize: 16, fontWeight: '600', flex: 1 },
  monthArrow: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  weekRow: { flexDirection: 'row', paddingHorizontal: 8 },
  weekday: { color: colors.muted, fontSize: 12, textAlign: 'center', width: '14.2857%', paddingVertical: 6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 8, paddingBottom: 6 },
  dayCell: { width: '14.2857%', height: 40, alignItems: 'center', justifyContent: 'center' },
  dayNumber: { width: 32, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 4 },
  hasEvents: { borderWidth: 1, borderColor: colors.accent },
  today: { backgroundColor: colors.accent },
  dayText: { color: colors.text, fontSize: 13 },
  todayText: { color: colors.accentInk },
  dayDot: { position: 'absolute', bottom: 2, width: 4, height: 4, borderRadius: 2, backgroundColor: colors.accent },
  todayDot: { backgroundColor: colors.accentInk },
  handle: { height: 32, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  events: { padding: 12, paddingTop: 8 },
  pastToggle: { alignSelf: 'flex-start', paddingVertical: 9, paddingHorizontal: 3, marginBottom: 7 }, pastToggleText: { color: colors.accent, fontSize: 13 },
  empty: { color: colors.muted, fontSize: 14, paddingVertical: 12 },
  fab: { position: 'absolute', bottom: 24, right: 20, width: 56, height: 56, borderRadius: 28, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', elevation: 8 },
});
