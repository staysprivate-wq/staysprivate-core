export interface SidecarMeta {
  takenAt: Date;
  title?: string;
}

/** Google Takeout sidecar names are messy. Known shapes for "IMG_1234.jpg":
 *   IMG_1234.jpg.json
 *   IMG_1234.jpg.supplemental-metadata.json      (2024+ exports)
 *   IMG_1234.jpg.suppl.json                       (truncated variants)
 *   IMG_1234.j.json                               (name truncated to 51 chars)
 * Duplicates move the counter: "IMG_1234(1).jpg" -> "IMG_1234.jpg(1).json"
 * Edited copies reuse the original's sidecar: "IMG_1234-edited.jpg" -> "IMG_1234.jpg.json" */
export function sidecarCandidates(photoName: string): string[] {
  const out = new Set<string>();
  const add = (s: string) => {
    out.add(s + '.json');
    out.add(s + '.supplemental-metadata.json');
    out.add(s + '.suppl.json');
  };

  add(photoName);

  const dup = /^(.*?)\((\d+)\)(\.[^.]+)$/.exec(photoName);
  if (dup) add(`${dup[1]}${dup[3]}(${dup[2]})`);

  const edited = photoName.replace(/[-_](edited|bearbeitet|modifié|editado|redigerad)(\.[^.]+)$/i, '$2');
  if (edited !== photoName) add(edited);

  // Google truncates the whole sidecar name at 51 characters.
  for (const name of [...out]) {
    if (name.length > 51) out.add(name.slice(0, 51 - 5) + '.json');
  }
  return [...out];
}

export function parseSidecar(text: string): SidecarMeta | null {
  try {
    const j = JSON.parse(text);
    const ts =
      j?.photoTakenTime?.timestamp ??
      j?.creationTime?.timestamp ??
      j?.photoLastModifiedTime?.timestamp;
    if (!ts) return null;
    const secs = Number(ts);
    if (!Number.isFinite(secs) || secs <= 0) return null;
    return { takenAt: new Date(secs * 1000), title: j?.title };
  } catch {
    return null;
  }
}

const pad = (n: number) => String(n).padStart(2, '0');

/** EXIF wants "YYYY:MM:DD HH:MM:SS" in local time of the shot. */
export function exifDateString(d: Date): string {
  return (
    `${d.getFullYear()}:${pad(d.getMonth() + 1)}:${pad(d.getDate())} ` +
    `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
  );
}

export function isJpeg(name: string): boolean {
  return /\.(jpe?g)$/i.test(name);
}

export function isSupportedPhoto(name: string): boolean {
  return /\.(jpe?g|png|gif|webp|heic|heif|mp4|mov)$/i.test(name);
}

export interface FixRow {
  name: string;
  status: 'ok' | 'no-sidecar' | 'unsupported' | 'failed';
  date?: string;
  note?: string;
}
