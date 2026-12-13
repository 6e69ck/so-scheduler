import type { ActiveShow, Bootstrap, CreateEventInput, Event, EventDetails, Invoice, McpConfigResponse, McpScope, McpTokenRecord, MemberProfile, Notification as HubNotification, Post, PostAttachment, Show, Transaction, User } from './data';
import { ApiClient, ApiError } from './api-client';

export const TOKEN_KEY = 'so_hub_token';
const USER_KEY = 'so_hub_user'; // Remove obsolete cached profiles; never use them to grant access.
export type SessionState =
  | { status: 'loading' }
  | { status: 'signedOut'; message?: string }
  | { status: 'error'; message: string }
  | { status: 'offline'; token: string }
  | { status: 'restricted'; token: string; currentUser: User }
  | { status: 'authenticated'; token: string; data: Bootstrap };
export type Registration = { email: string; password: string; username: string; fullName: string; gender: string; birthdate: string };
export type NewPost = { type: 'info' | 'event'; title: string; description?: string; body: string; attachments?: PostAttachment[]; eventId?: string; event?: { startsAt: string; endsAt: string; location: string; capacity?: number | null; arrivalLeadMinutes?: number | null } };
type Storage = { getItem(key: string): Promise<string | null>; setItem(key: string, value: string): Promise<void>; removeItem(key: string): Promise<void> };

export class HubSession {
  private state: SessionState = { status: 'loading' };
  private revision = 0;
  private writes: Promise<void> = Promise.resolve();
  private listeners = new Set<() => void>();
  private api: ApiClient;
  private storage: Storage;
  constructor(api: ApiClient, storage: Storage) {
    this.api = api;
    this.storage = storage;
  }
  getSnapshot = () => this.state;
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  private update(state: SessionState) { this.state = state; this.listeners.forEach((listener) => listener()); }
  private save(token: string | null, revision: number) {
    this.writes = this.writes.catch(() => {}).then(async () => {
      if (revision !== this.revision) return;
      if (token) await this.storage.setItem(TOKEN_KEY, token);
      else await this.storage.removeItem(TOKEN_KEY);
      await this.storage.removeItem(USER_KEY);
    });
    return this.writes;
  }
  private async failure(error: unknown, revision: number, fallbackToken?: string | null) {
    if (revision !== this.revision) return;
    const message = error instanceof Error ? error.message : 'Unable to verify your session.';
    if (error instanceof ApiError && [401, 403].includes(error.status)) {
      this.update({ status: 'signedOut', message: error.status === 401 ? 'Your session expired. Please sign in again.' : message });
      await this.save(null, revision);
    } else if (error instanceof ApiError && (error.status === 0 || error.status >= 500)) {
      const existingToken = fallbackToken || (this.state.status === 'authenticated' || this.state.status === 'restricted' || this.state.status === 'offline' ? this.state.token : null);
      if (existingToken) this.update({ status: 'offline', token: existingToken });
      else this.update({ status: 'signedOut', message: "Can't reach server" });
    } else this.update({ status: 'error', message });
  }

  restore = async () => {
    const revision = ++this.revision;
    this.update({ status: 'loading' });
    let token: string | null = null;
    try {
      await this.writes;
      token = await this.storage.getItem(TOKEN_KEY);
      if (revision !== this.revision) return;
      if (!token || token.startsWith('mock_')) {
        await this.save(null, revision);
        if (revision === this.revision) this.update({ status: 'signedOut' });
        return;
      }
      const { user } = await this.api.request<{ user: User }>('/auth/me', { token });
      if (revision !== this.revision) return;
      if (!['active', 'approved'].includes(user.status)) { this.update({ status: 'restricted', token, currentUser: user }); return; }
      const data = await this.api.bootstrap(token);
      if (revision === this.revision) this.update({ status: 'authenticated', token, data });
    } catch (error) { await this.failure(error, revision, token); }
  };

  private async authenticate(path: string, body: unknown) {
    const revision = ++this.revision;
    let sessionToken: string | null = null;
    try {
      const response = await this.api.request<{ token: string }>(path, { method: 'POST', body });
      if (!response.token || typeof response.token !== 'string') throw new ApiError('The API did not return a session token.');
      sessionToken = response.token;
      await this.save(sessionToken, revision);
      const { user } = await this.api.request<{ user: User }>('/auth/me', { token: sessionToken });
      if (revision !== this.revision) return;
      if (!['active', 'approved'].includes(user.status)) { this.update({ status: 'restricted', token: sessionToken, currentUser: user }); return; }
      const data = await this.api.bootstrap(sessionToken);
      if (revision !== this.revision) return;
      if (revision === this.revision) this.update({ status: 'authenticated', token: sessionToken, data });
    } catch (error) {
      if (revision === this.revision) {
        if (sessionToken) await this.failure(error, revision, sessionToken);
        // Login failures without a token keep the form and its error visible.
      }
      throw error;
    }
  }
  login = (email: string, password: string) => this.authenticate('/auth/login', { email, password });
  register = (params: Registration) => this.authenticate('/auth/register', params);
  logout = async () => {
    const revision = ++this.revision;
    this.update({ status: 'signedOut' });
    await this.save(null, revision);
  };

