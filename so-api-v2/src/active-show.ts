export const validArrivalLead = (value: unknown): boolean => value === undefined || value === null || (Number.isInteger(value) && Number(value) >= 0 && Number(value) <= 1440);
export const arrivalLead = (value: unknown): number => typeof value === 'number' && validArrivalLead(value) ? value : 30;
export const arrivalTime = (startsAt: string, value: unknown): string => new Date(Date.parse(startsAt) - arrivalLead(value) * 60_000).toISOString();
export const torontoDay = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));

// Show today's next unfinished performance, or an overnight/next-day performance
// whose arrival window is already underway. An underway show takes priority.
export function selectActiveShow<T extends { startsAt: string; endsAt: string; arrivalAt: string }>(candidates: T[], now = new Date()): T | null {
  const timestamp = now.getTime();
  const today = torontoDay(now.toISOString());
  return candidates.filter((show) => Date.parse(show.endsAt) > timestamp && (torontoDay(show.startsAt) === today || Date.parse(show.arrivalAt) <= timestamp))
    .sort((a, b) => Number(Date.parse(a.arrivalAt) > timestamp) - Number(Date.parse(b.arrivalAt) > timestamp) || a.startsAt.localeCompare(b.startsAt))[0] || null;
}
