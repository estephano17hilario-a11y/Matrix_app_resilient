import { AnimatePresence, animate, motion, useMotionValue, useTransform } from 'framer-motion';
import { Check, Crown, DoorOpen, Timer, Zap } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { api, Room, SessionPerson } from '../lib/api';
import { confetti, haptic, sfx } from '../lib/fx';
import { getNav, popLayer, pushLayer, goTab } from '../lib/nav';
import { dismissedCalls, errMsg, loadRooms, onBus, setState, startedAt, toast, useStore } from '../lib/store';
import { fmtDuration } from '../lib/util';
import { Avatar } from './Avatar';
import { BookCover, spring } from './ui';

const MODAL_Z = 100;

function Backdrop({ onClick }: { onClick?: () => void }) {
  return <motion.div className="scrim" style={{ zIndex: MODAL_Z }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClick} />;
}
function Center({ children }: { children: React.ReactNode }) {
  return <div style={{ position: 'fixed', inset: 0, zIndex: MODAL_Z + 1, display: 'grid', placeItems: 'center', pointerEvents: 'none', padding: 'max(18px, var(--sat)) 18px max(18px, var(--sab))' }}>{children}</div>;
}

// ───────── «X te invita a leer…»
function CallModal() {
  const me = useStore((s) => s.user)!;
  const rooms = useStore((s) => s.rooms);
  const [tick, setTick] = useState(0);
  const room = useMemo(() => rooms.find((r) => r.call && r.host_id !== me.id && r.status === 'lobby' && !dismissedCalls.has(`${r.id}:${r.call!.at}`) && r.members.find((m) => m.id === me.id)), [rooms, me.id, tick]); // eslint-disable-line
  const call = room?.call;
  const mine = room?.members.find((m) => m.id === me.id);
  const host = room?.members.find((m) => m.id === room.host_id);
  const accepted = mine?.ready === 1;
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (room && call) { sfx.chime(); haptic('success'); } }, [room?.id, call?.at]); // eslint-disable-line

  async function answer(ready: boolean) {
    if (!room || !call) return; setBusy(true);
    try {
      await api(`/api/rooms/${room.id}/ready`, { body: { ready } });
      if (!ready) { dismissedCalls.add(`${room.id}:${call.at}`); setTick((t) => t + 1); }
      else { sfx.join(); haptic('success'); confetti({ count: 40, hearts: true }); }
      loadRooms();
    } catch (e) { toast('Ups', { body: errMsg(e), icon: '😿' }); } finally { setBusy(false); }
  }
  const total = room ? room.members.filter((m) => m.id !== room.host_id).length : 0;
  const ok = room ? room.members.filter((m) => m.id !== room.host_id && m.ready === 1).length : 0;

  return (
    <AnimatePresence>
      {room && call && host && (
        <>
          <Backdrop />
          <Center>
            <motion.div role="alertdialog" aria-modal="true" aria-label={`${host.name} te invita a leer`} className="card" style={{ pointerEvents: 'auto', textAlign: 'center', width: 'min(100%, 360px)', padding: '28px 22px 22px', overflow: 'hidden' }}
              initial={{ scale: 0.7, y: 60, opacity: 0 }} animate={{ scale: 1, y: 0, opacity: 1 }} exit={{ scale: 0.9, y: 20, opacity: 0 }} transition={{ type: 'spring', stiffness: 300, damping: 22 }}>
              <div aria-hidden style={{ position: 'absolute', inset: 0, background: 'radial-gradient(70% 45% at 50% 0%, color-mix(in oklab, var(--pink) 22%, transparent), transparent 70%)', pointerEvents: 'none' }} />
              <div style={{ position: 'relative', display: 'inline-block' }}>
                <motion.div animate={{ y: [0, -5, 0] }} transition={{ repeat: Infinity, duration: 2.6, ease: 'easeInOut' }}><Avatar kind={host.avatar} tone={host.color} size={78} /></motion.div>
                <i style={{ position: 'absolute', inset: -6, borderRadius: '50%', border: '2px solid var(--pink)', animation: 'pulse-ring 1.8s ease-out infinite' }} />
              </div>
              <div className="t-cap" style={{ marginTop: 14, color: 'var(--pink-ink)' }}>Invitación a leer</div>
              <h2 className="t-title" style={{ marginTop: 2 }}>{host.name.split(' ')[0]} te invita a leer</h2>
              <motion.div initial={{ rotateY: -50, opacity: 0 }} animate={{ rotateY: 0, opacity: 1 }} transition={{ ...spring, delay: 0.12 }} style={{ display: 'flex', justifyContent: 'center', margin: '16px 0 10px', perspective: 700 }}>
                <BookCover book={call.book} width={96} tilt={false} />
              </motion.div>
              <div className="t-head clamp2" style={{ fontSize: 18 }}>{call.book.title}</div>
              <div className="t-sub" style={{ marginBottom: 14 }}>desde la página {call.page} · sala «{room.name}»</div>
              <div className="row" style={{ justifyContent: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 16 }}>
                {room.members.map((m) => {
                  const on = m.id === room.host_id || m.ready === 1;
                  return (
                    <div key={m.id} style={{ position: 'relative', opacity: on ? 1 : 0.5, transition: 'opacity .3s' }}>
                      <Avatar kind={m.avatar} tone={m.color} size={34} />
                      {on && <span style={{ position: 'absolute', right: -3, bottom: -3, width: 16, height: 16, borderRadius: 8, background: 'var(--mint)', color: '#fff', display: 'grid', placeItems: 'center', boxShadow: '0 0 0 2px var(--surface)' }}><Check size={10} strokeWidth={4} /></span>}
                    </div>
                  );
                })}
              </div>
              {!accepted ? (
                <>
                  <button className="btn btn-primary btn-block" style={{ minHeight: 56 }} disabled={busy} onClick={() => answer(true)}>¡Voy! Aceptar</button>
                  <button className="btn btn-ghost btn-block" style={{ marginTop: 4 }} disabled={busy} onClick={() => answer(false)}>Ahora no</button>
                </>
              ) : (
                <>
                  <div className="chip mint" style={{ height: 40, padding: '0 18px', fontSize: 15 }}><Check size={16} strokeWidth={3.4} /> Listo · esperando a que empiece <span aria-hidden className="dots" style={{ marginLeft: 2 }}><i /><i /><i /></span></div>
                  <div className="t-cap" style={{ marginTop: 10 }}>{ok} de {total} han aceptado. Se abrirá solo el lector.</div>
                  <button className="btn btn-ghost btn-block" style={{ marginTop: 6 }} disabled={busy} onClick={() => answer(false)}>Mejor no</button>
                </>
              )}
            </motion.div>
          </Center>
        </>
      )}
    </AnimatePresence>
  );
}

