import type {
  ActiveShow,
  Bootstrap,
  Event,
  EventDetails,
  Invoice,
  McpConfigResponse,
  McpScope,
  McpTokenRecord,
  MemberProfile,
  Post,
  PostAttachment,
  ReceiptRecord,
  ReceiptUserSummary,
  ReimbursementRecord,
  Show,
  Transaction,
  User,
} from './types';

export const TOKEN_KEY = 'so_hub_v2_token';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status = 0) {
    super(message);
    this.status = status;
  }
}

export function resolveApiBase(configuredBase?: string): string {
  const raw = (configuredBase || '').trim().replace(/\/+$/, '');
  if (!raw) {
    if (typeof window !== 'undefined' && ['localhost', '127.0.0.1'].includes(window.location.hostname)) {
      return 'http://localhost:4100/api/v2';
    }
    return '/api/v2';
  }
  return raw.endsWith('/api/v2') ? raw : `${raw}/api/v2`;
}

export function resolveOriginFromApiBase(apiBase: string): string {
  if (apiBase.startsWith('http://') || apiBase.startsWith('https://')) {
    return apiBase.replace(/\/api\/v2$/, '');
  }
  if (typeof window !== 'undefined') return window.location.origin;
  return '';
}

export class HubApiClient {
  baseUrl: string;

  constructor(configuredBase?: string) {
    this.baseUrl = resolveApiBase(configuredBase);
  }

