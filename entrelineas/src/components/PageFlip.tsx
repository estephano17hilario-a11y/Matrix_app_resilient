import { animate, MotionValue, useMotionValueEvent } from 'framer-motion';
import { memo, ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
/** Cualquier origen de páginas pintables: un PDF o un texto de ejemplo. */
export interface PageSource { peek(n: number, w: number): HTMLCanvasElement | null; render(n: number, w: number): Promise<HTMLCanvasElement> }
type BookDoc = PageSource;

export type PaperKind = '' | 'sepia' | 'night';
const FILTER: Record<PaperKind, string> = {
  '': 'none',
  sepia: 'sepia(0.38) saturate(0.9) brightness(0.97)',
  night: 'invert(0.92) hue-rotate(180deg) brightness(0.95) contrast(0.95)',
};
// Safari antiguo no soporta ctx.filter: en ese caso se tiñe con CSS (sólo en reposo)
const CAN_FILTER = typeof CanvasRenderingContext2D !== 'undefined' && 'filter' in CanvasRenderingContext2D.prototype;
const PAPER_BG: Record<PaperKind, string> = { '': '#fffdfb', sepia: '#f3e6cf', night: '#1b1826' };

function paint(ctx: CanvasRenderingContext2D, src: CanvasImageSource, paper: PaperKind, sx: number, sy: number, sw: number, sh: number, dw: number, dh: number) {
  ctx.save();
  if (CAN_FILTER && paper) (ctx as any).filter = FILTER[paper];
  ctx.drawImage(src, sx, sy, sw, sh, 0, 0, dw, dh);
  ctx.restore();
}

// Pinta una página de PDF en un <canvas>; usa la caché de forma síncrona para que no haya destellos.
export const PdfPage = memo(function PdfPage({ doc, n, w, paper = '' }: { doc: BookDoc; n: number; w: number; paper?: PaperKind }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    let dead = false;
    const c = ref.current; if (!c) return;
    const g = c.getContext('2d')!;
    const draw = (src: HTMLCanvasElement) => {
      if (dead) return;
      if (c.width !== src.width || c.height !== src.height) { c.width = src.width; c.height = src.height; }
      g.fillStyle = PAPER_BG[paper]; g.fillRect(0, 0, c.width, c.height);
      paint(g, src, paper, 0, 0, src.width, src.height, c.width, c.height);
    };
    const hit = doc.peek(n, w);
    if (hit) draw(hit);
    else { g.fillStyle = PAPER_BG[paper]; g.fillRect(0, 0, c.width, c.height); doc.render(n, w).then(draw).catch(() => {}); }
    return () => { dead = true; };
  }, [doc, n, w, paper]);
  return <canvas ref={ref} width={2} height={2} style={{ width: '100%', height: '100%', display: 'block', background: PAPER_BG[paper], filter: !CAN_FILTER && paper ? FILTER[paper] : undefined }} aria-label={`Página ${n}`} role="img" />;
});

// ───────── hoja que se curva
const N = 16;                 // tiras por hoja: más tiras = curva más suave
const MAX_BEND = 52;          // grados totales que se dobla la hoja a mitad del giro
const WEIGHTS = (() => { const a = Array.from({ length: N }, (_, i) => (i === 0 ? 0 : 0.5 + (i / (N - 1)) * 1.1)); const s = a.reduce((x, y) => x + y, 0); return a.map((v) => v / s); })();
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

