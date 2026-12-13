export function formatPhone(phone?: string | null): string {
  if (!phone) return '';
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 10) {
    return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
  }
  if (digits.length === 11 && digits.startsWith('1')) {
    return `${digits.slice(1, 4)}-${digits.slice(4, 7)}-${digits.slice(7)}`;
  }
  return phone;
}

export function relativeTime(iso: string): string {
  const diff = Date.now() - Date.parse(iso);
  if (!Number.isFinite(diff) || diff < 60_000) return 'Just now';
  const mins = Math.floor(diff / 60_000);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days}d ago`;
  return new Intl.DateTimeFormat('en-CA', { month: 'short', day: 'numeric', timeZone: 'America/Toronto' }).format(new Date(iso));
}

export function torontoDate(iso: string, opts: Intl.DateTimeFormatOptions = { weekday: 'short', month: 'short', day: 'numeric' }): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', { ...opts, timeZone: 'America/Toronto' }).format(d);
}

export function torontoTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Toronto' }).format(d);
}

export function torontoDayKey(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: 'America/Toronto',
  }).format(d);
}

export function extractYouTubeId(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname.includes('youtu.be')) {
      return u.pathname.replace(/^\//, '').split('/')[0] || null;
    }
    if (u.hostname.includes('youtube.com')) {
      const v = u.searchParams.get('v');
      if (v) return v;
      const parts = u.pathname.split('/').filter(Boolean);
      if (['embed', 'shorts', 'live'].includes(parts[0] || '') && parts[1]) return parts[1];
    }
  } catch {
    return null;
  }
  return null;
}

export function staffingBadgeClass(assigned: number, needed: number | null | undefined): string {
  if (!needed || needed <= 0) return 'border-[#313244] bg-[#313244]/50 text-[#a6adc8]';
  if (assigned >= needed) return 'border-[#a6e3a1]/40 bg-[#a6e3a1]/15 text-[#a6e3a1]';
  if (assigned > 0) return 'border-[#f9e2af]/40 bg-[#f9e2af]/15 text-[#f9e2af]';
  return 'border-[#f38ba8]/40 bg-[#f38ba8]/15 text-[#f38ba8]';
}

export function torontoWallClockToIso(day: string, clock: string): string {
  const desired = Date.parse(`${day}T${clock}:00Z`);
  if (!Number.isFinite(desired)) throw new Error('Invalid date or time');
  let candidate = desired;
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Toronto',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  for (let i = 0; i < 3; i++) {
    const parts = fmt.formatToParts(new Date(candidate));
    const get = (k: string) => parts.find((p) => p.type === k)?.value || '00';
    const actualAsUtc = Date.parse(`${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}:00Z`);
    candidate += desired - actualAsUtc;
  }
  return new Date(candidate).toISOString();
}

export function formatCadCents(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}