  async request<T>(path: string, options: { method?: string; token?: string | null; body?: unknown } = {}): Promise<T> {
    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}${path}`, {
        method: options.method ?? 'GET',
        headers: {
          ...(options.body !== undefined ? { 'content-type': 'application/json' } : {}),
          ...(options.token ? { authorization: `Bearer ${options.token}` } : {}),
        },
        ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
      });
    } catch {
      throw new ApiError("Can't reach server", 0);
    }

    const payload = await response.json().catch(() => null);
    if (response.status >= 500) {
      throw new ApiError(payload?.error || "Can't reach server", response.status);
    }
    if (!response.ok) {
      throw new ApiError(payload?.error || `Request failed (${response.status})`, response.status);
    }
    return payload as T;
  }

  login(email: string, password: string) {
    return this.request<{ user: User; token: string }>('/auth/login', {
      method: 'POST',
      body: { email, password },
    });
  }

  register(input: { email: string; password: string; username: string; fullName: string; gender: string; birthdate: string }) {
    return this.request<{ user: User; token: string }>('/auth/register', {
      method: 'POST',
      body: input,
    });
  }

  me(token: string) {
    return this.request<{ user: User }>('/auth/me', { token });
  }

  bootstrap(token: string) {
    return this.request<Bootstrap>('/bootstrap', { token });
  }

  activeShow(token: string) {
    return this.request<{ show: ActiveShow | null }>('/active-show', { token });
  }

  memberProfile(token: string, memberId: string) {
    return this.request<{ user: MemberProfile }>(`/users/${encodeURIComponent(memberId)}/profile`, { token });
  }

  updateProfile(token: string, patch: Partial<Pick<User, 'displayName' | 'fullName' | 'description' | 'birthdate' | 'gender' | 'phone' | 'pfp'>>) {
    return this.request<{ user: User }>('/users/me', { method: 'PATCH', token, body: patch });
  }

  rsvp(token: string, eventId: string, response: 'going' | 'no') {
    return this.request<{ event: Event }>(`/events/${encodeURIComponent(eventId)}/rsvp`, {
      method: 'POST',
      token,
      body: { response },
    });
  }

  eventDetails(token: string, eventId: string) {
    return this.request<EventDetails>(`/events/${encodeURIComponent(eventId)}`, { token });
  }

  createPost(token: string, input: {
    type: 'info' | 'event';
    title: string;
    description?: string;
    body: string;
    attachments?: PostAttachment[];
    eventId?: string;
    event?: { startsAt: string; endsAt: string; location: string; capacity?: number | null; arrivalLeadMinutes?: number | null };
  }) {
    return this.request<{ post: Post; event?: Event }>('/posts', { method: 'POST', token, body: input });
  }

  updatePost(token: string, postId: string, patch: { title: string; description: string; body: string; attachments?: PostAttachment[] }) {
    return this.request<{ post: Post }>(`/posts/${encodeURIComponent(postId)}`, { method: 'PATCH', token, body: patch });
  }

  deletePost(token: string, postId: string) {
    return this.request<{ success: boolean }>(`/posts/${encodeURIComponent(postId)}`, { method: 'DELETE', token });
  }

  markNotificationRead(token: string, id: string) {
    return this.request<{ notification: unknown }>(`/notifications/${encodeURIComponent(id)}/read`, { method: 'PATCH', token });
  }

  readMediaUrl(token: string, r2Key: string) {
    return this.request<{ url: string }>(`/uploads/read?key=${encodeURIComponent(r2Key)}`, { token });
  }

  listShows(token: string) {
    return this.request<{ shows: Show[] }>('/shows', { token });
  }

  createShow(token: string, input: Partial<Show>) {
    return this.request<{ show: Show }>('/shows', { method: 'POST', token, body: input });
  }

  updateShow(token: string, showId: string, patch: Partial<Show>) {
    return this.request<{ show: Show }>(`/shows/${encodeURIComponent(showId)}`, { method: 'PATCH', token, body: patch });
  }

  deleteShow(token: string, showId: string) {
    return this.request<{ success: boolean }>(`/shows/${encodeURIComponent(showId)}`, { method: 'DELETE', token });
  }

  createEvent(token: string, input: Record<string, unknown>) {
    return this.request<{ event: Event }>('/events', { method: 'POST', token, body: input });
  }

  updateEvent(token: string, eventId: string, patch: Partial<Event> & { preserveResponses?: boolean }) {
    return this.request<{ event: Event }>(`/events/${encodeURIComponent(eventId)}`, { method: 'PATCH', token, body: patch });
  }

  deleteEvent(token: string, eventId: string) {
    return this.request<{ success: boolean }>(`/events/${encodeURIComponent(eventId)}`, { method: 'DELETE', token });
  }

  reNotifyEvent(token: string, eventId: string, body?: { title?: string; body?: string }) {
    return this.request<{ success: boolean; notifiedCount: number; inAppCount: number; title: string; body: string }>(
      `/events/${encodeURIComponent(eventId)}/re-notify`,
      { method: 'POST', token, body: body || {} },
    );
  }

  createTransaction(token: string, input: Omit<Transaction, '_id'>) {
    return this.request<{ transaction: Transaction }>('/transactions', { method: 'POST', token, body: input });
  }

  deleteTransaction(token: string, id: string) {
    return this.request<{ success: boolean }>(`/transactions/${encodeURIComponent(id)}`, { method: 'DELETE', token });
  }

  createInvoice(token: string, input: { eventId: string; type: string; customLineItems?: { description: string; amount: number }[]; customTotal?: number }) {
    return this.request<{ invoice: Invoice; publicUrl: string }>('/invoices', { method: 'POST', token, body: input });
  }

  deleteInvoice(token: string, id: string) {
    return this.request<{ success: boolean }>(`/invoices/${encodeURIComponent(id)}`, { method: 'DELETE', token });
  }

  managementUsers(token: string) {
    return this.request<{ users: User[] }>('/management/users', { token });
  }

  updateManagedUser(token: string, id: string, patch: Partial<User>) {
    return this.request<{ user: User }>(`/management/users/${encodeURIComponent(id)}`, { method: 'PATCH', token, body: patch });
  }

  updateManagedAccess(token: string, id: string, patch: { role: string; status: string; expectedRole: string; expectedStatus: string }) {
    return this.request<{ user: User }>(`/management/users/${encodeURIComponent(id)}/access`, { method: 'PATCH', token, body: patch });
  }

  listReceipts(token: string, params: { scope?: 'all' | 'mine'; showAll?: boolean; userId?: string; sort?: 'date' | 'amount'; order?: 'asc' | 'desc' } = {}) {
    const qs = new URLSearchParams();
    if (params.scope) qs.set('scope', params.scope);
    if (params.showAll) qs.set('showAll', 'true');
    if (params.userId) qs.set('userId', params.userId);
    if (params.sort) qs.set('sort', params.sort);
    if (params.order) qs.set('order', params.order);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return this.request<{ receipts: ReceiptRecord[]; truncated?: boolean }>(`/receipts${suffix}`, { token });
  }

  receiptDetails(token: string, id: string) {
    return this.request<{ receipt: ReceiptRecord; imageUrl: string | null }>(`/receipts/${encodeURIComponent(id)}`, { token });
  }

  receiptUsers(token: string) {
    return this.request<{ users: ReceiptUserSummary[] }>('/receipts/users', { token });
  }

  reimbursements(token: string, scope: 'all' | 'mine' = 'mine') {
    return this.request<{ reimbursements: ReimbursementRecord[] }>(`/receipts/reimbursements?scope=${scope}`, { token });
  }

  amendReceipt(token: string, id: string, patch: {
    expectedVersion: number;
    expectedUpdatedAt: string;
    userId?: string;
    amountCents?: number;
    transactionDate?: string | null;
    description?: string;
    disapproved?: boolean;
  }) {
    return this.request<{ receipt: ReceiptRecord }>(`/receipts/${encodeURIComponent(id)}`, { method: 'PATCH', token, body: patch });
  }

  mcpConfig(token: string) {
    return this.request<McpConfigResponse>('/admin/mcp/config', { token });
  }

  createMcpToken(token: string, input: { name: string; scopes: McpScope[]; expiresInDays?: number | null }) {
    return this.request<{ token: string; record: McpTokenRecord }>('/admin/mcp/tokens', { method: 'POST', token, body: input });
  }

  revokeMcpToken(token: string, id: string) {
    return this.request<{ success: boolean; record: McpTokenRecord }>(`/admin/mcp/tokens/${encodeURIComponent(id)}`, { method: 'DELETE', token });
  }
}
