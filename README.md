# staysprivate-core

The file-conversion code behind [staysprivate.com](https://staysprivate.com) — a suite of browser-based file tools that process everything **locally on the user's device**. No uploads, no servers, no accounts.

This repository exists so the privacy claim is checkable. You can read exactly what these tools do with your files, and reuse any of it.

## Why publish this?

A privacy tool that asks you to take its word for it isn't much of a privacy tool. The claim on the site is that your files never leave your device — this is the code that backs it up. Run it yourself, audit it, or drop it into your own project.

## What's here

| Module | What it does |
|---|---|
| `motionphoto.ts` | Extracts the embedded MP4 from Samsung / Google Pixel Motion Photos |
| `emailtopdf.ts` | Parses EML (RFC 822) and MSG (Outlook) emails into a renderable structure |
| `htmltopdf.ts` | Renders HTML to a paginated PDF in the browser |
| `mbox.ts` | Streams an MBOX mailbox (Google Takeout, Thunderbird) into individual messages |
| `bankexport.ts` | Converts bank CSV transactions into QBO, OFX and QIF for QuickBooks / Quicken / Xero |
| `docxclean.ts` | Strips metadata, comments, tracked changes and revision IDs from DOCX/XLSX/PPTX |
| `takeout.ts` | Matches Google Photos Takeout JSON sidecars to photos and restores EXIF dates |
| `contacts.ts` | vCard ↔ CSV conversion, including quoted-printable and vCard 2.1/3.0/4.0 |
| `ics.ts` | Builds iCalendar (.ics) files from tabular event data |
| `renamer.ts` | Plans bulk file renames from a spreadsheet, with conflict detection |

Everything is dependency-light TypeScript that runs in the browser. Anything needing a heavier library (PDF generation, HEIC decoding, C2PA verification) uses the established open-source package for that job rather than reinventing it.

## Some details worth knowing

A few of these handle edge cases that commonly break other implementations:

- **`takeout.ts`** — Google's sidecar filenames are inconsistent: they truncate long names at 51 characters, move the `(1)` on duplicates (`IMG_1234(1).jpg` → `IMG_1234.jpg(1).json`), use `supplemental-metadata.json` in newer exports, and point `-edited` copies at the original's sidecar. All four patterns are handled.
- **`contacts.ts`** — quoted-printable in vCard 2.1 must be decoded as UTF-8 *bytes*, not per-character. Decoding it character-by-character is why accented names arrive as `JosÃ©` in many converters.
- **`docxclean.ts`** — accepting tracked changes in Word doesn't remove the underlying revision data. This resolves changes at the XML level and strips `w:rsid*` attributes, author names and printer settings.
- **`bankexport.ts`** — handles both single-amount and separate debit/credit column layouts, and EU-style `1.234,56` decimals.

## Usage

```ts
import { extractVideo, outputName } from './src/motionphoto';

const buffer = await file.arrayBuffer();
const result = extractVideo(buffer);
if (result) {
  const blob = new Blob([result.videoBytes], { type: 'video/mp4' });
  // save blob as outputName(file.name)
}
```

Each module is standalone — copy the one you need, no build step required.

## What's not here

The site's licensing and payment code is not open source. Everything that touches your files is.

## Contributing

Bug reports and edge cases are very welcome — especially real-world files that break a parser. Please don't attach files containing personal data; a description of the structure is usually enough.

## Licence

MIT — see [LICENSE](LICENSE).

---

Built by [Muhammad Rashid Nawaz](https://staysprivate.com/about/). The hosted tools are at [staysprivate.com](https://staysprivate.com).
