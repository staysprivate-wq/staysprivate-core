import PostalMime, { type Email } from 'postal-mime';
// @ts-expect-error - browser polyfill package has no bundled types under this import path
import { Buffer } from 'buffer/';

export interface ParsedEmail {
  subject: string;
  from: string;
  to: string;
  date: string;
  html: string | null;
  text: string | null;
  attachments: { name: string; size: number }[];
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export async function parseEml(buffer: ArrayBuffer): Promise<ParsedEmail> {
  const email: Email = await PostalMime.parse(buffer);
  return {
    subject: email.subject ?? '(no subject)',
    from: email.from ? `${email.from.name ?? ''} <${email.from.address ?? ''}>`.trim() : '',
    to: (email.to ?? []).map((a) => `${a.name ?? ''} <${a.address ?? ''}>`.trim()).join(', '),
    date: email.date ? new Date(email.date).toLocaleString() : '',
    html: email.html ?? null,
    text: email.text ?? null,
    attachments: (email.attachments ?? []).map((a) => ({
      name: a.filename ?? 'attachment',
      size: a.content instanceof ArrayBuffer ? a.content.byteLength : 0,
    })),
  };
}

export async function parseMsg(buffer: ArrayBuffer): Promise<ParsedEmail> {
  if (!('Buffer' in globalThis)) (globalThis as Record<string, unknown>)['Buffer'] = Buffer;
  const { default: MsgReader } = await import('@kenjiuno/msgreader');
  const reader = new MsgReader(buffer);
  const data = reader.getFileData();
  const recipients = (data.recipients ?? [])
    .map((r) => `${r.name ?? ''} <${r.email ?? ''}>`.trim())
    .join(', ');
  return {
    subject: data.subject ?? '(no subject)',
    from: `${data.senderName ?? ''} <${data.senderEmail ?? ''}>`.trim(),
    to: recipients,
    date: data.messageDeliveryTime ? new Date(data.messageDeliveryTime).toLocaleString() : '',
    html: null,
    text: data.body ?? null,
    attachments: (data.attachments ?? []).map((a) => ({
      name: a.fileName ?? 'attachment',
      size: a.contentLength ?? 0,
    })),
  };
}

export async function parseEmailFile(file: File): Promise<ParsedEmail> {
  const buf = await file.arrayBuffer();
  return /\.msg$/i.test(file.name) ? parseMsg(buf) : parseEml(buf);
}

/** Build a sanitized, self-contained HTML document for rendering to PDF.
 *  Remote images are stripped so nothing is fetched from the network. */
export function emailToHtml(email: ParsedEmail): string {
  let body: string;
  if (email.html) {
    body = email.html
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<link[^>]*>/gi, '')
      .replace(/<iframe[\s\S]*?<\/iframe>/gi, '')
      .replace(/\son\w+="[^"]*"/gi, '')
      .replace(/\son\w+='[^']*'/gi, '')
      .replace(/src="https?:[^"]*"/gi, 'src=""')
      .replace(/src='https?:[^']*'/gi, "src=''");
  } else {
    body = `<pre style="white-space:pre-wrap;font-family:inherit">${esc(email.text ?? '')}</pre>`;
  }

  const attachRow = email.attachments.length
    ? `<div class="hdr-row"><b>Attachments:</b> ${esc(
        email.attachments.map((a) => a.name).join(', ')
      )}</div>`
    : '';

  return `<div style="font-family:Arial,Helvetica,sans-serif;color:#111;font-size:13px;line-height:1.5">
    <div style="border-bottom:2px solid #333;padding-bottom:10px;margin-bottom:14px">
      <div style="font-size:17px;font-weight:bold;margin-bottom:6px">${esc(email.subject)}</div>
      <div class="hdr-row"><b>From:</b> ${esc(email.from)}</div>
      <div class="hdr-row"><b>To:</b> ${esc(email.to)}</div>
      <div class="hdr-row"><b>Date:</b> ${esc(email.date)}</div>
      ${attachRow}
    </div>
    ${body}
  </div>`;
}

export function pdfName(fileName: string): string {
  return fileName.replace(/\.(eml|msg)$/i, '') + '.pdf';
}
