import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';

const PAGE_W = 595.28; // A4 pt
const PAGE_H = 841.89;
const MARGIN = 40;

export async function htmlToPdfBytes(html: string): Promise<Uint8Array> {
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-10000px;top:0;width:700px;background:#fff;padding:24px';
  host.innerHTML = html;
  document.body.appendChild(host);

  try {
    const canvas = await html2canvas(host, { scale: 2, backgroundColor: '#ffffff', logging: false });
    const contentW = PAGE_W - MARGIN * 2;
    const contentH = PAGE_H - MARGIN * 2;
    const pxPerPt = canvas.width / contentW;
    const pagePx = Math.floor(contentH * pxPerPt);

    const pdf = new jsPDF({ unit: 'pt', format: 'a4' });
    let y = 0;
    let first = true;
    while (y < canvas.height) {
      const sliceH = Math.min(pagePx, canvas.height - y);
      const slice = document.createElement('canvas');
      slice.width = canvas.width;
      slice.height = sliceH;
      slice.getContext('2d')!.drawImage(canvas, 0, y, canvas.width, sliceH, 0, 0, canvas.width, sliceH);
      if (!first) pdf.addPage();
      pdf.addImage(slice.toDataURL('image/jpeg', 0.92), 'JPEG', MARGIN, MARGIN, contentW, sliceH / pxPerPt);
      first = false;
      y += sliceH;
    }
    return new Uint8Array(pdf.output('arraybuffer'));
  } finally {
    host.remove();
  }
}
