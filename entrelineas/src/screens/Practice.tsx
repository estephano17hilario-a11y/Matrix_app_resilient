// Práctica guiada: un compañero simulado ("Lumi") vota para que aprendas el gesto de pasar página juntos.
import { AnimatePresence, motion, useMotionValue, useReducedMotion } from 'framer-motion';
import { ArrowRight, ChevronLeft } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Avatar } from '../components/Avatar';
import { PageFlip, PageSource } from '../components/PageFlip';
import { spring } from '../components/ui';
import { confetti, haptic, sfx } from '../lib/fx';
import { useStore } from '../lib/store';

const PAGES = [
  { t: 'El faro de las dos linternas', p: ['Había una vez un faro pequeñito al borde del mar. Tenía dos linternas: una rosa y una azul.', 'Cada noche, una de ellas se encendía primero y esperaba, con paciencia, a que la otra también despertara.'] },
  { t: 'Capítulo uno', p: ['Solo cuando las dos luces brillaban al mismo tiempo, el faro giraba su gran ojo dorado y el mar entero se llenaba de luz.', '«¿Listas?», susurraba el viento. Y las dos linternas respondían a la vez.'] },
  { t: 'Capítulo dos', p: ['Así pasaban las páginas del cielo: una estrella, luego otra, y entonces la noche se daba la vuelta con suavidad.', 'Leer con tus besties es eso: esperarse un segundo para llegar al mismo renglón.'] },
  { t: 'Fin del ensayo', p: ['Ya sabes cómo se pasa una página de a dos.', 'Cuando abras un libro de verdad, tu amiga o amigo verá el mismo texto, al mismo tiempo que tú. 💗'] },
];
function wrap(g: CanvasRenderingContext2D, text: string, max: number): string[] {
  const out: string[] = []; let line = '';
  for (const word of text.split(' ')) {
    const t = line ? `${line} ${word}` : word;
    if (g.measureText(t).width > max && line) { out.push(line); line = word; } else line = t;
  }
  if (line) out.push(line);
  return out;
}

/** Páginas de ensayo pintadas en canvas: así usan el mismo pase de página curvo que los libros. */
const textSource: PageSource = (() => {
  const cache = new Map<string, HTMLCanvasElement>();
  const dpr = () => Math.min(2.5, window.devicePixelRatio || 1);
  const key = (n: number, w: number) => `${n}:${Math.round(w)}:${dpr()}`;
  return {
    peek: (n, w) => cache.get(key(n, w)) || null,
    render(n, w) {
      const hit = cache.get(key(n, w)); if (hit) return Promise.resolve(hit);
      const d = dpr(), h = Math.round(w / 0.72);
      const c = document.createElement('canvas'); c.width = Math.round(w * d); c.height = Math.round(h * d);
      const g = c.getContext('2d')!; g.scale(d, d);
      g.fillStyle = '#fffdfb'; g.fillRect(0, 0, w, h);
      const p = PAGES[n - 1];
      if (p) {
        const pad = w * 0.11, max = w - pad * 2; let y = h * 0.12;
        g.textBaseline = 'alphabetic'; g.fillStyle = '#c4235c';
        g.font = `800 ${Math.max(18, w * 0.075)}px Nunito, system-ui, sans-serif`;
        for (const l of wrap(g, p.t, max)) { y += w * 0.085; g.fillText(l, pad, y); }
        y += w * 0.04; g.fillStyle = '#2a2347';
        const fs = Math.max(13, w * 0.047); g.font = `600 ${fs}px Nunito, system-ui, sans-serif`;
        for (const para of p.p) { for (const l of wrap(g, para, max)) { y += fs * 1.55; g.fillText(l, pad, y); } y += fs * 0.7; }
        g.fillStyle = '#8f89ad'; g.font = `700 ${Math.max(11, w * 0.036)}px Nunito, system-ui, sans-serif`; g.textAlign = 'center'; g.fillText(String(n), w / 2, h - h * 0.05);
      }
      cache.set(key(n, w), c); return Promise.resolve(c);
    },
  };
})();

const STEPS = [
  'Toca «Pasar página». Lumi también debe estar lista.',
  'Esta vez Lumi se adelanta. ¡Verás su aviso! Toca «Pasar página» para acompañarla.',
  'Tip: también puedes deslizar la hoja hacia la izquierda con el dedo.',
  '¡Listo! Ya sabes leer juntos.',
];

