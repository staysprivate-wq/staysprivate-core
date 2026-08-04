export interface EventRow {
  title: string;
  start: Date;
  end?: Date;
  allDay: boolean;
  location?: string;
  description?: string;
}

const pad = (n: number) => String(n).padStart(2, '0');

const fmtDate = (d: Date) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
const fmtDateTime = (d: Date) => `${fmtDate(d)}T${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;

const esc = (s: string) => (s ?? '').replace(/([,;\\])/g, '\\$1').replace(/\r?\n/g, '\\n');

/** Accepts "2026-08-02", "02/08/2026", with optional " 14:30" time part. */
export function parseWhen(dateStr: string, timeStr: string, order: 'MDY' | 'DMY' | 'YMD'): Date | null {
  const s = (dateStr ?? '').trim();
  if (!s) return null;
  let y = 0, m = 0, d = 0;
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
  if (iso) {
    y = +iso[1]!; m = +iso[2]!; d = +iso[3]!;
  } else {
    const p = s.split(/[/.\-\s]+/).filter(Boolean).map(Number);
    if (p.length < 3 || p.some(isNaN)) return null;
    if (order === 'YMD') [y, m, d] = p as [number, number, number];
    else if (order === 'DMY') [d, m, y] = p as [number, number, number];
    else [m, d, y] = p as [number, number, number];
    if (y < 100) y += y > 50 ? 1900 : 2000;
  }
  if (!y || m < 1 || m > 12 || d < 1 || d > 31) return null;
  let hh = 0, mm = 0;
  const t = /(\d{1,2}):(\d{2})\s*(am|pm)?/i.exec(timeStr ?? '');
  if (t) {
    hh = +t[1]!; mm = +t[2]!;
    const ap = t[3]?.toLowerCase();
    if (ap === 'pm' && hh < 12) hh += 12;
    if (ap === 'am' && hh === 12) hh = 0;
  }
  return new Date(y, m - 1, d, hh, mm, 0);
}

export function buildIcs(events: EventRow[], calName = 'Imported events'): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//StaysPrivate//CSV to ICS//EN',
    'CALSCALE:GREGORIAN',
    `X-WR-CALNAME:${esc(calName)}`,
  ];
  events.forEach((e, i) => {
    const uid = `${fmtDateTime(e.start)}-${i}@staysprivate.com`;
    lines.push('BEGIN:VEVENT', `UID:${uid}`, `DTSTAMP:${fmtDateTime(new Date(2026, 0, 1))}Z`);
    if (e.allDay) {
      const endDay = e.end ?? new Date(e.start.getTime() + 86400000);
      lines.push(`DTSTART;VALUE=DATE:${fmtDate(e.start)}`, `DTEND;VALUE=DATE:${fmtDate(endDay)}`);
    } else {
      const end = e.end ?? new Date(e.start.getTime() + 3600000);
      lines.push(`DTSTART:${fmtDateTime(e.start)}`, `DTEND:${fmtDateTime(end)}`);
    }
    lines.push(`SUMMARY:${esc(e.title)}`);
    if (e.location) lines.push(`LOCATION:${esc(e.location)}`);
    if (e.description) lines.push(`DESCRIPTION:${esc(e.description)}`);
    lines.push('END:VEVENT');
  });
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}
