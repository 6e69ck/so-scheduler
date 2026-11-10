import type { Bootstrap } from './data';

export class ApiError extends Error {
  constructor(message: string, public status = 0) { super(message); }
}

export class ApiClient {
  constructor(public origin: string | null, private fetcher: typeof fetch = fetch) {}

  async request<T>(path: string, options: { method?: string; token?: string; body?: unknown } = {}): Promise<T> {
    if (!this.origin) throw new ApiError('API address is missing. Start the Expo dev server or set EXPO_PUBLIC_API_URL to your HTTPS API origin.');
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 12000);
    try {
      const response = await this.fetcher(`${this.origin}/api/v2${path}`, {
        method: options.method ?? 'GET', signal: abort.signal,
        headers: { ...(options.body !== undefined ? { 'content-type': 'application/json' } : {}), ...(options.token ? { authorization: `Bearer ${options.token}` } : {}) },
        ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new ApiError(body?.error || `API request failed (${response.status}).`, response.status);
      if (!body) throw new ApiError('The API returned an invalid response.');
      return body as T;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(`Unable to reach the API at ${this.origin}. Check that the API is running and the address is reachable from this device. An Expo tunnel alone cannot reach a separate localhost port.`);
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