export default function Practice({ onClose }: { onClose: () => void }) {
  const me = useStore((s) => s.user)!;
  const reduce = !!useReducedMotion();
  const rot = useMotionValue(0);
  const [page, setPage] = useState(1);
  const [mine, setMine] = useState(false);
  const [bot, setBot] = useState(false);
  const [step, setStep] = useState(0);
  const timers = useRef<number[]>([]);
  const [w, setW] = useState(300);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { const f = () => { const r = box.current; if (r) setW(Math.min(r.clientWidth - 28, (r.clientHeight - 28) * 0.72, 420)); }; f(); addEventListener('resize', f); return () => removeEventListener('resize', f); }, []);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)); };

  // El paso 2: Lumi vota primero
  useEffect(() => { if (step === 1 && page === 2) later(() => { setBot(true); sfx.vote(); haptic('light'); }, 1100); }, [step, page]);

  function commit() {
    setMine(false); setBot(false);
    setPage((p) => { const n = Math.min(PAGES.length, p + 1); return n; });
    sfx.turn('next'); haptic('medium');
  }
  useEffect(() => {
    if (page === 1) return;
    if (page === 2 && step === 0) later(() => setStep(1), 900);
    if (page === 3 && step === 1) later(() => setStep(2), 900);
    if (page === 4) { setStep(3); later(() => { sfx.chime(); confetti({ count: 120 }); }, 800); }
  }, [page]); // eslint-disable-line

  function press() {
    if (page >= PAGES.length) { onClose(); return; }
    if (mine) { setMine(false); sfx.unvote(); return; }
    setMine(true); sfx.vote(); haptic('medium');
    if (bot) { later(commit, 120); return; }
    if (step === 0 || step === 2) later(() => { setBot(true); sfx.vote(); later(commit, 220); }, 1400);
    else if (step === 1) later(() => { setBot(true); later(commit, 220); }, 600);
  }

  const peek = mine && !bot;
  return (
    <div className="reader" style={{ background: 'linear-gradient(180deg, var(--bg), var(--bg-2))' }}>
      <header className="reader-top">
        <button className="icon-btn" aria-label="Salir de la práctica" onClick={onClose}><ChevronLeft size={24} /></button>
        <div className="grow" style={{ textAlign: 'center' }}><div className="t-head" style={{ fontSize: 16 }}>Práctica</div><div className="t-cap">Con Lumi, tu compañera de ensayo</div></div>
        <span style={{ width: 44 }} />
      </header>

      <div className="row" style={{ justifyContent: 'center', gap: 10, padding: '0 14px 6px', zIndex: 4 }}>
        {[{ n: 'Tú', a: me.avatar, c: me.color, v: mine }, { n: 'Lumi', a: 'koala' as const, c: 'menta' as const, v: bot }].map((m) => (
          <div key={m.n} className="row" style={{ gap: 8, padding: '5px 12px 5px 5px', borderRadius: 24, background: 'var(--glass)', border: '1px solid var(--glass-line)' }}>
            <Avatar kind={m.a} tone={m.c} size={30} online />
            <span className="t-cap" style={{ color: 'var(--ink)', fontSize: 13 }}>{m.n}</span>
            <AnimatePresence>{m.v && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={spring} style={{ width: 20, height: 20, borderRadius: 10, background: 'var(--mint)', color: '#fff', display: 'grid', placeItems: 'center' }}><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l5 5L20 7" /></svg></motion.span>}</AnimatePresence>
          </div>
        ))}
      </div>

      <div ref={box} className="reader-stage" style={{ flex: 1 }}>
        <PageFlip doc={textSource} page={page} total={PAGES.length} w={w} h={Math.round(w / 0.72)} peek={peek} rot={rot} reduce={reduce} paper="" />
      </div>

      <footer className="reader-bottom">
        <div className="dock" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 12, padding: 14 }}>
          <AnimatePresence mode="wait">
            <motion.p key={step} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} className="t-sub" style={{ textAlign: 'center', color: 'var(--ink)', fontWeight: 700, minHeight: 42, display: 'grid', placeItems: 'center' }}>{STEPS[step]}</motion.p>
          </AnimatePresence>
          <div style={{ position: 'relative' }}>
            <AnimatePresence>{bot && !mine && (
              <motion.div initial={{ opacity: 0, y: 10, scale: 0.8 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0 }} transition={spring} style={{ position: 'absolute', bottom: 'calc(100% + 8px)', left: '50%', translate: '-50% 0', whiteSpace: 'nowrap' }}>
                <div className="row" style={{ gap: 8, padding: '6px 14px 6px 6px', borderRadius: 24, background: 'var(--surface)', boxShadow: 'var(--shadow-m)' }}><Avatar kind="koala" tone="menta" size={30} /><b className="t-head" style={{ fontSize: 15 }}>Lumi ya quiere pasar</b></div>
              </motion.div>
            )}</AnimatePresence>
            <button className="btn turn-btn" onClick={press} style={{ width: '100%', background: mine && !bot ? 'var(--lila-soft)' : 'linear-gradient(180deg, #ff6c9c, var(--pink))', color: mine && !bot ? 'var(--lila)' : '#fff', boxShadow: mine && !bot ? 'none' : '0 12px 26px -8px var(--pink-glow)' }}>
              {page >= PAGES.length ? '¡Terminar práctica!' : mine && !bot ? <span className="row" style={{ gap: 10 }}>Esperando a Lumi<span className="dots"><i /><i /><i /></span></span> : <>Pasar página <ArrowRight size={22} /></>}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
