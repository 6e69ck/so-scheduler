import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bell, CalendarDays, Home, Loader2, Receipt, RefreshCw, Settings, User as UserIcon, Users } from 'lucide-react';
import { ApiError, HubApiClient, TOKEN_KEY } from '../lib/api';
import type { ActiveShow, Bootstrap, HubNotification, Show } from '../lib/types';
import { AuthScreen } from './AuthScreen';
import { EventDetailsModal } from './EventDetailsModal';
import { EventsView } from './EventsView';
import { HomeView } from './HomeView';
import { ManagementView } from './ManagementView';
import { MemberProfileModal } from './MemberProfileModal';
import { NotificationsView } from './NotificationsView';
import { ProfileView } from './ProfileView';
import { ReceiptsView } from './ReceiptsView';
import { SettingsView } from './SettingsView';

type Tab = 'home' | 'notifications' | 'events' | 'receipts' | 'management' | 'profile' | 'settings';

function isActiveStatus(status: string): boolean {
  return status === 'active' || status === 'approved';
}

export default function HubApp({ apiBase = '' }: { apiBase?: string }) {
  const api = useMemo(() => new HubApiClient(apiBase), [apiBase]);
  const [token, setToken] = useState<string | null>(null);
  const [booting, setBooting] = useState(true);
  const [data, setData] = useState<Bootstrap | null>(null);
  const [activeShow, setActiveShow] = useState<ActiveShow | null>(null);
  const [shows, setShows] = useState<Show[]>([]);
  const [restrictedUser, setRestrictedUser] = useState<Bootstrap['currentUser'] | null>(null);
  const [offline, setOffline] = useState(false);
  const [authNotice, setAuthNotice] = useState('');
  const [tab, setTab] = useState<Tab>('home');
  const [refreshing, setRefreshing] = useState(false);
  const [bannerError, setBannerError] = useState('');
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [pfpByUserId, setPfpByUserId] = useState<Record<string, string | null>>({});
  const requestedPfpIds = useRef<Set<string>>(new Set());

  const loadAuthenticated = useCallback(async (authToken: string) => {
    setOffline(false);
    setRestrictedUser(null);
    setAuthNotice('');
    try {
      const { user } = await api.me(authToken);
      if (!isActiveStatus(user.status)) {
        setRestrictedUser(user);
        setData(null);
        return;
      }
      const boot = await api.bootstrap(authToken);
      setData(boot);
      requestedPfpIds.current.add(boot.currentUser.id);
      setPfpByUserId((prev) => ({ ...prev, [boot.currentUser.id]: boot.currentUser.pfp ?? null }));

      const [activeRes, showsRes] = await Promise.all([
        api.activeShow(authToken).catch(() => ({ show: null })),
        boot.currentUser.role === 'admin' ? api.listShows(authToken).catch(() => ({ shows: [] })) : Promise.resolve({ shows: [] }),
      ]);
      setActiveShow(activeRes.show);
      setShows(showsRes.shows);
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        localStorage.removeItem(TOKEN_KEY);
        setToken(null);
        setData(null);
        setAuthNotice(err.status === 401 ? 'Your session expired. Please sign in again.' : err.message);
        return;
      }
      setOffline(true);
    }
  }, [api]);

  useEffect(() => {
    const saved = typeof window !== 'undefined' ? localStorage.getItem(TOKEN_KEY) : null;
    if (!saved) {
      setBooting(false);
      return;
    }
    setToken(saved);
    void loadAuthenticated(saved).finally(() => setBooting(false));
  }, [loadAuthenticated]);

  // Fetch visible author/attendee avatars on demand
  useEffect(() => {
    if (!token || !data) return;
    const neededIds = new Set<string>();
    for (const post of data.posts) neededIds.add(post.authorId);
    for (const ev of data.events) {
      for (const uid of ev.goingUserIds.slice(0, 3)) neededIds.add(uid);
    }
    const missing = [...neededIds].filter(
      (id) => !requestedPfpIds.current.has(id) && data.users.some((u) => u.id === id),
    );
    if (!missing.length) return;
    for (const id of missing.slice(0, 12)) {
      requestedPfpIds.current.add(id);
      api.memberProfile(token, id)
        .then((res) => setPfpByUserId((prev) => ({ ...prev, [id]: res.user.pfp })))
        .catch(() => {});
    }
  }, [token, data, api]);

  async function refresh() {
    if (!token) return;
    setRefreshing(true);
    await loadAuthenticated(token);
    setRefreshing(false);
  }

  async function handleLogin(email: string, password: string) {
    const res = await api.login(email, password);
    localStorage.setItem(TOKEN_KEY, res.token);
    setToken(res.token);
    await loadAuthenticated(res.token);
  }

  async function handleRegister(input: Parameters<HubApiClient['register']>[0]) {
    const res = await api.register(input);
    localStorage.setItem(TOKEN_KEY, res.token);
    setToken(res.token);
    await loadAuthenticated(res.token);
  }

  function logout() {
    localStorage.removeItem(TOKEN_KEY);
    requestedPfpIds.current.clear();
    setPfpByUserId({});
    setToken(null);
    setData(null);
    setRestrictedUser(null);
    setOffline(false);
    setActiveShow(null);
    setShows([]);
    setTab('home');
  }

  async function handleRsvp(eventId: string, response: 'going' | 'no') {
    if (!token || !data) return;
    const prevEvents = data.events;
    const uid = data.currentUser.id;
    setData((curr) => curr ? {
      ...curr,
      events: curr.events.map((ev) => ev.id !== eventId ? ev : {
        ...ev,
        goingUserIds: response === 'going' ? [...ev.goingUserIds.filter((id) => id !== uid), uid] : ev.goingUserIds.filter((id) => id !== uid),
        noUserIds: response === 'no' ? [...ev.noUserIds.filter((id) => id !== uid), uid] : ev.noUserIds.filter((id) => id !== uid),
      }),
    } : curr);
    try {
      const res = await api.rsvp(token, eventId, response);
      setData((curr) => curr ? {
        ...curr,
        events: curr.events.map((ev) => (ev.id === eventId ? res.event : ev)),
      } : curr);
    } catch (err) {
      setData((curr) => curr ? { ...curr, events: prevEvents } : curr);
      setBannerError(err instanceof Error ? err.message : 'Could not save RSVP.');
    }
  }

  async function handleOpenNotice(notice: HubNotification) {
    if (!token || !data) return;
    if (!notice.readAt) {
      setData((curr) => curr ? {
        ...curr,
        notifications: curr.notifications.map((n) => (n.id === notice.id ? { ...n, readAt: new Date().toISOString() } : n)),
      } : curr);
      api.markNotificationRead(token, notice.id).catch(() => {});
    }
    if (notice.eventId) {
      setSelectedEventId(notice.eventId);
    } else if (notice.type === 'event') {
      setTab('events');
    } else {
      setTab('home');
    }
  }

  if (booting) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-sm text-[#a6adc8]">
        <Loader2 className="animate-spin text-[#cba6f7]" />
        Checking your session…
      </div>
    );
  }

  if (offline && token && !data) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <h2 className="text-lg font-semibold text-[#cdd6f4]">Can&apos;t reach server</h2>
        <p className="mt-2 text-sm text-[#a6adc8]">Your sign-in is saved. Try again when the server is reachable.</p>
        <div className="mt-5 flex justify-center gap-3">
          <button type="button" onClick={() => { void refresh(); }} className="rounded bg-[#cba6f7] px-5 py-2 text-xs font-bold text-[#11111b]">Try again</button>
          <button type="button" onClick={logout} className="rounded border border-[#313244] bg-[#313244] px-4 py-2 text-xs text-[#cdd6f4]">Sign out</button>
        </div>
      </div>
    );
  }

  if (restrictedUser) {
    const suspended = ['suspended', 'rejected'].includes(restrictedUser.status);
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <h2 className="text-lg font-semibold text-[#cdd6f4]">
          {suspended
            ? 'Your account has been suspended, please contact an admin if you believe this is incorrect.'
            : 'Please wait for admin approval'}
        </h2>
        <p className="mt-2 text-sm text-[#a6adc8]">You can check again later or sign out.</p>
        <div className="mt-5 flex justify-center gap-3">
          <button type="button" onClick={() => { void refresh(); }} className="rounded bg-[#cba6f7] px-5 py-2 text-xs font-bold text-[#11111b]">Check again</button>
          <button type="button" onClick={logout} className="rounded border border-[#313244] bg-[#313244] px-4 py-2 text-xs text-[#cdd6f4]">Sign out</button>
        </div>
      </div>
    );
  }

  if (!token || !data) {
    return <AuthScreen notice={authNotice} onLogin={handleLogin} onRegister={handleRegister} />;
  }

  const isAdmin = data.currentUser.role === 'admin';
  const unreadCount = data.notifications.filter((n) => !n.readAt).length;

  const navItems: { id: Tab; label: string; icon: typeof Home; badge?: number }[] = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'notifications', label: 'Notifications', icon: Bell, badge: unreadCount },
    { id: 'events', label: 'Shows', icon: CalendarDays },
    { id: 'receipts', label: isAdmin ? 'Accounting' : 'Receipts', icon: Receipt },
    ...(isAdmin ? [{ id: 'management' as Tab, label: 'Management', icon: Users }] : []),
    ...(isAdmin ? [{ id: 'settings' as Tab, label: 'Settings', icon: Settings }] : []),
    { id: 'profile', label: 'Profile', icon: UserIcon },
  ];

  return (
    <div className="mx-auto max-w-6xl px-0 pb-24 sm:px-6 sm:pb-10">
      <div className="flex items-center justify-between border-b border-[#313244] bg-[#181825] px-4 py-3 sm:mb-6 sm:rounded-md sm:border">
        <div className="flex items-center gap-2.5">
          <button type="button" onClick={() => setTab('profile')} className="flex items-center gap-2.5 text-left">
            {data.currentUser.pfp ? (
              <img src={data.currentUser.pfp} alt={data.currentUser.displayName} className="h-8 w-8 rounded-full object-cover" />
            ) : (
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#313244] text-xs font-bold text-[#cba6f7]">
                {data.currentUser.displayName.slice(0, 1).toUpperCase()}
              </div>
            )}
            <div>
              <p className="text-sm font-semibold text-[#cdd6f4]">{data.currentUser.displayName}</p>
              <p className="text-[11px] text-[#a6adc8]">{isAdmin ? 'Administrator' : 'Team Member'}</p>
            </div>
          </button>
        </div>

        <button
          type="button"
          onClick={() => { void refresh(); }}
          disabled={refreshing}
          aria-label="Refresh"
          className="inline-flex items-center gap-1.5 rounded border border-[#313244] bg-[#1e1e2e] px-3 py-1.5 text-xs text-[#cdd6f4] hover:border-[#cba6f7]/50"
        >
          <RefreshCw size={13} className={refreshing ? 'animate-spin text-[#cba6f7]' : ''} /> Refresh
        </button>
      </div>

      {bannerError ? (
        <div role="alert" className="mx-4 my-3 flex items-center justify-between rounded border border-[#f38ba8]/40 bg-[#f38ba8]/10 px-3 py-2 text-xs text-[#f38ba8] sm:mx-0">
          <span>{bannerError}</span>
          <button type="button" onClick={() => setBannerError('')} className="font-semibold">Dismiss</button>
        </div>
      ) : null}

      <div className="grid items-start gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
        <aside className="hidden lg:sticky lg:top-6 lg:block">
          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex w-full items-center justify-between rounded-md px-3.5 py-2.5 text-sm font-medium transition ${
                    active ? 'bg-[#313244] text-[#cba6f7]' : 'text-[#a6adc8] hover:bg-[#181825] hover:text-[#cdd6f4]'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon size={17} /> {item.label}
                  </span>
                  {item.badge ? (
                    <span className="rounded-full bg-[#cba6f7] px-1.5 py-0.5 text-[10px] font-bold text-[#11111b]">{item.badge}</span>
                  ) : null}
                </button>
              );
            })}
          </nav>
        </aside>

        <main className="min-w-0 px-3 pt-4 sm:px-0 sm:pt-0">
          {tab === 'home' ? (
            <HomeView
              currentUser={data.currentUser}
              users={data.users}
              posts={data.posts}
              events={data.events}
              activeShow={activeShow}
              pfpByUserId={pfpByUserId}
              token={token}
              api={api}
              onRsvp={handleRsvp}
              onOpenEvent={(id) => setSelectedEventId(id)}
              onOpenMember={(id) => setSelectedMemberId(id)}
              onCreatePost={async (payload) => {
                await api.createPost(token, payload);
                await refresh();
              }}
              onUpdatePost={async (postId, payload) => {
                await api.updatePost(token, postId, payload);
                await refresh();
              }}
              onDeletePost={async (postId) => {
                await api.deletePost(token, postId);
                await refresh();
              }}
            />
          ) : null}

          {tab === 'notifications' ? (
            <NotificationsView notifications={data.notifications} onOpenNotice={(n) => { void handleOpenNotice(n); }} />
          ) : null}

          {tab === 'events' ? (
            <EventsView
              currentUser={data.currentUser}
              events={data.events}
              shows={shows}
              users={data.users}
              token={token}
              api={api}
              onRsvp={handleRsvp}
              onOpenEvent={(id) => setSelectedEventId(id)}
              onChanged={refresh}
            />
          ) : null}

          {tab === 'receipts' ? (
            <ReceiptsView currentUser={data.currentUser} token={token} api={api} />
          ) : null}

          {tab === 'management' ? (
            <ManagementView
              currentUser={data.currentUser}
              token={token}
              api={api}
              onOpenSettings={() => setTab('settings')}
            />
          ) : null}

          {tab === 'profile' ? (
            <ProfileView
              currentUser={data.currentUser}
              onSaveProfile={async (patch) => {
                await api.updateProfile(token, patch);
                await refresh();
              }}
              onOpenSettings={() => setTab('settings')}
              onLogout={logout}
            />
          ) : null}

          {tab === 'settings' ? (
            <SettingsView currentUser={data.currentUser} token={token} api={api} />
          ) : null}
        </main>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-40 flex items-center justify-around border-t border-[#313244] bg-[#181825] py-2 lg:hidden">
        {navItems.filter((item) => item.id !== 'settings').map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`relative flex flex-col items-center gap-0.5 px-2 py-1 text-[10px] font-semibold ${active ? 'text-[#cba6f7]' : 'text-[#a6adc8]'}`}
            >
              <Icon size={18} />
              <span>{item.label}</span>
              {item.badge ? (
                <span className="absolute right-1 top-0 rounded-full bg-[#cba6f7] px-1 text-[9px] font-bold text-[#11111b]">{item.badge}</span>
              ) : null}
            </button>
          );
        })}
      </nav>

      <EventDetailsModal
        eventId={selectedEventId}
        token={token}
        api={api}
        currentUser={data.currentUser}
        allShows={shows}
        users={data.users}
        onClose={() => setSelectedEventId(null)}
        onRsvp={handleRsvp}
        onOpenMember={(id) => setSelectedMemberId(id)}
        onChanged={refresh}
      />

      <MemberProfileModal
        memberId={selectedMemberId}
        token={token}
        api={api}
        onClose={() => setSelectedMemberId(null)}
      />
    </div>
  );
}
