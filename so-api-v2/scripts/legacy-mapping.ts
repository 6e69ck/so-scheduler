import { createHash } from 'node:crypto';

export const legacyId = (kind: string, id: string) => createHash('sha256').update(`prod:${kind}:${id}`).digest('hex').slice(0, 8);
export const normalizeName = (value: string) => value.trim().replace(/\s+/g, ' ').toLowerCase();

export function legacyEventToV2(show: Record<string, any>, roster: Map<string, string>) {
  const sourceShowId = String(show._id);
  const date = new Date(show.date);
  if (!Number.isFinite(date.getTime())) throw new Error(`Invalid source date for show ${sourceShowId}`);
  const day = date.toISOString().slice(0, 10);
  function localTime(value: unknown, fallback: string) {
    const time = typeof value === 'string' && value.trim() ? value.trim() : fallback;
    if (!/^\d{1,2}:\d{2}$/.test(time)) throw new Error(`Invalid time for show ${sourceShowId}`);
    const [hour = 0, minute = 0] = time.split(':').map(Number);
    if (hour > 23 || minute > 59) throw new Error(`Out-of-range time for show ${sourceShowId}`);
    const [year = 1970, month = 1, date = 1] = day.split('-').map(Number);
    // The importer sets TZ=America/Toronto. Legacy date is a calendar day;
    // startTime/endTime are Toronto wall-clock times, not UTC times.
    return new Date(year, month - 1, date, hour, minute);
  }
  const start = localTime(show.startTime, '00:00');
  const end = localTime(show.endTime, '23:59');
  if (end <= start) end.setDate(end.getDate() + 1);
  const goingUserIds = [...new Set((Array.isArray(show.staff) ? show.staff : []).filter((name: unknown): name is string => typeof name === 'string' && Boolean(name.trim())).map((name: string) => {
    const id = roster.get(normalizeName(name));
    if (!id) throw new Error(`Unmapped staff record for show ${sourceShowId}`);
    return id;
  }))];
  return {
    id: legacyId('event', sourceShowId), title: String(show.show || 'Untitled show'),
    // Legacy notes are administrative; do not publish client/operational notes as a public description.
    description: '', startsAt: start.toISOString(), endsAt: end.toISOString(),
    location: String(show.location || ''), capacity: Number(show.neededPeople) > 0 ? Number(show.neededPeople) : null,
    goingUserIds, noUserIds: [], sourceShowId,
    status: show.isPublished || ['Confirmed', 'Completed'].includes(show.status) ? 'published' : 'draft',
  };
}
