import { AnimatePresence, motion, PanInfo, useMotionValue, useReducedMotion } from 'framer-motion';
import { ArrowRight, BookOpenCheck, Check, ChevronLeft, ChevronRight, Heart, Maximize2, Minimize2, SlidersHorizontal } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Avatar } from '../components/Avatar';
import { PageFlip, PaperKind } from '../components/PageFlip';
import { Segmented, Sheet, Spinner, Toggle, spring } from '../components/ui';
import { api, Book, Room } from '../lib/api';
import { confetti, haptic, prefs, sfx } from '../lib/fx';
import { BookDoc, openBook } from '../lib/pdf';
import { errMsg, findBook, loadStats, onBus, toast, useStore } from '../lib/store';
import { clamp, localDay } from '../lib/util';

export type Paper = 'claro' | 'sepia' | 'noche';
export interface RPrefs { paper: Paper; fit: 'page' | 'width'; immersive: boolean }
export const loadReaderPrefs = (): RPrefs => { try { return { paper: 'claro', fit: 'page', immersive: false, ...JSON.parse(localStorage.getItem('el.reader') || '{}') }; } catch { return { paper: 'claro', fit: 'page', immersive: false }; } };
const BG: Record<Paper, string> = {
  claro: 'color-mix(in oklab, var(--bg) 100%, #fff)',
  sepia: '#efe2cb',
  noche: '#100e1d',
};
const SWATCH: Record<Paper, { bg: string; ink: string; label: string }> = {
  claro: { bg: '#fffdfb', ink: '#2a2347', label: 'Claro' },
  sepia: { bg: '#f3e6cf', ink: '#5b4630', label: 'Sepia' },
  noche: { bg: '#1b1826', ink: '#e8e4ff', label: 'Noche' },
};
const KIND: Record<Paper, PaperKind> = { claro: '', sepia: 'sepia', noche: 'night' };
const EMOJIS = ['💗', '😂', '😮', '😭', '🔥', '🥰', '👏', '✨'];
const TOP_BAR = 54, DOCK = 78, ROW = 40;

// medidas de zonas seguras en px (para calcular el tamaño de la página)
function safeInsets() {
  const p = document.createElement('div');
  p.style.cssText = 'position:fixed;visibility:hidden;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)';
  document.body.appendChild(p);
  const cs = getComputedStyle(p);
  const r = { t: parseFloat(cs.paddingTop) || 0, r: parseFloat(cs.paddingRight) || 0, b: parseFloat(cs.paddingBottom) || 0, l: parseFloat(cs.paddingLeft) || 0 };
  p.remove(); return r;
}

