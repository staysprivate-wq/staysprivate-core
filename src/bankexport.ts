export interface Txn {
  date: Date;
  amount: number;
  payee: string;
  memo?: string;
}

export type DateOrder = 'MDY' | 'DMY' | 'YMD';

export function parseAmount(raw: string): number | null {
  let s = raw.trim().replace(/[^0-9.,()-]/g, '');
  if (!s) return null;
  const negParen = /^\(.*\)$/.test(s);
  s = s.replace(/[()]/g, '');
  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');
  if (lastComma > lastDot) {
    // 1.234,56 (EU style)
    s = s.replace(/\./g, '').replace(',', '.');
  } else {
    s = s.replace(/,/g, '');
  }
  const n = parseFloat(s);
  if (isNaN(n)) return null;
  return negParen ? -n : n;
}

export function parseDate(raw: string, order: DateOrder): Date | null {
  const s = raw.trim();
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
  if (iso) return new Date(+iso[1]!, +iso[2]! - 1, +iso[3]!);
  const parts = s.split(/[/.\-\s]+/).filter(Boolean);
  if (parts.length < 3) return null;
  let d: number, m: number, y: number;
  if (order === 'YMD') [y, m, d] = parts.map(Number) as [number, number, number];
  else if (order === 'DMY') [d, m, y] = parts.map(Number) as [number, number, number];
  else [m, d, y] = parts.map(Number) as [number, number, number];
  if (!y || !m || !d) return null;
  if (y < 100) y += y > 50 ? 1900 : 2000;
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  return new Date(y, m - 1, d);
}

const fmtOfxDate = (d: Date) =>
  `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;

const fmtQifDate = (d: Date) =>
  `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}/${d.getFullYear()}`;

const xmlEsc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function toQif(txns: Txn[], accountType: 'Bank' | 'CCard'): string {
  const lines = [`!Type:${accountType}`];
  for (const t of txns) {
    lines.push(`D${fmtQifDate(t.date)}`, `T${t.amount.toFixed(2)}`, `P${t.payee}`);
    if (t.memo) lines.push(`M${t.memo}`);
    lines.push('^');
  }
  return lines.join('\n');
}

export function toOfx(txns: Txn[], accountType: 'CHECKING' | 'CREDITLINE', intuBid?: string): string {
  const now = fmtOfxDate(new Date());
  const dates = txns.map((t) => t.date.getTime());
  const start = fmtOfxDate(new Date(Math.min(...dates)));
  const end = fmtOfxDate(new Date(Math.max(...dates)));
  const acctId = 'ACCT001';
  const isCc = accountType === 'CREDITLINE';

  const stmtTxns = txns
    .map((t, i) => {
      const fitId = `${fmtOfxDate(t.date)}${String(i + 1).padStart(5, '0')}`;
      return `<STMTTRN>
<TRNTYPE>${t.amount < 0 ? 'DEBIT' : 'CREDIT'}
<DTPOSTED>${fmtOfxDate(t.date)}
<TRNAMT>${t.amount.toFixed(2)}
<FITID>${fitId}
<NAME>${xmlEsc(t.payee).slice(0, 32)}
${t.memo ? `<MEMO>${xmlEsc(t.memo).slice(0, 255)}\n` : ''}</STMTTRN>`;
    })
    .join('\n');

  const acctFrom = isCc
    ? `<CCACCTFROM>\n<ACCTID>${acctId}\n</CCACCTFROM>`
    : `<BANKACCTFROM>\n<BANKID>000000000\n<ACCTID>${acctId}\n<ACCTTYPE>CHECKING\n</BANKACCTFROM>`;

  const stmtWrap = isCc ? 'CCSTMTRS' : 'STMTRS';
  const trnWrap = isCc ? 'CCSTMTTRNRS' : 'STMTTRNRS';
  const msgWrap = isCc ? 'CREDITCARDMSGSRSV1' : 'BANKMSGSRSV1';

  return `OFXHEADER:100
DATA:OFXSGML
VERSION:102
SECURITY:NONE
ENCODING:USASCII
CHARSET:1252
COMPRESSION:NONE
OLDFILEUID:NONE
NEWFILEUID:NONE

<OFX>
<SIGNONMSGSRSV1>
<SONRS>
<STATUS>
<CODE>0
<SEVERITY>INFO
</STATUS>
<DTSERVER>${now}
<LANGUAGE>ENG
${intuBid ? `<INTU.BID>${intuBid}\n` : ''}</SONRS>
</SIGNONMSGSRSV1>
<${msgWrap}>
<${trnWrap}>
<TRNUID>1
<STATUS>
<CODE>0
<SEVERITY>INFO
</STATUS>
<${stmtWrap}>
<CURDEF>USD
${acctFrom}
<BANKTRANLIST>
<DTSTART>${start}
<DTEND>${end}
${stmtTxns}
</BANKTRANLIST>
<LEDGERBAL>
<BALAMT>0.00
<DTASOF>${now}
</LEDGERBAL>
</${stmtWrap}>
</${trnWrap}>
</${msgWrap}>
</OFX>`;
}

export function buildTxns(
  rows: string[][],
  map: { date: number; amount: number; payee: number; memo?: number; debit?: number; credit?: number },
  dateOrder: DateOrder
): { txns: Txn[]; skipped: number } {
  const txns: Txn[] = [];
  let skipped = 0;
  for (const row of rows) {
    const date = parseDate(row[map.date] ?? '', dateOrder);
    let amount: number | null = null;
    if (map.debit !== undefined && map.credit !== undefined && map.debit !== map.credit) {
      const dr = parseAmount(row[map.debit] ?? '');
      const cr = parseAmount(row[map.credit] ?? '');
      if (dr !== null && dr !== 0) amount = -Math.abs(dr);
      else if (cr !== null && cr !== 0) amount = Math.abs(cr);
    } else {
      amount = parseAmount(row[map.amount] ?? '');
    }
    const payee = (row[map.payee] ?? '').trim();
    if (!date || amount === null || !payee) {
      skipped++;
      continue;
    }
    txns.push({ date, amount, payee, memo: map.memo !== undefined ? (row[map.memo] ?? '').trim() : undefined });
  }
  return { txns, skipped };
}

export function guessColumns(header: string[]): { date?: number; amount?: number; payee?: number; debit?: number; credit?: number } {
  const find = (...pats: RegExp[]) =>
    header.findIndex((h) => pats.some((p) => p.test(h.trim().toLowerCase())));
  const idx = {
    date: find(/date/),
    amount: find(/^amount$/, /amount/, /value/),
    payee: find(/payee/, /description/, /narrative/, /details/, /merchant/, /name/),
    debit: find(/debit/, /withdrawal/, /money out/, /paid out/),
    credit: find(/credit/, /deposit/, /money in/, /paid in/),
  };
  return Object.fromEntries(Object.entries(idx).filter(([, v]) => v !== -1)) as ReturnType<typeof guessColumns>;
}