function CurlLeaf({ doc, n, w, h, rot, paper, shadow }: { doc: BookDoc; n: number; w: number; h: number; rot: MotionValue<number>; paper: PaperKind; shadow: React.RefObject<HTMLElement | null> }) {
  const root = useRef<HTMLDivElement>(null);
  const strips = useRef<HTMLDivElement[]>([]);
  const shadeF = useRef<HTMLElement[]>([]);
  const shadeB = useRef<HTMLElement[]>([]);
  const glare = useRef<HTMLElement[]>([]);
  const cvs = useRef<HTMLCanvasElement[]>([]);
  const sw = w / N;

  const apply = (deg: number) => {
    const th = clamp(-deg, 0, 180), rad = (th * Math.PI) / 180;
    const bend = MAX_BEND * Math.sin(rad);
    let cum = -th;
    for (let i = 0; i < N; i++) {
      const d = i === 0 ? 0 : bend * WEIGHTS[i];
      if (i > 0) cum += d;
      const el = strips.current[i]; if (!el) continue;
      el.style.transform = `rotateY(${i === 0 ? -th : d}deg)`;
      const a = (cum * Math.PI) / 180;
      const dark = 0.46 * (1 - Math.abs(Math.cos(a)));
      if (shadeF.current[i]) shadeF.current[i].style.opacity = String(dark);
      if (shadeB.current[i]) shadeB.current[i].style.opacity = String(dark * 0.8);
      if (glare.current[i]) glare.current[i].style.opacity = String(0.32 * Math.max(0, -Math.sin(2 * a)));
    }
    if (root.current) root.current.style.opacity = String(th > 128 ? clamp(1 - (th - 128) / 46, 0, 1) : 1);
    const s = shadow.current;
    if (s) {
      const e = Math.max(0, Math.cos(rad)) * 100;
      const alpha = 0.4 * Math.pow(Math.sin(rad), 0.7);
      s.style.background = th <= 0.4 ? 'none' : th < 90
        ? `linear-gradient(90deg, rgba(20,10,50,${alpha * 0.55}) ${Math.max(0, e - 3)}%, rgba(20,10,50,${alpha}) ${e}%, rgba(20,10,50,0) ${Math.min(100, e + 30)}%)`
        : `linear-gradient(90deg, rgba(20,10,50,${alpha * 0.9}), rgba(20,10,50,0) 55%)`;
    }
  };

  // dibuja las tiras desde la caché (sin esperar nada: así no parpadea)
  useLayoutEffect(() => {
    let dead = false;
    const draw = (src: HTMLCanvasElement) => {
      if (dead) return;
      const ratio = src.width / w;
      for (let i = 0; i < N; i++) {
        const c = cvs.current[i]; if (!c) continue;
        const cssW = sw + (i < N - 1 ? 1 : 0);
        c.width = Math.max(1, Math.round(cssW * ratio)); c.height = src.height;
        const g = c.getContext('2d')!;
        g.fillStyle = PAPER_BG[paper]; g.fillRect(0, 0, c.width, c.height);
        paint(g, src, paper, i * sw * ratio, 0, Math.min(src.width - i * sw * ratio, cssW * ratio), src.height, c.width, c.height);
      }
      apply(rot.get());
    };
    const hit = doc.peek(n, w);
    if (hit) draw(hit); else doc.render(n, w).then(draw).catch(() => {});
    return () => { dead = true; };
  }, [doc, n, w, paper]); // eslint-disable-line
  useLayoutEffect(() => { apply(rot.get()); }, []); // eslint-disable-line
  useMotionValueEvent(rot, 'change', apply);

  // estructura anidada: cada tira cuelga de la anterior
  const build = (i: number): ReactNode => (
    <div key={i} className="strip" ref={(el) => { if (el) strips.current[i] = el; }} style={{ left: i === 0 ? 0 : sw, width: sw, height: h }}>
      <canvas ref={(el) => { if (el) cvs.current[i] = el; }} style={{ width: sw + (i < N - 1 ? 1 : 0), height: h }} />
      <i ref={(el) => { if (el) shadeF.current[i] = el; }} style={{ background: '#140a32', opacity: 0 }} />
      <i ref={(el) => { if (el) glare.current[i] = el; }} style={{ background: 'linear-gradient(90deg, rgba(255,255,255,0), rgba(255,255,255,.9) 50%, rgba(255,255,255,0))', opacity: 0, mixBlendMode: 'soft-light' }} />
      <div className={`face back ${paper}`} style={{ width: sw + 1, height: h }}>
        <i ref={(el) => { if (el) shadeB.current[i] = el; }} style={{ background: '#140a32', opacity: 0, backfaceVisibility: 'visible' }} />
        {i === 0 && <i style={{ background: 'linear-gradient(90deg, rgba(60,40,100,.18), rgba(60,40,100,0))', backfaceVisibility: 'visible' }} />}
      </div>
      {i < N - 1 && build(i + 1)}
    </div>
  );
  return <div ref={root} style={{ position: 'absolute', inset: 0, transformStyle: 'preserve-3d' }}>{build(0)}</div>;
}

