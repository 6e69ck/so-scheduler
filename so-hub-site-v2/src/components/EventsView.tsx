import { useMemo, useState } from 'react';
import { CalendarDays, Check, ChevronLeft, ChevronRight, Eye, EyeOff, MapPin, Plus, Users, X } from 'lucide-react';
import type { HubApiClient } from '../lib/api';
import { staffingBadgeClass, torontoDate, torontoDayKey, torontoTime } from '../lib/format';
import type { Event, RosterMember, Show, User } from '../lib/types';
import { ShowEditorModal } from './ShowEditorModal';

export function EventsView({
  currentUser,
  events,
  shows,
  users,
  token,
  api,
  onRsvp,
  onOpenEvent,
  onChanged,
}: {
  currentUser: User;
  events: Event[];
  shows: Show[];
  users: RosterMember[];
  token: string;
  api: HubApiClient;
  onRsvp: (eventId: string, response: 'going' | 'no') => Promise<void>;
  onOpenEvent: (eventId: string) => void;
  onChanged: () => Promise<void>;
}) {
  const [historyMode, setHistoryMode] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(true);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [monthCursor, setMonthCursor] = useState(() => {
    const today = torontoDayKey(new Date());
    const [y, m] = today.split('-').map(Number);
    return { year: y || 2026, month: (m || 1) - 1 };
  });
  const [periodMonth, setPeriodMonth] = useState(() => torontoDayKey(new Date()).slice(0, 7));
  const [createOpen, setCreateOpen] = useState(false);

  const isAdmin = currentUser.role === 'admin';

  const visibleEvents = useMemo(() => {
    const nowIso = new Date().toISOString();
    const base = [...events].sort((a, b) => (historyMode ? Date.parse(b.startsAt) - Date.parse(a.startsAt) : Date.parse(a.startsAt) - Date.parse(b.startsAt)));
    if (historyMode) {
      return base.filter((ev) => ev.endsAt < nowIso && (!periodMonth || torontoDayKey(ev.startsAt).startsWith(periodMonth)));
    }
    const upcoming = base.filter((ev) => ev.endsAt >= nowIso);
    if (selectedDay) {
      return upcoming.filter((ev) => torontoDayKey(ev.startsAt) === selectedDay);
    }
    return upcoming;
  }, [events, historyMode, periodMonth, selectedDay]);

  const eventDays = useMemo(() => {
    const set = new Set<string>();
    for (const ev of events) {
      set.add(torontoDayKey(ev.startsAt));
    }
    return set;
  }, [events]);

  const { year, month } = monthCursor;
  const firstWeekday = new Date(Date.UTC(year, month, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const monthLabel = new Intl.DateTimeFormat('en-CA', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(year, month, 1)));

  function shiftMonth(delta: number) {
    const d = new Date(Date.UTC(year, month + delta, 1));
    setMonthCursor({ year: d.getUTCFullYear(), month: d.getUTCMonth() });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-base font-semibold text-[#cdd6f4]">{historyMode ? 'Past Shows' : 'Upcoming Shows'}</h2>
          <button
            type="button"
            onClick={() => { setHistoryMode(!historyMode); setSelectedDay(null); }}
            title={historyMode ? 'Show upcoming & calendar' : 'Show past shows'}
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold ${historyMode ? 'border-[#cba6f7] bg-[#cba6f7] text-[#11111b]' : 'border-[#313244] bg-[#181825] text-[#a6adc8]'}`}
          >
            {historyMode ? <EyeOff size={14} /> : <Eye size={14} />} History
          </button>
        </div>

        <div className="flex items-center gap-2">
          {!historyMode ? (
            <button
              type="button"
              onClick={() => setCalendarOpen(!calendarOpen)}
              className="inline-flex items-center gap-1 rounded border border-[#313244] bg-[#181825] px-2.5 py-1.5 text-xs text-[#cdd6f4]"
            >
              <CalendarDays size={14} /> {calendarOpen ? 'Hide Calendar' : 'Calendar'}
            </button>
          ) : null}
          {isAdmin ? (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1 rounded-full bg-[#cba6f7] px-3.5 py-1.5 text-xs font-bold text-[#11111b]"
            >
              <Plus size={14} /> New Show
            </button>
          ) : null}
        </div>
      </div>

      {historyMode ? (
        <div className="flex flex-wrap items-center gap-2 rounded border border-[#313244] bg-[#181825] p-3">
          <label className="text-xs text-[#a6adc8]">Filter month:</label>
          <input
            type="month"
            value={periodMonth}
            onChange={(e) => setPeriodMonth(e.target.value)}
            className="rounded border border-[#313244] bg-[#1e1e2e] px-2.5 py-1 text-xs text-[#cdd6f4]"
          />
          {periodMonth ? (
            <button type="button" onClick={() => setPeriodMonth('')} className="text-xs text-[#cba6f7]">All past</button>
          ) : null}
        </div>
      ) : calendarOpen ? (
        <div className="rounded-md border border-[#313244] bg-[#181825] p-3">
          <div className="mb-2 flex items-center justify-between">
            <button type="button" onClick={() => shiftMonth(-1)} className="rounded p-1 text-[#a6adc8] hover:bg-[#313244]">
              <ChevronLeft size={16} />
            </button>
            <span className="text-xs font-semibold text-[#cdd6f4]">{monthLabel}</span>
            <button type="button" onClick={() => shiftMonth(1)} className="rounded p-1 text-[#a6adc8] hover:bg-[#313244]">
              <ChevronRight size={16} />
            </button>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-[10px] text-[#a6adc8]">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <div key={d} className="py-1">{d}</div>)}
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-xs">
            {Array.from({ length: firstWeekday }).map((_, i) => <div key={`empty-${i}`} />)}
            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const dayNum = idx + 1;
              const key = `${year}-${String(month + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
              const hasEvent = eventDays.has(key);
              const isSelected = selectedDay === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSelectedDay(isSelected ? null : key)}
                  className={`relative rounded py-1.5 transition ${isSelected ? 'bg-[#cba6f7] font-bold text-[#11111b]' : 'text-[#cdd6f4] hover:bg-[#313244]'}`}
                >
                  {dayNum}
                  {hasEvent ? <span className={`mx-auto mt-0.5 block h-1 w-1 rounded-full ${isSelected ? 'bg-[#11111b]' : 'bg-[#cba6f7]'}`} /> : null}
                </button>
              );
            })}
          </div>
          {selectedDay ? (
            <div className="mt-2 flex items-center justify-between border-t border-[#313244] pt-2 text-xs text-[#a6adc8]">
              <span>Showing {selectedDay}</span>
              <button type="button" onClick={() => setSelectedDay(null)} className="text-[#cba6f7]">Clear date</button>
            </div>
          ) : null}
        </div>
      ) : null}

      {visibleEvents.length === 0 ? (
        <div className="rounded border border-[#313244] bg-[#181825] p-6 text-center text-sm text-[#a6adc8]">
          No shows found for this view.
        </div>
      ) : (
        <div className="space-y-2.5">
          {visibleEvents.map((ev) => {
            const isGoing = ev.goingUserIds.includes(currentUser.id);
            const isNo = ev.noUserIds.includes(currentUser.id);
            return (
              <div key={ev.id} className="border-y border-[#313244] bg-[#181825] p-4 sm:rounded-md sm:border">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <button type="button" onClick={() => onOpenEvent(ev.id)} className="text-left">
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-semibold text-[#cdd6f4] hover:text-[#cba6f7]">{ev.title}</h3>
                      {ev.status === 'draft' ? <span className="rounded bg-[#f9e2af]/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#f9e2af]">Draft</span> : null}
                    </div>
                    <p className="mt-0.5 text-xs text-[#cdd6f4]">
                      {torontoDate(ev.startsAt)} · {torontoTime(ev.startsAt)}–{torontoTime(ev.endsAt)}
                    </p>
                    {ev.location ? (
                      <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-[#a6adc8]">
                        <MapPin size={12} /> {ev.location}
                      </p>
                    ) : null}
                  </button>
                  <span className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-xs font-semibold ${staffingBadgeClass(ev.goingUserIds.length, ev.capacity)}`}>
                    <Users size={12} /> ({ev.goingUserIds.length}/{ev.capacity || 0})
                  </span>
                </div>

                <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#313244] pt-2.5">
                  <button type="button" onClick={() => onOpenEvent(ev.id)} className="text-xs font-semibold text-[#cba6f7] hover:underline">
                    Details & Roster →
                  </button>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => { void onRsvp(ev.id, 'going'); }}
                      className={`inline-flex items-center gap-1 rounded px-3 py-1.5 text-xs font-semibold ${isGoing ? 'bg-[#cba6f7] text-[#11111b]' : 'border border-[#313244] bg-[#1e1e2e] text-[#cdd6f4]'}`}
                    >
                      <Check size={13} /> Going
                    </button>
                    <button
                      type="button"
                      onClick={() => { void onRsvp(ev.id, 'no'); }}
                      className={`inline-flex items-center gap-1 rounded px-3 py-1.5 text-xs font-semibold ${isNo ? 'border border-[#f38ba8]/60 bg-[#f38ba8]/20 text-[#f38ba8]' : 'border border-[#313244] bg-[#1e1e2e] text-[#cdd6f4]'}`}
                    >
                      <X size={13} /> No
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {createOpen ? (
        <ShowEditorModal
          mode="create"
          allShows={shows}
          users={users}
          onClose={() => setCreateOpen(false)}
          onSave={async ({ showPatch, hubStatus, hubDescription }) => {
            const { show } = await api.createShow(token, showPatch);
            await api.createEvent(token, {
              sourceShowId: show._id,
              status: hubStatus,
              description: hubDescription,
            });
            await onChanged();
          }}
        />
      ) : null}
    </div>
  );
}
