import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { EventCard } from '../../components/ui';
import { colors } from '../../components/theme';
import { useHub } from '../../lib/hub-context';
import { calendarSnapTarget } from '../../lib/calendar-scroll';
import { CreateEventModal } from '../../components/create-event-modal';
import { PeriodNavigator } from '../../components/period-navigator';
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
  const { history } = useLocalSearchParams<{ history?: string }>();
  const showHistory = history === '1';
  const [historyGrouping, setHistoryGrouping] = useState<'month' | 'year'>('month');
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const pendingSnap = useRef<number | null>(null);
  const eventPositions = useRef<Record<string, number>>({});
  const isExpandedRef = useRef(true);
  const [calendarHeight, setCalendarHeight] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(0);
  const [expanded, setExpanded] = useState(true);
  const [calendarPeriod, setCalendarPeriod] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [historyPeriod, setHistoryPeriod] = useState(() => {
    const latest = events.filter((event) => new Date(event.endsAt).getTime() < Date.now()).sort((a, b) => b.startsAt.localeCompare(a.startsAt))[0];
    const date = latest ? new Date(latest.startsAt) : new Date();
    return new Date(date.getFullYear(), date.getMonth(), 1);
  });
  const previousHistory = useRef<boolean | undefined>(undefined);
  const [today, setToday] = useState(() => new Date());
  useFocusEffect(useCallback(() => { setToday(new Date()); }, []));
  useEffect(() => {
    if (previousHistory.current === showHistory) return;
    previousHistory.current = showHistory;
    pendingSnap.current = null; isExpandedRef.current = true; setExpanded(true);
    if (!showHistory) {
      const now = new Date();
      setToday(now); setCalendarPeriod(new Date(now.getFullYear(), now.getMonth(), 1));
    } else {
      const latest = events.filter((event) => new Date(event.endsAt).getTime() < Date.now()).sort((a, b) => b.startsAt.localeCompare(a.startsAt))[0];
      const date = latest ? new Date(latest.startsAt) : new Date();
      setHistoryPeriod(new Date(date.getFullYear(), date.getMonth(), 1));
    }
  }, [showHistory, events]);

  const viewed = calendarPeriod;
  const days = useMemo(() => monthDays(viewed.getFullYear(), viewed.getMonth()), [viewed]);
  const eventDays = useMemo(() => new Set(events.filter((event) => { const d = new Date(event.startsAt); return d.getFullYear() === viewed.getFullYear() && d.getMonth() === viewed.getMonth(); }).map((event) => new Date(event.startsAt).getDate())), [events, viewed]);
  const visible = useMemo(() => events.filter((event) => new Date(event.endsAt).getTime() >= today.getTime()).sort((a, b) => a.startsAt.localeCompare(b.startsAt)), [events, today]);

  const historyGroups = useMemo(() => {
    const groups = new Map<string, { key: string; label: string; events: typeof events }>();
    for (const event of events.filter((item) => {
      const starts = new Date(item.startsAt);
      return new Date(item.endsAt).getTime() < today.getTime() && starts.getFullYear() === historyPeriod.getFullYear()
        && (historyGrouping === 'year' || starts.getMonth() === historyPeriod.getMonth());
    }).sort((a, b) => b.startsAt.localeCompare(a.startsAt))) {
      const date = new Date(event.startsAt);
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      let group = groups.get(key);
      if (!group) {
        group = { key, label: date.toLocaleDateString('en-CA', { month: 'long' }), events: [] };
        groups.set(key, group);
      }
      group.events.push(event);
    }
    return [...groups.values()];
  }, [events, today, historyGrouping, historyPeriod]);

  const currentOffset = useRef(0);

  function snapTo(y: number) {
    if (y === calendarHeight && currentOffset.current >= calendarHeight) return;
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
    currentOffset.current = offset;
    if (offset >= calendarHeight) {
      pendingSnap.current = null;
      return;
    }
    const target = calendarSnapTarget(offset, calendarHeight, velocity);
    if (target !== null && Math.abs(offset - target) > 2) {
      if (target === calendarHeight && offset >= calendarHeight) return;
      snapTo(target);
    }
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
    {showHistory ? <ScrollView key="history" contentContainerStyle={styles.historyContent} showsVerticalScrollIndicator={false}>
      <View style={styles.historyToolbar}><Text style={styles.historyLabel}>Group past shows by</Text><View style={styles.historyChoices}>{(['month', 'year'] as const).map((grouping) => <Pressable key={grouping} accessibilityRole="button" accessibilityState={{ selected: historyGrouping === grouping }} onPress={() => setHistoryGrouping(grouping)} style={[styles.historyChoice, historyGrouping === grouping && styles.historyChoiceSelected]}><Text style={[styles.historyChoiceText, historyGrouping === grouping && styles.historyChoiceTextSelected]}>{grouping === 'month' ? 'Month' : 'Year'}</Text></Pressable>)}</View></View>
      <PeriodNavigator value={historyPeriod} mode={historyGrouping} onChange={setHistoryPeriod} />
      {historyGroups.length ? historyGroups.map((group) => <View key={group.key}>{historyGrouping === 'year' ? <Text accessibilityRole="header" style={styles.historyHeading}>{group.label}</Text> : null}{group.events.map((event) => <EventCard key={event.id} event={event} />)}</View>) : <Text style={styles.empty}>No past shows in {historyGrouping === 'year' ? historyPeriod.getFullYear() : historyPeriod.toLocaleDateString('en-CA', { month: 'long', year: 'numeric' })}.</Text>}
    </ScrollView> : <ScrollView
      key="upcoming"
      ref={scroll}
      contentInsetAdjustmentBehavior="never"
      onLayout={(event) => setViewportHeight(event.nativeEvent.layout.height)}
      contentContainerStyle={{ minHeight: viewportHeight + calendarHeight }}
      stickyHeaderIndices={[1]}
      showsVerticalScrollIndicator={false}
      scrollEventThrottle={16}
      decelerationRate="normal"
      onScroll={(event) => {
        const y = event.nativeEvent.contentOffset.y;
        currentOffset.current = y;
        if (calendarHeight && pendingSnap.current === null) {
          const next = y < calendarHeight - 1;
          if (isExpandedRef.current !== next) {
            isExpandedRef.current = next;
            setExpanded(next);
          }
        }
      }}
      onScrollBeginDrag={(event) => {
        if (pendingSnap.current !== null) {
          pendingSnap.current = null;
          scroll.current?.scrollTo({ y: event.nativeEvent.contentOffset.y, animated: false });
        }
      }}
      onScrollEndDrag={(event) => {
        const velocity = event.nativeEvent.velocity?.y ?? 0;
        if (velocity < -0.2) {
          pendingSnap.current = null;
          return;
        }
        settle(event, velocity);
      }}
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
        <PeriodNavigator value={viewed} onChange={setCalendarPeriod} />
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
        hitSlop={{ top: 8, bottom: 8, left: 40, right: 40 }}
        onPress={() => snapTo(expanded ? calendarHeight : 0)}
        style={styles.handle}
      ><VectorIcon name={expanded ? 'up' : 'down'} color={colors.accent} /></Pressable>
      <View style={styles.events}>
        {visible.length ? visible.map((event) => <View key={event.id} onLayout={(layout) => { eventPositions.current[event.id] = layout.nativeEvent.layout.y; }}><EventCard event={event} /></View>) : <Text style={styles.empty}>No upcoming shows.</Text>}
      </View>
    </ScrollView>}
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
  handle: { height: 32, backgroundColor: 'transparent', alignItems: 'center', justifyContent: 'center', borderBottomWidth: 0 },
  events: { paddingBottom: 96 },
  historyContent: { paddingBottom: 96 },
  historyToolbar: { paddingHorizontal: 12, minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12 },
  historyLabel: { color: colors.muted, fontSize: 12, flex: 1 },
  historyChoices: { flexDirection: 'row', gap: 4 },
  historyChoice: { minHeight: 44, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent' },
  historyChoiceSelected: { borderBottomColor: colors.accent },
  historyChoiceText: { color: colors.muted, fontSize: 13 },
  historyChoiceTextSelected: { color: colors.accent, fontWeight: '600' },
  historyHeading: { color: colors.text, fontSize: 14, fontWeight: '600', paddingHorizontal: 12, paddingVertical: 12 },
  empty: { color: colors.muted, fontSize: 14, paddingVertical: 12, paddingHorizontal: 12 },
  fab: { position: 'absolute', bottom: 24, right: 20, width: 56, height: 56, borderRadius: 28, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', elevation: 8 },
});
