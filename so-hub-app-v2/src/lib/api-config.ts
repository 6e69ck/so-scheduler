export function resolveApiOrigin({ configuredUrl, hostUri, development }: {
  configuredUrl?: string; hostUri?: string | null; development: boolean;
}): string | null {
  try {
    if (configuredUrl?.trim()) {
      const url = new URL(configuredUrl.trim());
      if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash || url.pathname !== '/') {
        return null;
      }
      return url.origin;
    }
    if (!development || !hostUri) return null;
    const normalizedHost = hostUri.replace(/^exp:\/\//, 'http://').replace(/^exps:\/\//, 'https://');
    const url = new URL(normalizedHost.includes('://') ? normalizedHost : `http://${normalizedHost}`);
    // Expo's public tunnel already terminates TLS. LAN development stays HTTP.
    if (url.hostname.endsWith('.exp.direct') || url.hostname.endsWith('.ngrok-free.app') || url.hostname.endsWith('.ngrok.io')) {
      url.protocol = 'https:';
      if (url.port === '80') url.port = '';
    }
    if (!['http:', 'https:'].includes(url.protocol)) return null;
    return url.origin;
  } catch { return null; }
}