export default function Reader({ bookId, roomId, onClose }: { bookId: string; roomId?: string; onClose: () => void }) {
  const me = useStore((s) => s.user)!;
  const meta = useStore((s) => findBook(s, bookId)) as Book | null;
  const room = useStore((s) => (roomId ? s.rooms.find((r) => r.id === roomId) : undefined)) as Room | undefined;
  const reduce = !!useReducedMotion();
  const book = meta || room?.book || null;

  const [doc, setDoc] = useState<BookDoc | null>(null);
  const [error, setError] = useState('');
  const [rp, setRp] = useState<RPrefs>(loadReaderPrefs);
  const [solo, setSolo] = useState(1);
  const [pending, setPending] = useState<null | 'next' | 'prev'>(null);
  const [settings, setSettings] = useState(false);
  const [paperMenu, setPaperMenu] = useState(false);
  const [reacts, setReacts] = useState(false);
  const [floaters, setFloaters] = useState<{ id: number; emoji: string; x: number; who?: Room['members'][number] }[]>([]);
  const [finished, setFinished] = useState(false);
  const [stage, setStage] = useState({ w: 360, h: 640 });
  const [aspect, setAspect] = useState(0.707);
  const [shown, setShown] = useState(1);
  const inset = useMemo(safeInsets, []);
  const stageRef = useRef<HTMLDivElement>(null);
  const rot = useMotionValue(0);
  const lastTurn = useRef(Date.now());
  const wasDone = useRef<boolean | null>(null);
  const panning = useRef(false);

  const inRoom = !!roomId && !!room;
  const total = doc?.pages || book?.pages || 1;
  const page = clamp(inRoom ? room!.page : solo, 1, total);
  const meMember = room?.members.find((m) => m.id === me.id);
  const others = room?.members.filter((m) => m.id !== me.id) || [];
  const readers = room?.members.filter((m) => m.reading) || [];
  const othersReading = others.filter((m) => m.reading);
  const waiting = othersReading.length > 0;
  const myVote = inRoom ? (pending ?? meMember?.vote ?? null) : null;
  const votesIn = readers.filter((m) => (m.id === me.id ? !!myVote : !!m.vote)).length;
  const pendingNames = othersReading.filter((m) => !m.vote).map((m) => m.name.split(' ')[0]);
  const theirVote = othersReading.find((m) => m.vote);
  const peek = !!myVote && waiting;
  const isHost = room?.host_id === me.id;
  const imm = rp.immersive;
  const kind = KIND[rp.paper];

  useEffect(() => { localStorage.setItem('el.reader', JSON.stringify(rp)); }, [rp]);
  useEffect(() => { if (meMember) setPending(null); }, [meMember?.vote, room?.page]);

  // abrir el PDF
  useEffect(() => {
    let live = true;
    openBook(bookId).then(async (d) => { if (!live) return; setAspect(await d.aspect(1)); setDoc(d); }).catch(() => live && setError('No pudimos abrir este libro. Puede que esté prestado o que ya no esté disponible.'));
    return () => { live = false; };
  }, [bookId]);

  // lectura en solitario: continuar donde se quedó
  useEffect(() => {
    if (inRoom) return;
    api<{ page: number }>(`/api/progress/${bookId}`).then((r) => setSolo(r.page || 1)).catch(() => {});
  }, [bookId, inRoom]);

  // presencia en la sala
  useEffect(() => {
    if (!roomId) return;
    const beat = () => api(`/api/rooms/${roomId}/presence`, { body: { here: true, mode: 'reader' } }).catch(() => {});
    beat(); const t = setInterval(beat, 9000);
    const onVis = () => { if (!document.hidden) beat(); }; document.addEventListener('visibilitychange', onVis);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', onVis); api(`/api/rooms/${roomId}/presence`, { body: { here: false } }).catch(() => {}); };
  }, [roomId]);

  // medir el escenario (pantalla completa)
  useEffect(() => {
    const el = stageRef.current; if (!el) return;
    const ro = new ResizeObserver(() => setStage({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el); setStage({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  // ── tamaño de la página: se dibuja una sola vez al máximo y se escala según los controles visibles
  const rowH = inRoom ? ROW : 0;
  const regions = {
    chrome: { t: inset.t + TOP_BAR + rowH, b: inset.b + DOCK },
    // inmersivo: la página casi toca los bordes; en sala queda solo el botón de pasar página
    full: { t: inset.t + 6, b: inset.b + (inRoom ? 72 : 6) },
  };
  const side = Math.max(inset.l, inset.r) + (stage.w > 700 ? 20 : 4);
  const availW = stage.w - side * 2;
  const reg = imm ? regions.full : regions.chrome;
  const bigH = stage.h - regions.full.t - regions.full.b;
  let pwFull = Math.min(availW, bigH * aspect);
  if (rp.fit === 'width') pwFull = Math.min(stage.w - side * 2, 960);
  pwFull = Math.max(160, Math.floor(pwFull / 16) * 16);
  const phFull = Math.round(pwFull / aspect);
  const fitScale = rp.fit === 'width' ? 1 : Math.min(1, (availW) / pwFull, (stage.h - reg.t - reg.b) / phFull);
  const cx = (stage.w - pwFull) / 2;
  const cy = rp.fit === 'width' ? 0 : reg.t + ((stage.h - reg.t - reg.b) - phFull) / 2;

  // precarga vecinos
  useEffect(() => { doc?.prefetch([page, page + 1, page + 2, page - 1], pwFull); }, [doc, page, pwFull]);

  // sonido al cambiar de página + progreso de la racha
  const prevPage = useRef(page);
  useEffect(() => {
    if (prevPage.current === page) return;
    const dir = page > prevPage.current ? 'next' : 'prev';
    prevPage.current = page; lastTurn.current = Date.now();
    sfx.turn(dir); haptic('medium');
    stageRef.current?.scrollTo({ top: 0 });
    const t = setTimeout(async () => {
      const before = wasDone.current;
      const s = await loadStats().catch(() => null);
      if (!s) return;
      if (before === false && s.streak.todayDone) { sfx.chime(); confetti({ count: 110 }); toast(`¡Racha de ${s.streak.current} ${s.streak.current === 1 ? 'día' : 'días'}!`, { body: 'Tu llama se encendió hoy', icon: '🔥' }); }
      else if (before !== null && s.streak.todayPages === s.streak.goal) { confetti({ count: 70 }); toast('¡Meta de hoy cumplida!', { body: `${s.streak.goal} páginas leídas`, icon: '🎯' }); }
      wasDone.current = s.streak.todayDone;
    }, 1100);
    return () => clearTimeout(t);
  }, [page]);
  useEffect(() => { loadStats().then((s) => { wasDone.current = s.streak.todayDone; }).catch(() => {}); }, []);

  // fin de libro en sala: celebración (el resumen llega solo cuando el servidor cierra la sesión)
  useEffect(() => onBus<{ room: Room; turn?: any }>('room', ({ room: r, turn }) => {
    if (r.id === roomId && turn && r.book && turn.to >= (r.book.pages || 99999) && turn.dir === 'next') setTimeout(() => celebrate(true), 900);
  }), [roomId]); // eslint-disable-line

  // reacciones
  useEffect(() => onBus<any>('react', (e) => {
    if (e.id !== roomId) return;
    const who = room?.members.find((m) => m.id === e.from);
    setFloaters((f) => [...f.slice(-12), { id: Math.random(), emoji: e.emoji, x: 12 + Math.random() * 70, who }]);
    sfx.heart(); if (e.from !== me.id) haptic('light');
  }), [roomId, room?.members, me.id]);

  function celebrate(group = false) { if (!group) setFinished(true); sfx.chime(); haptic('success'); confetti({ count: 160, power: 1.3 }); }

  const logSolo = useCallback((to: number, from: number) => {
    const secs = Math.min(300, Math.max(3, Math.round((Date.now() - lastTurn.current) / 1000)));
    api('/api/sessions', { body: { book_id: bookId, pages: to > from ? 1 : 0, seconds: to > from ? secs : 0, day: localDay(), hour: new Date().getHours() } }).catch(() => {});
    api(`/api/progress/${bookId}`, { method: 'PUT', body: { page: to } }).catch(() => {});
  }, [bookId]);

  // ── pasar página (votar en sala, directo en solitario)
  const turn = useCallback(async (dir: 'next' | 'prev') => {
    if (!doc) return;
    if (!inRoom) {
      const to = clamp(solo + (dir === 'next' ? 1 : -1), 1, total);
      if (to === solo) { if (dir === 'next' && solo >= total) celebrate(); return; }
      setSolo(to); logSolo(to, solo);
      if (to >= total && dir === 'next') setTimeout(celebrate, 900);
      return;
    }
    if (dir === 'next' && page >= total && !waiting) { await api(`/api/rooms/${roomId}/turn`, { body: { dir, hour: new Date().getHours(), day: localDay() } }).catch(() => {}); celebrate(true); return; }
    const cancelling = (myVote === dir);
    setPending(cancelling ? null : dir);
    cancelling ? sfx.unvote() : sfx.vote(); haptic(cancelling ? 'light' : 'medium');
    try { await api(`/api/rooms/${roomId}/turn`, { body: { dir, hour: new Date().getHours(), day: localDay() } }); }
    catch (e) { setPending(null); toast('No se pudo', { body: errMsg(e), icon: '😿' }); }
  }, [doc, inRoom, solo, total, page, roomId, myVote, waiting, logSolo]); // eslint-disable-line

  // teclado
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (settings) return;
      if (e.key === 'ArrowRight' || e.key === 'PageDown' || (e.key === ' ' && !(e.target instanceof HTMLButtonElement))) { e.preventDefault(); turn('next'); }
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); turn('prev'); }
      else if (e.key === 'Escape') { if (paperMenu) setPaperMenu(false); else onClose(); }
      else if (e.key === 'f' || e.key === 'F') setRp((r) => ({ ...r, immersive: !r.immersive }));
    };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [turn, settings, onClose, paperMenu]);

  // gesto: la hoja sigue al dedo y al soltar se "vota"
  const onPan = (_: unknown, i: PanInfo) => {
    if (Math.abs(i.offset.x) < 8 && !panning.current) return;
    if (Math.abs(i.offset.y) > Math.abs(i.offset.x) * 1.4 && !panning.current) return;
    panning.current = true;
    if (i.offset.x < 0) rot.set(clamp((i.offset.x / (pwFull * fitScale)) * 170, -150, 0));
  };
  const onPanEnd = (_: unknown, i: PanInfo) => {
    if (!panning.current) return; panning.current = false;
    if (i.offset.x < -70 || i.velocity.x < -500) turn('next');
    else if (i.offset.x > 70 || i.velocity.x > 500) turn('prev');
    else rot.set(rot.get());
  };
  // toques: bordes pasan página, el centro muestra u oculta los controles
  const onTap = (e: MouseEvent | TouchEvent | PointerEvent, ) => {
    if (panning.current || paperMenu) { setPaperMenu(false); return; }
    const x = (e as PointerEvent).clientX ?? 0; const w = stage.w;
    if (x < w * 0.22) turn('prev'); else if (x > w * 0.78) turn('next');
    else setRp((r) => ({ ...r, immersive: !r.immersive }));
  };

  const partner = othersReading[0] || others[0];
  const progress = total > 1 ? (shown - 1) / (total - 1) : 0;
  const lastPage = page >= total;
  const react = (emoji: string) => { api(`/api/rooms/${roomId}/react`, { body: { emoji } }).catch(() => {}); setReacts(false); haptic('light'); };

  const statusLine = useMemo(() => {
    if (!inRoom) return 'Leyendo a tu ritmo';
    if (!others.length) return 'Sala sin más personas';
    if (!waiting) return `${partner?.name.split(' ')[0]} no está en la lectura`;
    if (myVote && pendingNames.length) return `Esperando a ${pendingNames.slice(0, 2).join(' y ')}${pendingNames.length > 2 ? ` y ${pendingNames.length - 2} más` : ''}`;
    if (!myVote && theirVote) return `${votesIn} de ${readers.length} listos para pasar`;
    return `Leyendo con ${othersReading.length > 2 ? `${othersReading.length} amigos` : othersReading.map((m) => m.name.split(' ')[0]).join(' y ')}`;
  }, [inRoom, others.length, waiting, partner?.name, myVote, theirVote, othersReading, pendingNames.join(','), votesIn, readers.length]); // eslint-disable-line

  const topShown = !imm;
  const dockShown = !imm || inRoom;
  const themeAttr = rp.paper === 'noche' ? 'dark' : rp.paper === 'sepia' ? 'light' : undefined;
  const sw = SWATCH[rp.paper];

  return (
    <div className="reader" data-theme={themeAttr} style={{ background: BG[rp.paper] }}>
      {/* ── escenario: toda la pantalla */}
      <motion.div ref={stageRef} className={`reader-stage${rp.fit === 'width' ? ' scroll' : ''}`} onPan={rp.fit === 'width' ? undefined : onPan} onPanEnd={rp.fit === 'width' ? undefined : onPanEnd} onTap={onTap as any}>
        {error ? (
          <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}><div style={{ textAlign: 'center', maxWidth: 320, padding: 24 }}><div style={{ fontSize: 54 }}>😿</div><h2 className="t-title" style={{ margin: '10px 0' }}>No se pudo abrir</h2><p className="muted" style={{ fontWeight: 700, marginBottom: 18 }}>{error}</p><button className="btn btn-primary" onClick={onClose}>Volver</button></div></div>
        ) : !doc ? (
          <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>
            <div style={{ textAlign: 'center' }}>
              <div className="skeleton" style={{ width: Math.min(stage.w - 40, 300), height: Math.min(stage.h - 220, 420), margin: '0 auto', borderRadius: 14 }} />
              <div className="t-sub" style={{ marginTop: 18, animation: 'bob 2s ease-in-out infinite' }}>Abriendo tu libro…</div>
            </div>
          </div>
        ) : (
          <motion.div
            style={{ position: 'absolute', left: cx, top: cy, width: pwFull, height: phFull, transformOrigin: '50% 50%', marginBottom: rp.fit === 'width' ? reg.b + 12 : 0 }}
            initial={false} animate={{ scale: fitScale, y: rp.fit === 'width' ? reg.t + 8 : 0 }} transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 220, damping: 28 }}>
            <PageFlip doc={doc} page={page} total={total} w={pwFull} h={phFull} peek={peek} rot={rot} reduce={reduce} paper={kind} onShown={setShown}
              endCard={<div style={{ height: '100%', display: 'grid', placeItems: 'center', textAlign: 'center', background: 'var(--paper)', color: '#2a2347', padding: 20 }}><div><div style={{ fontSize: 54 }}>📖</div><div className="display" style={{ fontSize: 26, marginTop: 6 }}>Fin</div></div></div>} />
          </motion.div>
        )}
        {rp.fit === 'width' && doc && <div style={{ height: phFull + reg.t + reg.b + 24, pointerEvents: 'none' }} />}

        <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'hidden' }} aria-hidden>
          <AnimatePresence>
            {floaters.map((f) => (
              <motion.div key={f.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onAnimationComplete={() => setTimeout(() => setFloaters((x) => x.filter((y) => y.id !== f.id)), 2200)} style={{ position: 'absolute', left: `${f.x}%`, bottom: 90, animation: 'float-up 2.6s cubic-bezier(.2,.6,.3,1) forwards', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
                <span style={{ fontSize: 40 }}>{f.emoji}</span>
                {f.who && <Avatar kind={f.who.avatar} tone={f.who.color} size={22} />}
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </motion.div>

      {/* ── barra superior */}
      <AnimatePresence initial={false}>
        {topShown && (
          <motion.div key="top" initial={{ y: -70, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -70, opacity: 0 }} transition={{ type: 'spring', stiffness: 380, damping: 36 }} style={{ position: 'absolute', zIndex: 5, top: 0, left: 0, right: 0 }}>
            <header className="reader-top">
              <button className="rd-btn" aria-label="Cerrar lector" onClick={onClose}><ChevronLeft size={24} /></button>
              <div className="grow" style={{ textAlign: 'center' }}>
                <div className="t-head ellip" style={{ fontSize: 15.5, lineHeight: 1.15 }}>{book?.title || 'Abriendo…'}</div>
                <div className="t-cap ellip tnum" aria-live="polite" style={{ lineHeight: 1.2 }}>
                  <span style={{ display: 'inline-block', minWidth: 74 }}>Pág. {shown} / {total}</span> · {statusLine}
                </div>
              </div>
              <button className="rd-btn" aria-label="Tipo de papel" aria-expanded={paperMenu} onClick={(e) => { e.stopPropagation(); setPaperMenu((v) => !v); }}>
                <span style={{ width: 22, height: 22, borderRadius: 11, background: sw.bg, boxShadow: '0 0 0 2px var(--ink-3), inset 0 0 0 3px ' + sw.bg, display: 'grid', placeItems: 'center', fontFamily: 'var(--f-display)', fontWeight: 700, fontSize: 11, color: sw.ink }}>Aa</span>
              </button>
              {inRoom && <button className="rd-btn" aria-label="Enviar una reacción" onClick={() => setReacts((v) => !v)}><Heart size={20} fill={reacts ? 'currentColor' : 'none'} color="var(--pink)" /></button>}
              <button className="rd-btn" aria-label="Ajustes de lectura" onClick={() => setSettings(true)}><SlidersHorizontal size={20} /></button>
            </header>
            {inRoom && (
              <div className="hide-scroll" style={{ display: 'flex', justifyContent: 'center', gap: 6, padding: '0 12px', height: ROW - 4, alignItems: 'center' }}>
                {room!.members.map((m) => {
                  const voted = m.id === me.id ? !!myVote : !!m.vote;
                  return (
                    <motion.div key={m.id} title={m.name} animate={{ scale: voted ? 1.12 : 1, opacity: m.reading ? 1 : 0.45 }} transition={spring} style={{ position: 'relative', flex: 'none' }}>
                      <Avatar kind={m.avatar} tone={m.color} size={28} />
                      <AnimatePresence>{voted && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={spring} style={{ position: 'absolute', right: -4, bottom: -3, width: 15, height: 15, borderRadius: 8, background: 'var(--mint)', color: '#fff', display: 'grid', placeItems: 'center', boxShadow: '0 0 0 2px var(--bg)' }}><Check size={10} strokeWidth={4} /></motion.span>}</AnimatePresence>
                    </motion.div>
                  );
                })}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* papel rápido */}
      <AnimatePresence>
        {paperMenu && (
          <motion.div className="popover" initial={{ opacity: 0, y: -8, scale: 0.94 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -8, scale: 0.94 }} transition={spring}
            style={{ top: inset.t + TOP_BAR - 2, right: 10, transformOrigin: 'top right', width: 'min(300px, calc(100% - 20px))' }} onClick={(e) => e.stopPropagation()}>
            <div className="t-cap" style={{ margin: '4px 8px 8px' }}>PAPEL</div>
            <div className="row" style={{ gap: 8 }}>
              {(Object.keys(SWATCH) as Paper[]).map((p) => (
                <button key={p} className="press" aria-pressed={rp.paper === p} onClick={() => { haptic('select'); setRp((r) => ({ ...r, paper: p })); }}
                  style={{ flex: 1, padding: '10px 4px 8px', borderRadius: 20, background: 'var(--surface-3)', outline: rp.paper === p ? '2.5px solid var(--pink)' : 'none', outlineOffset: -1 }}>
                  <div style={{ width: 44, height: 56, margin: '0 auto 6px', borderRadius: 6, background: SWATCH[p].bg, boxShadow: '0 3px 8px rgba(40,20,90,.25)', display: 'grid', placeItems: 'center', fontFamily: 'var(--f-display)', fontWeight: 700, color: SWATCH[p].ink, fontSize: 18 }}>Aa</div>
                  <div className="t-cap" style={{ color: 'var(--ink)' }}>{SWATCH[p].label}</div>
                </button>
              ))}
            </div>
            <div className="row" style={{ gap: 8, marginTop: 10 }}>
              <button className="btn btn-soft btn-sm grow" onClick={() => { setRp((r) => ({ ...r, fit: r.fit === 'page' ? 'width' : 'page' })); setPaperMenu(false); }}>{rp.fit === 'page' ? 'Ancho completo' : 'Página entera'}</button>
              <button className="btn btn-soft btn-sm" aria-label="Pantalla completa" onClick={() => { setRp((r) => ({ ...r, immersive: true })); setPaperMenu(false); }}><Maximize2 size={18} /></button>
            </div>
          </motion.div>
        )}
        {reacts && (
          <motion.div initial={{ opacity: 0, y: -10, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -10, scale: 0.9 }} transition={spring} className="popover"
            style={{ top: inset.t + TOP_BAR - 2, left: '50%', translate: '-50% 0', display: 'flex', gap: 2, flexWrap: 'wrap', justifyContent: 'center', width: 'min(330px, calc(100% - 20px))' }}>
            {EMOJIS.map((e) => <button key={e} className="press" onClick={() => react(e)} style={{ fontSize: 28, width: 46, height: 46, borderRadius: 23 }} aria-label={`Enviar ${e}`}>{e}</button>)}
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── dock inferior */}
      <AnimatePresence initial={false}>
        {dockShown && (
          <motion.footer key="dock" className="reader-bottom" initial={{ y: 90, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 90, opacity: 0 }} transition={{ type: 'spring', stiffness: 380, damping: 36 }}>
            <div className="dock">
              {!imm && <div className="dock-prog"><motion.i animate={{ scaleX: progress }} initial={false} transition={{ type: 'spring', stiffness: 160, damping: 26 }} /></div>}
              {!imm && <button className="icon-btn" style={{ width: 50, height: 50, borderRadius: 25, opacity: page <= 1 ? 0.4 : 1, boxShadow: myVote === 'prev' ? '0 0 0 3px var(--pink)' : undefined }} disabled={page <= 1 && !myVote} aria-label="Página anterior" onClick={() => turn('prev')}><ChevronLeft size={24} /></button>}
              <div className="grow" style={{ position: 'relative', minWidth: 0 }}>
                <AnimatePresence>
                  {theirVote && !myVote && (
                    <motion.div initial={{ opacity: 0, y: 10, scale: 0.8 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 6, scale: 0.9 }} transition={spring}
                      style={{ position: 'absolute', bottom: 'calc(100% + 12px)', left: '50%', translate: '-50% 0', whiteSpace: 'nowrap', zIndex: 2 }}>
                      <div className="row" style={{ gap: 8, padding: '6px 14px 6px 6px', borderRadius: 24, background: 'var(--surface)', boxShadow: 'var(--shadow-m)' }}>
                        <Avatar kind={theirVote.avatar} tone={theirVote.color} size={28} /><b className="t-head" style={{ fontSize: 14.5 }}>{othersReading.filter((m) => m.vote).length > 1 ? `${othersReading.filter((m) => m.vote).length} ya quieren pasar` : `${theirVote.name.split(' ')[0]} ya quiere pasar`}</b>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
                <motion.button
                  className="btn turn-btn" onClick={() => turn('next')} animate={myVote === 'next' ? { scale: 1 } : theirVote ? { scale: [1, 1.03, 1] } : { scale: 1 }} transition={theirVote && !myVote ? { repeat: Infinity, duration: 1.4 } : spring}
                  style={{ width: '100%', background: myVote === 'next' ? 'var(--lila-soft)' : 'linear-gradient(180deg, #ff6c9c, var(--pink))', color: myVote === 'next' ? 'var(--lila)' : '#fff', boxShadow: myVote === 'next' ? 'none' : '0 12px 26px -8px var(--pink-glow), inset 0 1px 0 rgba(255,255,255,.4)' }}>
                  {!doc ? <Spinner /> : myVote === 'next' ? (
                    <span className="row ellip" style={{ gap: 10 }}>{pendingNames.length ? `Esperando a ${pendingNames[0]}${pendingNames.length > 1 ? ` +${pendingNames.length - 1}` : ''}` : 'Pasando…'}<span aria-hidden className="dots"><i /><i /><i /></span></span>
                  ) : lastPage ? <><BookOpenCheck size={22} /> Terminar libro</> : <>Pasar página <ArrowRight size={22} /></>}
                </motion.button>
              </div>
              {!imm && <button className="icon-btn" style={{ width: 50, height: 50, borderRadius: 25, opacity: lastPage ? 0.4 : 1 }} disabled={lastPage} aria-label="Siguiente (pasar página)" onClick={() => turn('next')}><ChevronRight size={24} /></button>}
              {imm && <button className="icon-btn" style={{ width: 50, height: 50, borderRadius: 25 }} aria-label="Mostrar controles" onClick={() => setRp((r) => ({ ...r, immersive: false }))}><Minimize2 size={20} /></button>}
            </div>
          </motion.footer>
        )}
      </AnimatePresence>

      <ReaderSettings open={settings} onClose={() => setSettings(false)} rp={rp} setRp={setRp} total={total} page={page} inRoom={inRoom} isHost={!!isHost}
        goto={(n) => { const to = clamp(n, 1, total); if (inRoom) api(`/api/rooms/${roomId}/goto`, { body: { page: to } }).catch((e) => toast('No se pudo', { body: errMsg(e), icon: '😿' })); else { const from = solo; setSolo(to); logSolo(to, from); } setSettings(false); }} />

      <AnimatePresence>
        {finished && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="scrim" style={{ zIndex: 70, display: 'grid', placeItems: 'center', padding: 24 }}>
            <motion.div initial={{ scale: 0.6, y: 40 }} animate={{ scale: 1, y: 0 }} transition={{ type: 'spring', stiffness: 280, damping: 18 }} className="card" style={{ textAlign: 'center', width: 'min(100%, 360px)', padding: '30px 24px 24px' }}>
              <div style={{ fontSize: 64, lineHeight: 1 }}>🎉</div>
              <h2 className="t-large" style={{ fontSize: 30, margin: '12px 0 6px' }}>¡Terminaste el libro!</h2>
              <p className="muted clamp2" style={{ fontWeight: 700, marginBottom: 18 }}>{book?.title}</p>
              <button className="btn btn-primary btn-block" onClick={() => { setFinished(false); onClose(); }}>Qué lindo momento</button>
              <button className="btn btn-ghost btn-block" style={{ marginTop: 4 }} onClick={() => setFinished(false)}>Seguir mirando</button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function ReaderSettings({ open, onClose, rp, setRp, total, page, inRoom, isHost, goto }: { open: boolean; onClose: () => void; rp: RPrefs; setRp: (r: RPrefs) => void; total: number; page: number; inRoom: boolean; isHost: boolean; goto: (n: number) => void }) {
  const [n, setN] = useState(page);
  const [snd, setSnd] = useState(prefs.sound);
  useEffect(() => { if (open) setN(page); }, [open, page]);
  const canJump = !inRoom || isHost;
  return (
    <Sheet open={open} onClose={onClose} title="Ajustes de lectura">
      <div className="stack" style={{ ['--gap' as any]: '20px' }}>
        <div><div className="t-head" style={{ fontSize: 17, marginBottom: 10 }}>Papel</div>
          <Segmented value={rp.paper} onChange={(paper) => setRp({ ...rp, paper })} options={[{ value: 'claro', label: 'Claro' }, { value: 'sepia', label: 'Sepia' }, { value: 'noche', label: 'Noche' }]} /></div>
        <div><div className="t-head" style={{ fontSize: 17, marginBottom: 10 }}>Tamaño</div>
          <Segmented value={rp.fit} onChange={(fit) => setRp({ ...rp, fit })} options={[{ value: 'page', label: 'Página entera' }, { value: 'width', label: 'Ancho completo' }]} /></div>
        <div className="row" style={{ justifyContent: 'space-between' }}><div><div className="t-head" style={{ fontSize: 17 }}>Pantalla completa</div><div className="t-sub">Oculta los controles. Toca el centro de la página para volver</div></div><Toggle on={rp.immersive} onChange={(immersive) => setRp({ ...rp, immersive })} label="Pantalla completa" /></div>
        <div className="row" style={{ justifyContent: 'space-between' }}><div><div className="t-head" style={{ fontSize: 17 }}>Sonido de páginas</div><div className="t-sub">Un suave roce de papel</div></div><Toggle on={snd} onChange={(v) => { prefs.sound = v; setSnd(v); }} label="Sonido de páginas" /></div>
        <div>
          <div className="t-head" style={{ fontSize: 17, marginBottom: 4 }}>Ir a una página</div>
          <div className="t-sub" style={{ marginBottom: 10 }}>{canJump ? (inRoom ? 'Todos saltarán a esa página.' : 'Salta a cualquier parte del libro.') : 'Solo quien organiza la sala puede saltar de página.'}</div>
          <div className="row" style={{ gap: 10 }}>
            <input className="input tnum" type="number" inputMode="numeric" min={1} max={total} value={n} disabled={!canJump} onChange={(e) => setN(Number(e.target.value))} aria-label="Número de página" style={{ height: 52 }} />
            <button className="btn btn-primary" disabled={!canJump || n < 1 || n > total || n === page} onClick={() => goto(n)}>Ir</button>
          </div>
        </div>
      </div>
    </Sheet>
  );
}
