export interface ExtractResult {
  videoBytes: Uint8Array;
  source: 'samsung' | 'embedded-mp4';
}

const SAMSUNG_MARKER = new TextEncoder().encode('MotionPhoto_Data');
const FTYP = new TextEncoder().encode('ftyp');

function findSequence(haystack: Uint8Array, needle: Uint8Array, from = 0): number {
  outer: for (let i = from; i <= haystack.length - needle.length; i++) {
    for (let j = 0; j < needle.length; j++) {
      if (haystack[i + j] !== needle[j]) continue outer;
    }
    return i;
  }
  return -1;
}

function isPlausibleMp4Start(bytes: Uint8Array, ftypIndex: number): boolean {
  const boxStart = ftypIndex - 4;
  if (boxStart < 0) return false;
  const size =
    (bytes[boxStart]! << 24) | (bytes[boxStart + 1]! << 16) | (bytes[boxStart + 2]! << 8) | bytes[boxStart + 3]!;
  return size >= 8 && size < 64;
}

export function extractVideo(buffer: ArrayBuffer): ExtractResult | null {
  const bytes = new Uint8Array(buffer);

  const samsungAt = findSequence(bytes, SAMSUNG_MARKER);
  if (samsungAt !== -1) {
    const start = samsungAt + SAMSUNG_MARKER.length;
    if (bytes.length - start > 1024) {
      return { videoBytes: bytes.subarray(start), source: 'samsung' };
    }
  }

  // Pixel & others append a full MP4 after the image; find the last plausible
  // ftyp box that isn't the container's own header (HEIC files start with one).
  let best = -1;
  let from = 512;
  for (;;) {
    const at = findSequence(bytes, FTYP, from);
    if (at === -1) break;
    if (isPlausibleMp4Start(bytes, at)) best = at - 4;
    from = at + 4;
  }
  if (best > 0 && bytes.length - best > 1024) {
    return { videoBytes: bytes.subarray(best), source: 'embedded-mp4' };
  }
  return null;
}

export function outputName(fileName: string): string {
  return fileName.replace(/\.(jpe?g|heic|heif)$/i, '') + '.mp4';
}
