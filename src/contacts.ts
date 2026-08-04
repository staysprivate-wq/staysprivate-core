export interface Contact {
  name: string;
  firstName: string;
  lastName: string;
  emails: string[];
  phones: string[];
  org: string;
  title: string;
  note: string;
}

function unfold(text: string): string[] {
  return text.replace(/\r\n/g, '\n').replace(/\n[ \t]/g, '').split('\n');
}

function decodeValue(params: string, value: string): string {
  if (/ENCODING=QUOTED-PRINTABLE/i.test(params)) {
    const bytes: number[] = [];
    for (let i = 0; i < value.length; i++) {
      if (value[i] === '=' && /[0-9A-F]{2}/i.test(value.slice(i + 1, i + 3))) {
        bytes.push(parseInt(value.slice(i + 1, i + 3), 16));
        i += 2;
      } else {
        bytes.push(value.charCodeAt(i));
      }
    }
    return new TextDecoder('utf-8').decode(new Uint8Array(bytes));
  }
  return value.replace(/\\,/g, ',').replace(/\\;/g, ';').replace(/\\n/gi, ' ');
}

export function parseVcf(text: string): Contact[] {
  const out: Contact[] = [];
  let cur: Contact | null = null;
  for (const line of unfold(text)) {
    if (/^BEGIN:VCARD/i.test(line)) {
      cur = { name: '', firstName: '', lastName: '', emails: [], phones: [], org: '', title: '', note: '' };
      continue;
    }
    if (/^END:VCARD/i.test(line)) {
      if (cur) {
        if (!cur.name) cur.name = [cur.firstName, cur.lastName].filter(Boolean).join(' ');
        out.push(cur);
      }
      cur = null;
      continue;
    }
    if (!cur) continue;
    const idx = line.indexOf(':');
    if (idx < 0) continue;
    const left = line.slice(0, idx);
    const value = decodeValue(left, line.slice(idx + 1).trim());
    const prop = left.split(';')[0]!.toUpperCase().replace(/^ITEM\d+\./, '');
    if (prop === 'FN') cur.name = value;
    else if (prop === 'N') {
      const parts = value.split(';');
      cur.lastName = parts[0] ?? '';
      cur.firstName = parts[1] ?? '';
    } else if (prop === 'EMAIL') cur.emails.push(value);
    else if (prop === 'TEL') cur.phones.push(value);
    else if (prop === 'ORG') cur.org = value.replace(/;+$/, '');
    else if (prop === 'TITLE') cur.title = value;
    else if (prop === 'NOTE') cur.note = value;
  }
  return out;
}

const esc = (s: string) => `"${(s ?? '').replace(/"/g, '""')}"`;

export function contactsToCsv(list: Contact[]): string {
  const head = ['Name', 'Given Name', 'Family Name', 'E-mail 1', 'E-mail 2', 'Phone 1', 'Phone 2', 'Organization', 'Title', 'Notes'];
  const rows = list.map((c) =>
    [c.name, c.firstName, c.lastName, c.emails[0] ?? '', c.emails[1] ?? '', c.phones[0] ?? '', c.phones[1] ?? '', c.org, c.title, c.note]
      .map(esc)
      .join(',')
  );
  return [head.join(','), ...rows].join('\n');
}

const vEsc = (s: string) => (s ?? '').replace(/([,;\\])/g, '\\$1');

export function csvToVcf(rows: string[][], map: { name: number; email: number; phone: number; org?: number }): string {
  const cards: string[] = [];
  for (const r of rows) {
    const name = (r[map.name] ?? '').trim();
    const email = (r[map.email] ?? '').trim();
    const phone = (r[map.phone] ?? '').trim();
    if (!name && !email && !phone) continue;
    const parts = name.split(/\s+/);
    const last = parts.length > 1 ? parts.pop()! : '';
    const first = parts.join(' ');
    const card = ['BEGIN:VCARD', 'VERSION:3.0', `FN:${vEsc(name)}`, `N:${vEsc(last)};${vEsc(first)};;;`];
    if (email) card.push(`EMAIL;TYPE=INTERNET:${email}`);
    if (phone) card.push(`TEL;TYPE=CELL:${phone}`);
    if (map.org !== undefined && r[map.org]) card.push(`ORG:${vEsc(r[map.org]!.trim())}`);
    card.push('END:VCARD');
    cards.push(card.join('\r\n'));
  }
  return cards.join('\r\n');
}
