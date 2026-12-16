import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, BellRing } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Avatar } from '../components/Avatar';
import { Flame, HeroReaders, Medal, RoomArt, ShelfArt } from '../components/art';
import { spring } from '../components/ui';
import { haptic, sfx } from '../lib/fx';
import { ensureNotifPermission } from '../lib/native';
import { pushLayer } from '../lib/nav';
import { useStore } from '../lib/store';
import { cx } from '../lib/util';

function VoteDemo() {
  const me = useStore((s) => s.user)!;
  const [t, setT] = useState(0);
  useEffect(() => { const i = setInterval(() => setT((x) => (x + 1) % 5), 1100); return () => clearInterval(i); }, []);
  const a = t >= 1 && t <= 3, b = t >= 2 && t <= 3, flip = t === 3;
  return (
    <div style={{ position: 'relative', width: 280, height: 230, margin: '0 auto' }} aria-hidden>
      <div style={{ position: 'absolute', left: 70, top: 8, width: 140, height: 190, perspective: 800 }}>
        <div style={{ position: 'absolute', inset: 0, borderRadius: 8, background: 'var(--surface-2)', boxShadow: 'var(--shadow-m)', padding: 18, display: 'grid', alignContent: 'start', gap: 9 }}>{[90, 100, 70, 95, 60].map((w, i) => <i key={i} style={{ height: 7, width: `${w}%`, borderRadius: 4, background: 'var(--line)' }} />)}</div>
        <motion.div animate={{ rotateY: flip ? -105 : a ? -8 : 0 }} transition={{ duration: flip ? 0.7 : 0.4, ease: [0.5, 0.05, 0.2, 1] }} style={{ position: 'absolute', inset: 0, borderRadius: 8, background: 'var(--surface)', boxShadow: 'var(--shadow-m)', transformOrigin: 'left center', padding: 18, display: 'grid', alignContent: 'start', gap: 9, backfaceVisibility: 'hidden' }}>
          {[100, 85, 95, 60, 90].map((w, i) => <i key={i} style={{ height: 7, width: `${w}%`, borderRadius: 4, background: 'color-mix(in oklab, var(--pink) 25%, var(--line))' }} />)}
        </motion.div>
      </div>
      {[{ left: 0, av: me.avatar, tone: me.color, on: a }, { right: 0, av: 'conejo' as const, tone: 'cielo' as const, on: b }].map((p, i) => (
        <div key={i} style={{ position: 'absolute', top: 70, left: (p as any).left, right: (p as any).right, textAlign: 'center' }}>
          <Avatar kind={p.av} tone={p.tone} size={64} />
          <motion.div animate={{ scale: p.on ? 1 : 0, opacity: p.on ? 1 : 0 }} transition={spring} style={{ position: 'absolute', top: -10, right: -6, width: 26, height: 26, borderRadius: 13, background: 'var(--mint)', color: '#fff', display: 'grid', placeItems: 'center' }}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l5 5L20 7" /></svg></motion.div>
        </div>
      ))}
      <div className="btn btn-primary" style={{ position: 'absolute', bottom: 0, left: '50%', translate: '-50% 0', minHeight: 44, fontSize: 16, padding: '0 20px' }}>Pasar página</div>
    </div>
  );
}

const SLIDES = [
  { title: 'Leer juntos, aunque estén lejos', text: 'Entrelíneas es un rincón de lectura para dos: el mismo libro, la misma página, al mismo tiempo.', art: () => <HeroReaders size={Math.min(300, innerWidth - 70)} /> },
  { title: 'Sube tus libros en PDF', text: 'Cada quien tiene su biblioteca. Sube un PDF y aparece con su portada, listo para leer.', art: () => <div style={{ transform: 'scale(1.25)', margin: '20px 0' }}><ShelfArt /></div> },
  { title: 'Creen una sala', text: 'Tú creas la sala y compartes un código. Cuando tus amigos entren, sus bibliotecas se juntan en una sola.', art: () => <div style={{ transform: 'scale(1.25)', margin: '20px 0' }}><RoomArt /></div> },
  { title: 'Pasen la página a la vez', text: 'La persona anfitriona elige el libro y la página. Para avanzar, los dos tocan «Pasar página»: la hoja gira cuando ambos están listos.', art: () => <VoteDemo /> },
  { title: 'Racha, gráficas y trofeos', text: 'Cada día que lean enciendes tu llama. Mira cuánto leyeron solos y juntos, y desbloquea trofeos.', art: () => <div className="row" style={{ justifyContent: 'center', gap: 4 }}><Flame size={110} level={8} /><div style={{ display: 'grid', gap: 2 }}><Medal k="streak_7" size={76} /></div><Medal k="first_together" size={76} /></div> },
  { title: 'Avisos que sí quieres', text: 'Te recordamos tu hora de lectura y te avisamos cuando un amigo empiece, con un aviso discreto que no tapa lo que haces.', art: () => <div style={{ width: 120, height: 120, borderRadius: 60, background: 'var(--pink-soft)', display: 'grid', placeItems: 'center', color: 'var(--pink-ink)', margin: '30px auto', animation: 'bob 3s ease-in-out infinite' }}><BellRing size={56} /></div>, notif: true },
];

