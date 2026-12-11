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
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [periodMonth, setPeriodMonth] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });
  const [createOpen, setCreateOpen] = useState(false);

  const isAdmin = currentUser.role === 'admin';
  const nowIso = new Date().toISOString();

  const visibleEvents = useMemo(() => {
    const base = [...events].sort((a, b) => (historyMode ? Date.parse(b.startsAt) - Date.parse(a.startsAt) : Date.parse(a.startsAt) - Date.parse(b.startsAt)));
    if (historyMode) {
      return base.filter((ev) => ev.endsAt < nowIso && (!periodMonth || torontoDayKey(ev.startsAt).startsWith(periodMonth)));
    }
    const upcoming = base.filter((ev) => ev.endsAt >= nowIso);
    if (selectedDay) {
      return upcoming.filter((ev) => torontoDayKey(ev.startsAt) === selectedDay);
    }
    return upcoming;
  }, [events, historyMode, nowIso, periodMonth, selectedDay]);

  const eventDays = useMemo(() => {
    const set = new Set<string>();
    for (const ev of events) {
      set.add(torontoDayKey(ev.startsAt));
    }
    return set;
  }, [events]);

  const year = monthCursor.getFullYear();
  const month = monthCursor.getMonth();
  const firstWeekday = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const monthLabel = new Intl.DateTimeFormat('en-CA', { month: 'long', year: 'numeric' }).format(monthCursor);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-base font-semibold text-[#f5f4ed]">{historyMode ? 'Past Shows' : 'Upcoming Shows'}</h2>
          <button
            type="button"
            onClick={() => { setHistoryMode(!historyMode); setSelectedDay(null); }}
            title={historyMode ? 'Show upcoming & calendar' : 'Show past shows'}
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold ${historyMode ? 'border-[#55d6a2] bg-[#55d6a2] text-[#092017]' : 'border-white/15 bg-[#112320] text-[#9eafac]'}`}
          >
            {historyMode ? <EyeOff size={14} /> : <Eye size={14} />} History
          </button>
        </div>

        <div className="flex items-center gap-2">
          {!historyMode ? (
            <button
              type="button"
              onClick={() => setCalendarOpen(!calendarOpen)}
              className="inline-flex items-center gap-1 rounded border border-white/15 bg-[#112320] px-2.5 py-1.5 text-xs text-[#dce6e0]"
            >
              <CalendarDays size={14} /> {calendarOpen ? 'Hide Calendar' : 'Calendar'}
            </button>
          ) : null}
          {isAdmin ? (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1 rounded-full bg-[#55d6a2] px-3.5 py-1.5 text-xs font-bold text-[#092017]"
            >
              <Plus size={14} /> New Show
            </button>
          ) : null}
        </div>
      </div>

      {historyMode ? (
        <div className="flex flex-wrap items-center gap-2 rounded border border-white/10 bg-[#112320] p-3">
          <label className="text-xs text-[#9eafac]">Filter month:</label>
          <input
            type="month"
            value={periodMonth}
            onChange={(e) => setPeriodMonth(e.target.value)}
            className="rounded border border-white/15 bg-[#0b1716] px-2.5 py-1 text-xs text-[#f5f4ed]"
          />
          {periodMonth ? (
            <button type="button" onClick={() => setPeriodMonth('')} className="text-xs text-[#55d6a2]">All past</button>
          ) : null}
        </div>
      ) : calendarOpen ? (
        <div className="rounded-md border border-white/10 bg-[#112320] p-3">
          <div className="mb-2 flex items-center justify-between">
            <button type="button" onClick={() => setMonthCursor(new Date(year, month - 1, 1))} className="rounded p-1 text-[#9eafac] hover:bg-white/5">
              <ChevronLeft size={16} />
            </button>
            <span className="text-xs font-semibold text-[#f5f4ed]">{monthLabel}</span>
            <button type="button" onClick={() => setMonthCursor(new Date(year, month + 1, 1))} className="rounded p-1 text-[#9eafac] hover:bg-white/5">
              <ChevronRight size={16} />
            </button>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-[10px] text-[#70827e]">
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
                  className={`relative rounded py-1.5 transition ${isSelected ? 'bg-[#55d6a2] font-bold text-[#092017]' : 'text-[#dce6e0] hover:bg-white/5'}`}
                >
                  {dayNum}
                  {hasEvent ? <span className={`mx-auto mt-0.5 block h-1 w-1 rounded-full ${isSelected ? 'bg-[#092017]' : 'bg-[#55d6a2]'}`} /> : null}
                </button>
              );
            })}
          </div>
          {selectedDay ? (
            <div className="mt-2 flex items-center justify-between border-t border-white/10 pt-2 text-xs text-[#9eafac]">
              <span>Showing {selectedDay}</span>
              <button type="button" onClick={() => setSelectedDay(null)} className="text-[#55d6a2]">Clear date</button>
            </div>
          ) : null}
        </div>
      ) : null}

      {visibleEvents.length === 0 ? (
        <div className="rounded border border-white/10 bg-[#112320] p-6 text-center text-sm text-[#9eafac]">
          No shows found for this view.
        </div>
      ) : (
        <div className="space-y-2.5">
          {visibleEvents.map((ev) => {
            const isGoing = ev.goingUserIds.includes(currentUser.id);
            const isNo = ev.noUserIds.includes(currentUser.id);
            return (
              <div key={ev.id} className="border-y border-white/10 bg-[#112320] p-4 sm:rounded-md sm:border">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <button type="button" onClick={() => onOpenEvent(ev.id)} className="text-left">
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-semibold text-[#f5f4ed] hover:text-[#55d6a2]">{ev.title}</h3>
                      {ev.status === 'draft' ? <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-200">Draft</span> : null}
                    </div>
                    <p className="mt-0.5 text-xs text-[#d5dfd6]">
                      {torontoDate(ev.startsAt)} · {torontoTime(ev.startsAt)}–{torontoTime(ev.endsAt)}
                    </p>
                    {ev.location ? (
                      <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-[#9eafac]">
                        <MapPin size={12} /> {ev.location}
                      </p>
                    ) : null}
                  </button>
                  <span className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-xs font-semibold ${staffingBadgeClass(ev.goingUserIds.length, ev.capacity)}`}>
                    <Users size={12} /> ({ev.goingUserIds.length}/{ev.capacity || 0})
                  </span>
                </div>

                <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/10 pt-2.5">
                  <button type="button" onClick={() => onOpenEvent(ev.id)} className="text-xs font-semibold text-[#55d6a2] hover:underline">
                    Details & Roster →
                  </button>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => { void onRsvp(ev.id, 'going'); }}
                      className={`inline-flex items-center gap-1 rounded px-3 py-1.5 text-xs font-semibold ${isGoing ? 'bg-[#55d6a2] text-[#092017]' : 'border border-white/15 bg-[#0b1716] text-[#dce6e0]'}`}
                    >
                      <Check size={13} /> Going
                    </button>
                    <button
                      type="button"
                      onClick={() => { void onRsvp(ev.id, 'no'); }}
                      className={`inline-flex items-center gap-1 rounded px-3 py-1.5 text-xs font-semibold ${isNo ? 'border border-rose-400/50 bg-rose-500/25 text-rose-200' : 'border border-white/15 bg-[#0b1716] text-[#dce6e0]'}`}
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
