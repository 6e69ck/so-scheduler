const toronto = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Toronto', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

export function torontoInput(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const parts = toronto.formatToParts(date);
  const get = (name: string) => parts.find((part) => part.type === name)?.value ?? '00';
  return `${get('year')}-${get('month')}-${get('day')} ${get('hour')}:${get('minute')}`;
}

export function parseTorontoDateTime(date: string, time: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
  const desired = Date.parse(`${date}T${time}:00Z`);
  if (Number.isNaN(desired)) return null;
  let candidate = desired;
  for (let i = 0; i < 3; i++) {
    const actual = torontoInput(new Date(candidate).toISOString());
    const actualUtc = Date.parse(`${actual.replace(' ', 'T')}:00Z`);
    candidate += desired - actualUtc;
  }
  const result = new Date(candidate).toISOString();
  return torontoInput(result) === `${date} ${time}` ? result : null;
}

export function parseTorontoInput(value: string): string | null {
  const match = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2})$/.exec(value.trim());
  return match ? parseTorontoDateTime(match[1], match[2]) : null;
}
