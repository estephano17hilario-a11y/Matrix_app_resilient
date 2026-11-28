// pdf.js: abre libros del servidor (con Range), renderiza páginas con caché y extrae portada/metadatos al subir.
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
// @ts-ignore  (Vite devuelve la URL del worker)
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { fileUrl, getToken } from './api';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

type Doc = pdfjs.PDFDocumentProxy;

export class BookDoc {
  private cache = new Map<string, HTMLCanvasElement>();
  private pending = new Map<string, Promise<HTMLCanvasElement>>();
  private aspects = new Map<number, number>();
  constructor(public id: string, public doc: Doc) {}
  get pages() { return this.doc.numPages; }

  async aspect(n: number): Promise<number> {
    const hit = this.aspects.get(n); if (hit) return hit;
    const p = await this.doc.getPage(n);
    const v = p.getViewport({ scale: 1 });
    const a = v.width / v.height; this.aspects.set(n, a); return a;
  }
  cachedAspect(n: number) { return this.aspects.get(n); }
  peek(n: number, w: number): HTMLCanvasElement | null {
    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    return this.cache.get(`${n}:${Math.round(w)}:${dpr}`) || null;
  }
  prefetch(pages: number[], w: number) { for (const p of pages) if (p >= 1 && p <= this.pages && !this.peek(p, w)) this.render(p, w).catch(() => {}); }

  // devuelve un canvas ya pintado a ancho CSS `w` (≈ nítido en pantallas retina)
  render(n: number, w: number): Promise<HTMLCanvasElement> {
    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    const key = `${n}:${Math.round(w)}:${dpr}`;
    const hit = this.cache.get(key);
    if (hit) { this.cache.delete(key); this.cache.set(key, hit); return Promise.resolve(hit); }
    const inflight = this.pending.get(key); if (inflight) return inflight;
    const job = (async () => {
      const page = await this.doc.getPage(n);
      const base = page.getViewport({ scale: 1 });
      this.aspects.set(n, base.width / base.height);
      const scale = (w * dpr) / base.width;
      const vp = page.getViewport({ scale });
      const cv = document.createElement('canvas');
      cv.width = Math.floor(vp.width); cv.height = Math.floor(vp.height);
      const g = cv.getContext('2d', { alpha: false })!;
      g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height);
      await page.render({ canvasContext: g, viewport: vp, canvas: cv } as any).promise;
      page.cleanup();
      this.cache.set(key, cv);
      while (this.cache.size > 14) this.cache.delete(this.cache.keys().next().value as string);
      return cv;
    })().finally(() => this.pending.delete(key));
    this.pending.set(key, job);
    return job;
  }
  destroy() { this.cache.clear(); this.doc.destroy().catch(() => {}); }
}

const open = new Map<string, Promise<BookDoc>>();
export function openBook(id: string): Promise<BookDoc> {
  let p = open.get(id);
  if (!p) {
    p = pdfjs.getDocument({ url: fileUrl(id), httpHeaders: { Authorization: `Bearer ${getToken()}` }, rangeChunkSize: 1 << 19, disableAutoFetch: true, isEvalSupported: false }).promise
      .then((d) => new BookDoc(id, d))
      .catch((e) => { open.delete(id); throw e; });
    open.set(id, p);
  }
  return p;
}
export function closeBook(id: string) { const p = open.get(id); open.delete(id); p?.then((b) => b.destroy()); }

function prettyName(name: string) {
  return name.replace(/\.pdf$/i, '').replace(/[_]+/g, ' ').replace(/\s*[-–]\s*/g, ' – ').replace(/\s+/g, ' ').trim();
}

export async function inspectPdf(file: File): Promise<{ title: string; author: string; pages: number; cover: Blob | null }> {
  const buf = await file.arrayBuffer();
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buf), isEvalSupported: false }).promise;
  let title = '', author = '';
  try {
    const m: any = await doc.getMetadata();
    title = String(m?.info?.Title || '').trim(); author = String(m?.info?.Author || '').trim();
  } catch {}
  if (!title || title.length < 2 || /^(untitled|microsoft word|sin título)/i.test(title)) title = prettyName(file.name);
  let cover: Blob | null = null;
  try {
    const page = await doc.getPage(1);
    const base = page.getViewport({ scale: 1 });
    const vp = page.getViewport({ scale: 440 / base.width });
    const cv = document.createElement('canvas'); cv.width = Math.floor(vp.width); cv.height = Math.floor(vp.height);
    const g = cv.getContext('2d', { alpha: false })!; g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height);
    await page.render({ canvasContext: g, viewport: vp, canvas: cv } as any).promise;
    cover = await new Promise<Blob | null>((r) => cv.toBlob(r, 'image/jpeg', 0.84));
  } catch {}
  const pages = doc.numPages;
  doc.destroy().catch(() => {});
  return { title, author, pages, cover };
}