  private async mutation<T>(path: string, body: unknown): Promise<{ result: T; revision: number }> {
    const state = this.state;
    if (state.status !== 'authenticated') throw new ApiError('Sign in before continuing.', 401);
    const revision = this.revision;
    try { return { result: await this.api.request<T>(path, { method: 'POST', token: state.token, body }), revision }; }
    catch (error) {
      if (error instanceof ApiError && [401, 403].includes(error.status)) await this.failure(error, revision);
      throw error;
    }
  }
  rsvp = async (eventId: string, response: 'going' | 'no') => {
    const { result, revision } = await this.mutation<{ event: Event }>(`/events/${encodeURIComponent(eventId)}/rsvp`, { response });
    if (revision !== this.revision || this.state.status !== 'authenticated') return;
    this.update({ ...this.state, data: { ...this.state.data, events: this.state.data.events.map((event) => event.id === eventId ? result.event : event) } });
  };
  createPost = async (params: NewPost) => {
    const { result, revision } = await this.mutation<{ post: Post; event?: Event }>('/posts', params);
    if (revision !== this.revision || this.state.status !== 'authenticated') return;
    this.update({ ...this.state, data: { ...this.state.data, posts: [result.post, ...this.state.data.posts], events: result.event ? [result.event, ...this.state.data.events] : this.state.data.events } });
  };
  postDetails = async (postId: string) => (await this.authorized<{ post: Post }>(`/posts/${encodeURIComponent(postId)}`, 'GET')).result.post;
  memberProfile = async (memberId: string) => (await this.authorized<{ user: MemberProfile }>(`/users/${encodeURIComponent(memberId)}/profile`, 'GET')).result.user;
  deletePost = async (postId: string) => {
    const { revision } = await this.authorized<{ success: boolean }>(`/posts/${encodeURIComponent(postId)}`, 'DELETE');
    if (revision === this.revision && this.state.status === 'authenticated') this.update({ ...this.state, data: { ...this.state.data, posts: this.state.data.posts.filter((post) => post.id !== postId), notifications: this.state.data.notifications.filter((item) => item.postId !== postId) } });
  };
  updatePost = async (postId: string, patch: Pick<Post, 'title' | 'description' | 'body'> & { attachments?: PostAttachment[] }) => {
    const { result, revision } = await this.authorized<{ post: Post }>(`/posts/${encodeURIComponent(postId)}`, 'PATCH', patch);
    if (revision === this.revision && this.state.status === 'authenticated') this.update({ ...this.state, data: { ...this.state.data, posts: this.state.data.posts.map((item) => item.id === postId ? result.post : item) } });
    return result.post;
  };
  updateProfile = async (patch: Pick<User, 'displayName' | 'fullName' | 'description' | 'birthdate' | 'gender' | 'phone' | 'pfp'>) => {
    const { result, revision } = await this.authorized<{ user: User }>('/users/me', 'PATCH', patch);
    if (revision === this.revision && this.state.status === 'authenticated') this.update({ ...this.state, data: { ...this.state.data, currentUser: result.user } });
    return result.user;
  };
  getActiveShow = async () => (await this.authorized<{ show: ActiveShow | null }>('/active-show', 'GET')).result.show;
  listShows = async () => (await this.authorized<{ shows: Show[] }>('/shows', 'GET')).result.shows;
  refresh = async () => {
    const { result, revision } = await this.authorized<Bootstrap>('/bootstrap', 'GET');
    if (revision === this.revision && this.state.status === 'authenticated') this.update({ ...this.state, data: result });
  };
  markNotificationRead = async (notificationId: string) => {
    const { result, revision } = await this.authorized<{ notification: HubNotification }>(`/notifications/${encodeURIComponent(notificationId)}/read`, 'PATCH');
    if (revision === this.revision && this.state.status === 'authenticated') this.update({ ...this.state, data: { ...this.state.data, notifications: this.state.data.notifications.map((item) => item.id === notificationId ? result.notification : item) } });
    return result.notification;
  };
  registerPushToken = async (token: string, platform: 'ios' | 'android') => {
    await this.authorized<{ success: boolean }>('/push-tokens', 'POST', { token, platform });
  };
  removePushToken = async (token: string) => {
    await this.authorized<{ success: boolean }>('/push-tokens', 'DELETE', { token });
  };
  managementUsers = async () => (await this.authorized<{ users: User[] }>('/management/users', 'GET')).result.users;
  updateManagedUser = async (id: string, patch: Partial<Pick<User, 'email' | 'username' | 'displayName' | 'fullName' | 'description' | 'birthdate' | 'gender' | 'phone' | 'pfp'>>) => (await this.authorized<{ user: User }>(`/management/users/${encodeURIComponent(id)}`, 'PATCH', patch)).result.user;
  updateManagedAccess = async (id: string, patch: { role: User['role']; status: User['status']; expectedRole: User['role']; expectedStatus: User['status'] }) => (await this.authorized<{ user: User }>(`/management/users/${encodeURIComponent(id)}/access`, 'PATCH', patch)).result.user;
  private async authorized<T>(path: string, method: string, body?: unknown) {
    const state = this.state;
    if (state.status !== 'authenticated') throw new ApiError('Sign in before continuing.', 401);
    const revision = this.revision;
    try { return { result: await this.api.request<T>(path, { method, token: state.token, body }), revision }; }
    catch (error) {
      if (error instanceof ApiError && [401, 403].includes(error.status)) await this.failure(error, revision);
      throw error;
    }
  }
  eventDetails = async (eventId: string) => (await this.authorized<EventDetails>(`/events/${encodeURIComponent(eventId)}`, 'GET')).result;
  createShow = async (params: Partial<Show>) => (await this.authorized<{ show: Show }>('/shows', 'POST', params)).result.show;
  createEvent = async (params: CreateEventInput) => {
    try {
      const { result, revision } = await this.authorized<{ event: Event }>('/events', 'POST', params);
      if (revision === this.revision && this.state.status === 'authenticated') this.update({ ...this.state, data: { ...this.state.data, events: [result.event, ...this.state.data.events] } });
      return result.event;
    } catch (error) {
      // A retry after a lost create response must reuse the source's existing Hub event.
      if (error instanceof ApiError && error.status === 409 && 'sourceShowId' in params && this.state.status === 'authenticated') {
        const revision = this.revision;
        const data = await this.api.bootstrap(this.state.token);
        const existing = data.events.find((event) => event.sourceShowId === params.sourceShowId);
        if (revision === this.revision && this.state.status === 'authenticated') this.update({ ...this.state, data });
        if (existing && revision === this.revision) return existing;
      }
      throw error;
    }
  };
  updateEvent = async (eventId: string, patch: Partial<Event>) => {
    const { result, revision } = await this.authorized<{ event: Event }>(`/events/${encodeURIComponent(eventId)}`, 'PATCH', patch);
    if (revision === this.revision && this.state.status === 'authenticated') this.update({ ...this.state, data: { ...this.state.data, events: this.state.data.events.map((event) => event.id === eventId ? result.event : event) } });
    return result.event;
  };
  deleteEvent = async (eventId: string) => {
    const { revision } = await this.authorized<{ success: boolean }>(`/events/${encodeURIComponent(eventId)}`, 'DELETE');
    if (revision === this.revision && this.state.status === 'authenticated') this.update({ ...this.state, data: { ...this.state.data, events: this.state.data.events.filter((event) => event.id !== eventId), posts: this.state.data.posts.filter((post) => post.eventId !== eventId) } });
  };
  reNotifyEvent = async (eventId: string, options?: { title?: string; body?: string }) => {
    const { result, revision } = await this.authorized<{ success: boolean; notifiedCount: number; inAppCount: number; title: string; body: string }>(`/events/${encodeURIComponent(eventId)}/re-notify`, 'POST', options);
    if (revision === this.revision && this.state.status === 'authenticated') {
      const data = await this.api.bootstrap(this.state.token);
      if (revision === this.revision && this.state.status === 'authenticated') this.update({ ...this.state, data });
    }
    return result;
  };
  updateShow = async (showId: string, patch: Partial<Show>) => {
    const { result, revision } = await this.authorized<{ show: Show }>(`/shows/${encodeURIComponent(showId)}`, 'PATCH', patch);
    if (revision === this.revision && this.state.status === 'authenticated') {
      const data = await this.api.bootstrap(this.state.token);
      if (revision === this.revision && this.state.status === 'authenticated') this.update({ ...this.state, data });
    }
    return result.show;
  };
  createTransaction = async (params: Omit<Transaction, '_id'>) => (await this.authorized<{ transaction: Transaction }>('/transactions', 'POST', params)).result.transaction;
  updateTransaction = async (id: string, patch: Partial<Transaction>) => (await this.authorized<{ transaction: Transaction }>(`/transactions/${encodeURIComponent(id)}`, 'PATCH', patch)).result.transaction;
  deleteTransaction = async (id: string) => { await this.authorized<{ success: boolean }>(`/transactions/${encodeURIComponent(id)}`, 'DELETE'); };
  createInvoice = async (params: { eventId: string; type: string; customLineItems?: { description: string; amount: number }[]; customTotal?: number }) => (await this.authorized<{ invoice: Invoice }>('/invoices', 'POST', params)).result.invoice;
  deleteInvoice = async (id: string) => { await this.authorized<{ success: boolean }>(`/invoices/${encodeURIComponent(id)}`, 'DELETE'); };
  mcpConfig = async () => (await this.authorized<McpConfigResponse>('/admin/mcp/config', 'GET')).result;
  createMcpToken = async (params: { name: string; scopes: McpScope[]; expiresInDays?: number | null }) => (await this.authorized<{ token: string; record: McpTokenRecord }>('/admin/mcp/tokens', 'POST', params)).result;
  revokeMcpToken = async (id: string) => (await this.authorized<{ success: boolean; record: McpTokenRecord }>(`/admin/mcp/tokens/${encodeURIComponent(id)}`, 'DELETE')).result.record;
}