// ───────── invitación a una sala
function InviteModal() {
  const inv = useStore((s) => s.invite);
  const [busy, setBusy] = useState(false);
  async function join() {
    if (!inv) return; setBusy(true);
    try {
      const r = await api<{ room: Room }>('/api/rooms/join', { body: { code: inv.code } });
      await loadRooms(); setState({ invite: null }); sfx.join(); haptic('success'); confetti({ count: 60, hearts: true });
      goTab('rooms'); pushLayer({ type: 'room', id: r.room.id });
    } catch (e) { toast('No pudimos entrar', { body: errMsg(e), icon: '😿' }); setState({ invite: null }); } finally { setBusy(false); }
  }
  return (
    <AnimatePresence>
      {inv && (
        <>
          <Backdrop onClick={() => setState({ invite: null })} />
          <Center>
            <motion.div role="alertdialog" aria-modal="true" className="card" style={{ pointerEvents: 'auto', textAlign: 'center', width: 'min(100%, 340px)', padding: '26px 22px 20px' }}
              initial={{ scale: 0.7, y: 60, opacity: 0 }} animate={{ scale: 1, y: 0, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }} transition={{ type: 'spring', stiffness: 300, damping: 22 }}>
              <motion.div animate={{ rotate: [-4, 4, -4] }} transition={{ repeat: Infinity, duration: 2.4, ease: 'easeInOut' }} style={{ display: 'inline-block' }}><Avatar kind={inv.from.avatar} tone={inv.from.color} size={72} /></motion.div>
              <div className="t-cap" style={{ marginTop: 12, color: 'var(--pink-ink)' }}>Te invitan a una sala</div>
              <h2 className="t-title" style={{ margin: '2px 0 4px' }}>{inv.from.name.split(' ')[0]} te espera</h2>
              <p className="muted clamp2" style={{ fontWeight: 700, marginBottom: 16 }}>Sala «{inv.roomName}»</p>
              <button className="btn btn-primary btn-block" disabled={busy} onClick={join}><DoorOpen size={20} /> Entrar a la sala</button>
              <button className="btn btn-ghost btn-block" style={{ marginTop: 4 }} onClick={() => setState({ invite: null })}>Ahora no</button>
            </motion.div>
          </Center>
        </>
      )}
    </AnimatePresence>
  );
}

