import type { Bootstrap } from './data';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status = 0) { super(message); this.status = status; }
}

export class ApiClient {
  origin: string | null;
  private fetcher: typeof fetch;
  constructor(origin: string | null, fetcher: typeof fetch = fetch) {
    this.origin = origin;
    this.fetcher = fetcher;
  }

  async request<T>(path: string, options: { method?: string; token?: string; body?: unknown; timeoutMs?: number } = {}): Promise<T> {
    if (!this.origin) throw new ApiError("Can't reach server");
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), options.timeoutMs ?? 12000);
    try {
      const response = await this.fetcher(`${this.origin}/api/v2${path}`, {
        method: options.method ?? 'GET', signal: abort.signal,
        headers: { ...(options.body !== undefined ? { 'content-type': 'application/json' } : {}), ...(options.token ? { authorization: `Bearer ${options.token}` } : {}) },
        ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
      });
      const body = await response.json().catch(() => null);
      if (response.status >= 500) throw new ApiError("Can't reach server", response.status);
      if (!response.ok) throw new ApiError(body?.error || `API request failed (${response.status}).`, response.status);
      if (!body) throw new ApiError('The API returned an invalid response.');
      return body as T;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError("Can't reach server");
    } finally { clearTimeout(timer); }
  }

  async bootstrap(token: string): Promise<Bootstrap> {
    const data = await this.request<Bootstrap>('/bootstrap', { token });
    if (!data.currentUser?.id || !['active', 'approved'].includes(data.currentUser.status) || !['member', 'admin'].includes(data.currentUser.role)
      || !Array.isArray(data.users) || !Array.isArray(data.posts) || !Array.isArray(data.events) || !Array.isArray(data.notifications)) {
      throw new ApiError('The API did not return approved member access.', 403);
    }
    return data;
  }
}
