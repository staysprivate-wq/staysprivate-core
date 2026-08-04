import { unzipSync, zipSync, strToU8, strFromU8 } from 'fflate';

export interface Finding {
  kind: string;
  detail: string;
}

const PERSONAL_TAGS = [
  'dc:creator',
  'cp:lastModifiedBy',
  'cp:lastPrinted',
  'cp:category',
  'cp:keywords',
  'dc:description',
  'cp:contentStatus',
  'Company',
  'Manager',
  'HyperlinkBase',
];

function stripTag(xml: string, tag: string): string {
  return xml
    .replace(new RegExp(`<${tag}[^>]*>[\\s\\S]*?</${tag}>`, 'g'), '')
    .replace(new RegExp(`<${tag}[^>]*/>`, 'g'), '');
}

function tagValue(xml: string, tag: string): string | null {
  const m = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`).exec(xml);
  return m ? m[1]!.trim() : null;
}

export interface CleanResult {
  findings: Finding[];
  cleaned: Uint8Array;
}

/** Removes author/company metadata, tracked changes, comments and revision ids
 *  from a DOCX/XLSX/PPTX (all are ZIP+XML underneath). */
export function cleanOfficeFile(bytes: Uint8Array): CleanResult {
  const zip = unzipSync(bytes);
  const findings: Finding[] = [];
  const out: Record<string, Uint8Array> = {};

  for (const [path, content] of Object.entries(zip)) {
    if (/printerSettings/i.test(path)) {
      findings.push({ kind: 'Printer settings', detail: path.split('/').pop()! });
      continue;
    }
    const isXml = /\.(xml|rels)$/i.test(path);
    if (!isXml) {
      out[path] = content;
      continue;
    }
    let xml = strFromU8(content);

    if (path === 'docProps/core.xml' || path === 'docProps/app.xml') {
      for (const tag of PERSONAL_TAGS) {
        const val = tagValue(xml, tag);
        if (val) findings.push({ kind: tag.split(':').pop()!, detail: val });
        xml = stripTag(xml, tag);
      }
    }

    if (/word\/document\.xml|word\/.*\.xml/i.test(path)) {
      const ins = (xml.match(/<w:ins\b/g) ?? []).length;
      const del = (xml.match(/<w:del\b/g) ?? []).length;
      if (ins || del) findings.push({ kind: 'Tracked changes', detail: `${ins} insertions, ${del} deletions` });
      // Accept insertions (unwrap), drop deletions entirely
      xml = xml.replace(/<w:del\b[\s\S]*?<\/w:del>/g, '');
      xml = xml.replace(/<w:ins\b[^>]*>([\s\S]*?)<\/w:ins>/g, '$1');
      // Strip revision-save ids and author attributes
      xml = xml.replace(/\sw:rsid[A-Za-z]*="[^"]*"/g, '');
      xml = xml.replace(/\sw:author="[^"]*"/g, ' w:author="Author"');
    }

    if (/comments?\d*\.xml$/i.test(path)) {
      const n = (xml.match(/<w:comment\b/g) ?? []).length;
      if (n) findings.push({ kind: 'Comments', detail: `${n} comment(s) removed` });
      xml = xml.replace(/<w:comment\b[\s\S]*?<\/w:comment>/g, '');
    }

    out[path] = strToU8(xml);
  }

  return { findings, cleaned: zipSync(out, { level: 6 }) };
}