export default function Onboarding({ onDone }: { onDone: () => void }) {
  const [i, setI] = useState(0);
  const [dir, setDir] = useState(1);
  const last = i === SLIDES.length - 1;
  const s = SLIDES[i];
  const go = (n: number) => { setDir(n > i ? 1 : -1); setI(n); sfx.tick(); haptic('select'); };
  async function finish(practice = false) {
    if (last) await ensureNotifPermission().catch(() => {});
    sfx.chime(); onDone(); if (practice) setTimeout(() => pushLayer({ type: 'practice' }), 400);
  }
  return (
    <motion.div className="app" style={{ position: 'fixed', zIndex: 70, display: 'grid', placeItems: 'center' }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, scale: 1.04 }} transition={{ duration: 0.3 }} role="dialog" aria-label="Tutorial de bienvenida">
      <div style={{ width: '100%', maxWidth: 460, height: '100%', display: 'flex', flexDirection: 'column', padding: 'calc(var(--sat) + 16px) 24px calc(var(--sab) + 22px)', position: 'relative' }}>
        <div className="row" style={{ justifyContent: 'space-between', minHeight: 44 }}>
          <div className="row" style={{ gap: 6 }} role="tablist" aria-label="Pasos">{SLIDES.map((_, k) => <motion.i key={k} animate={{ width: k === i ? 26 : 8, background: k === i ? 'var(--pink)' : 'var(--ink-3)', opacity: k === i ? 1 : 0.35 }} transition={spring} style={{ height: 8, borderRadius: 4 }} />)}</div>
          {!last && <button className="btn btn-ghost" onClick={() => finish(false)}>Saltar</button>}
        </div>
        <div style={{ flex: 1, display: 'grid', alignItems: 'center', minHeight: 0 }}>
          <AnimatePresence mode="wait" custom={dir} initial={false}>
            <motion.div key={i} custom={dir} initial={{ opacity: 0, x: dir * 60 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: dir * -60 }} transition={{ ...spring, stiffness: 300 }} style={{ textAlign: 'center' }}
              drag="x" dragConstraints={{ left: 0, right: 0 }} dragElastic={0.25} onDragEnd={(_, p) => { if (p.offset.x < -70 && !last) go(i + 1); else if (p.offset.x > 70 && i > 0) go(i - 1); }}>
              <div style={{ minHeight: 250, display: 'grid', alignItems: 'center' }}>{s.art()}</div>
              <h1 className="t-large" style={{ margin: '18px 0 10px', fontSize: 31 }}>{s.title}</h1>
              <p className="muted" style={{ fontSize: 17, fontWeight: 700, maxWidth: 370, margin: '0 auto' }}>{s.text}</p>
            </motion.div>
          </AnimatePresence>
        </div>
        <div className="stack" style={{ ['--gap' as any]: '8px' }}>
          {last ? (<>
            <button className="btn btn-primary btn-block" style={{ minHeight: 58 }} onClick={() => finish(false)}><BellRing size={20} /> Activar avisos y empezar</button>
            <button className="btn btn-soft btn-block" onClick={() => finish(true)}>Primero practicar pasar página</button>
          </>) : (
            <div className="row" style={{ gap: 10 }}>
              {i > 0 && <button className="btn btn-plain" style={{ minHeight: 58 }} onClick={() => go(i - 1)} aria-label="Atrás">←</button>}
              <button className={cx('btn btn-primary grow')} style={{ minHeight: 58 }} onClick={() => go(i + 1)}>Siguiente <ArrowRight size={20} /></button>
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}