// ───────── número que sube hasta su valor
function Count({ to, fmt = (n: number) => String(Math.round(n)), delay = 0 }: { to: number; fmt?: (n: number) => string; delay?: number }) {
  const v = useMotionValue(0);
  const t = useTransform(v, (n) => fmt(n));
  useEffect(() => { const c = animate(v, to, { duration: 1.1, delay, ease: [0.22, 1, 0.36, 1] }); return () => c.stop(); }, [to, delay]); // eslint-disable-line
  return <motion.span className="tnum">{t}</motion.span>;
}
const fmtMs = (ms: number | null) => (ms === null ? '—' : ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`);

// ───────── resumen de la sesión
function SummaryModal() {
  const s = useStore((s) => s.summary);
  const me = useStore((s) => s.user)!;
  const close = () => {
    setState({ summary: null });
    const top = getNav().layers[getNav().layers.length - 1];
    if (top?.type === 'reader' && s && top.roomId === s.room_id) popLayer();
  };
  useEffect(() => { if (s) { sfx.chime(); haptic('success'); confetti({ count: s.finished ? 140 : 60, hearts: true }); } }, [s?.id]); // eslint-disable-line
  const speed = s?.people.find((p) => p.id === s.speedster);
  const firsts = s?.people.find((p) => p.id === s.first_most);
  const maxPages = Math.max(1, ...(s?.people.map((p) => p.pages) || [1]));
  const people = useMemo(() => [...(s?.people || [])].sort((a, b) => b.pages - a.pages || b.seconds - a.seconds), [s]);

  return (
    <AnimatePresence>
      {s && (
        <>
          <Backdrop onClick={close} />
          <Center>
            <motion.div role="dialog" aria-modal="true" aria-label="Resumen de la sesión" className="card" style={{ pointerEvents: 'auto', width: 'min(100%, 420px)', maxHeight: '100%', overflowY: 'auto', padding: '26px 20px 20px', overscrollBehavior: 'contain' }}
              initial={{ scale: 0.8, y: 50, opacity: 0 }} animate={{ scale: 1, y: 0, opacity: 1 }} exit={{ scale: 0.92, opacity: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 22 }}>
              <div style={{ textAlign: 'center' }}>
                <div className="t-cap" style={{ color: 'var(--pink-ink)' }}>{s.finished ? '¡Libro terminado!' : 'Sesión terminada'}</div>
                <h2 className="t-title clamp2" style={{ margin: '4px 0 2px' }}>{s.book.title}</h2>
                <div className="t-sub">Sala «{s.room_name}» · págs. {s.start_page}–{s.end_page}</div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, margin: '18px 0 14px' }}>
                {[
                  { k: 'Tiempo juntos', v: <Count to={s.duration} fmt={(n) => fmtDuration(Math.round(n))} />, c: 'var(--pink-soft)', i: <Timer size={16} /> },
                  { k: 'Páginas', v: <Count to={s.pages} />, c: 'var(--lila-soft)' },
                  { k: 'Por página', v: <Count to={s.avg_page_seconds} fmt={(n) => `${Math.round(n)} s`} delay={0.1} />, c: 'var(--mint-soft)' },
                  { k: 'Leyendo', v: <Count to={s.reading_seconds} fmt={(n) => fmtDuration(Math.round(n))} delay={0.1} />, c: 'var(--butter-soft)' },
                ].map((x, i) => (
                  <motion.div key={x.k} initial={{ opacity: 0, y: 14, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ ...spring, delay: 0.1 + i * 0.07 }} style={{ background: x.c, borderRadius: 22, padding: '12px 14px' }}>
                    <div className="t-cap" style={{ color: 'var(--ink-2)' }}>{x.k}</div>
                    <div className="display" style={{ fontSize: 26, lineHeight: 1.15 }}>{x.v}</div>
                  </motion.div>
                ))}
              </div>

              {(s.fastest || s.slowest) && (
                <div className="row" style={{ gap: 8, marginBottom: 14, flexWrap: 'wrap' }}>
                  {s.fastest && <span className="chip mint"><Zap size={14} /> Página {s.fastest.page} · la más rápida ({s.fastest.seconds} s)</span>}
                  {s.slowest && s.slowest.page !== s.fastest?.page && <span className="chip butter">Página {s.slowest.page} · la que más disfrutaron ({fmtDuration(s.slowest.seconds)})</span>}
                </div>
              )}

              {(speed || firsts) && (
                <div style={{ display: 'grid', gap: 8, marginBottom: 14 }}>
                  {speed && <Badge icon={<Zap size={18} />} title="Dedo más rápido" who={speed} note={`respondió en ${fmtMs(speed.avg_ms)} de media`} me={me.id} />}
                  {firsts && <Badge icon={<Crown size={18} />} title="Primero en pulsar" who={firsts} note={`${firsts.firsts} ${firsts.firsts === 1 ? 'página' : 'páginas'} antes que todos`} me={me.id} />}
                </div>
              )}

              <div className="t-cap" style={{ margin: '4px 4px 8px' }}>CADA QUIEN</div>
              <div className="stack" style={{ ['--gap' as any]: '10px' }}>
                {people.map((p, i) => (
                  <div key={p.id} className="row" style={{ gap: 10 }}>
                    <Avatar kind={p.avatar} tone={p.color} size={36} />
                    <div className="grow">
                      <div className="row" style={{ justifyContent: 'space-between', gap: 8 }}><b className="t-head ellip" style={{ fontSize: 15 }}>{p.id === me.id ? 'Tú' : p.name.split(' ')[0]}</b><span className="t-cap tnum" style={{ flex: 'none' }}>{p.pages} págs. · {fmtDuration(p.seconds)}</span></div>
                      <div className="progress-track" style={{ marginTop: 5 }}><motion.div className="progress-fill" initial={{ width: 0 }} animate={{ width: `${(p.pages / maxPages) * 100}%` }} transition={{ duration: 0.9, delay: 0.3 + i * 0.08, ease: [0.22, 1, 0.36, 1] }} /></div>
                    </div>
                  </div>
                ))}
              </div>

              <button className="btn btn-primary btn-block" style={{ marginTop: 20 }} onClick={close}>Listo</button>
              <p className="t-cap" style={{ textAlign: 'center', marginTop: 8 }}>Este tiempo ya cuenta en tu progreso con amigos</p>
            </motion.div>
          </Center>
        </>
      )}
    </AnimatePresence>
  );
}
function Badge({ icon, title, who, note, me }: { icon: React.ReactNode; title: string; who: SessionPerson; note: string; me: string }) {
  return (
    <motion.div initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ ...spring, delay: 0.45 }} className="row" style={{ gap: 12, padding: 10, borderRadius: 22, background: 'var(--surface-3)' }}>
      <span style={{ width: 38, height: 38, borderRadius: 14, background: 'var(--butter-soft)', color: 'color-mix(in oklab, var(--butter) 45%, var(--ink))', display: 'grid', placeItems: 'center', flex: 'none' }}>{icon}</span>
      <div className="grow"><div className="t-cap">{title}</div><div className="t-head ellip" style={{ fontSize: 16 }}>{who.id === me ? 'Tú' : who.name.split(' ')[0]}</div><div className="t-cap ellip">{note}</div></div>
      <Avatar kind={who.avatar} tone={who.color} size={40} />
    </motion.div>
  );
}

// ───────── cuando el anfitrión empieza, quien está en la app entra solo a la sala
function StartedRouter() {
  useEffect(() => onBus<{ room: Room }>('started', ({ room }) => {
    const top = getNav().layers[getNav().layers.length - 1];
    if (top?.type === 'room' && top.id === room.id) return;             // ya está en la sala: allí corre la cuenta regresiva
    if (top?.type === 'reader' && top.roomId === room.id) return;
    if (getNav().layers.some((l) => l.type === 'room' && l.id === room.id)) return;
    startedAt.set(room.id, Date.now());
    goTab('rooms'); pushLayer({ type: 'room', id: room.id });
  }), []);
  return null;
}

export function Overlays() {
  return (<><StartedRouter /><CallModal /><InviteModal /><SummaryModal /></>);
}