export interface FlipProps {
  doc: BookDoc; page: number; total: number; w: number; h: number; peek: boolean; rot: MotionValue<number>; reduce?: boolean; paper: PaperKind;
  endCard?: ReactNode; onShown?: (n: number) => void;
}

/** Hoja que gira sobre el lomo y se curva como papel de verdad. */
export function PageFlip({ doc, page, total, w, h, peek, rot, reduce, paper, endCard, onShown }: FlipProps) {
  const [shown, setShown] = useState(page);
  const [anim, setAnim] = useState<null | { dir: 1 | -1; to: number }>(null);
  const [moving, setMoving] = useState(false);
  const run = useRef<{ stop: () => void } | null>(null);
  const shadow = useRef<HTMLElement | null>(null);

  useMotionValueEvent(rot, 'change', (v) => { if (v !== 0 && !moving) setMoving(true); });
  useEffect(() => { onShown?.(shown); }, [shown]); // eslint-disable-line

  useEffect(() => {
    if (page === shown) return;
    run.current?.stop();
    const dir: 1 | -1 = page > shown ? 1 : -1;
    if (reduce || Math.abs(page - shown) > 1) { setAnim(null); setShown(page); rot.set(0); setMoving(false); return; }
    setAnim({ dir, to: page }); setMoving(true);
    const from = dir === 1 ? (rot.get() < -8 ? rot.get() : 0) : -178;
    rot.set(from);
    const frac = dir === 1 ? 1 - Math.abs(from) / 180 : 1;
    run.current = animate(rot, dir === 1 ? -180 : 0, {
      duration: 0.34 + 0.6 * frac, ease: dir === 1 ? [0.42, 0.02, 0.2, 1] : [0.3, 0.05, 0.2, 1],
      onComplete() { setShown(page); setAnim(null); setMoving(false); rot.set(0); },
    });
  }, [page]); // eslint-disable-line

  // al soltar sin pasar página la hoja vuelve a su sitio; si alguien ya votó, asoma un poco
  useEffect(() => {
    if (anim) return;
    const c = animate(rot, peek ? -13 : 0, { type: 'spring', stiffness: 230, damping: 19, onComplete: () => { if (!peek && rot.get() === 0) setMoving(false); } });
    return () => c.stop();
  }, [peek, anim]); // eslint-disable-line

  const leafPage = anim ? (anim.dir === 1 ? shown : anim.to) : shown;
  const underPage = anim ? (anim.dir === 1 ? anim.to : shown) : shown + 1;
  const atEnd = underPage > total;
  const view = Math.round(w * 2.6);

  return (
    <div className="stack3d" style={{ width: w, height: h, position: 'relative' }}>
      <div className="flip-view" style={{ perspective: view, perspectiveOrigin: '50% 45%' }}>
        {moving && (
          <div className={`paper ${paper === 'night' ? 'night' : paper}`} style={{ position: 'absolute', inset: 0 }}>
            {atEnd ? (endCard ?? null) : <PdfPage doc={doc} n={underPage} w={w} paper={paper} />}
            <i ref={(el) => { shadow.current = el; }} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }} />
          </div>
        )}
        {moving
          ? <CurlLeaf doc={doc} n={leafPage} w={w} h={h} rot={rot} paper={paper} shadow={shadow} />
          : <div className={`paper ${paper === 'night' ? 'night' : paper}`} style={{ position: 'absolute', inset: 0 }}>{shown > total ? endCard : <PdfPage doc={doc} n={shown} w={w} paper={paper} />}</div>}
      </div>
    </div>
  );
}
