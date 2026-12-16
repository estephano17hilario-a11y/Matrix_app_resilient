import { AnimatePresence, motion } from 'framer-motion';
import { BookOpenCheck, ChevronLeft, Copy, DoorOpen, Link2, LogOut, MoreHorizontal, Play, Square, Sparkles } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Avatar } from '../components/Avatar';
import { ShelfArt } from '../components/art';
import { BookCover, Empty, Field, Sheet, Spinner, Tip, softSpring, spring } from '../components/ui';
import { api, Book, Room } from '../lib/api';
import { confetti, haptic, sfx } from '../lib/fx';
import { shareText } from '../lib/native';
import { errMsg, loadRooms, onBus, toast, useStore } from '../lib/store';
import { pushLayer, useNav } from '../lib/nav';
import { InviteSheet } from './Friends';

export default function RoomScreen({ id, onClose }: { id: string; onClose: () => void }) {
  const me = useStore((s) => s.user)!;
  const room = useStore((s) => s.rooms.find((r) => r.id === id)) as Room | undefined;
  const [books, setBooks] = useState<Book[] | null>(null);
  const [pick, setPick] = useState<Book | null>(null);
  const [menu, setMenu] = useState(false);
  const [count, setCount] = useState<number | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [inviting, setInviting] = useState(false);

  const load = useCallback(() => api<{ books: Book[] }>(`/api/rooms/${id}/books`).then((r) => setBooks(r.books)).catch(() => setBooks([])), [id]);
  useEffect(() => { load(); const o = onBus('library', load); return o; }, [load]);

  // presencia en el "vestíbulo": se ve quién está en la sala
  // (la sala queda montada debajo del lector: solo late como "vestíbulo" cuando está arriba)
  const { layers } = useNav(); const top = layers[layers.length - 1];
  const active = top?.type === 'room' && top.id === id;
  useEffect(() => {
    if (!active) return;
    const beat = () => api(`/api/rooms/${id}/presence`, { body: { here: true, mode: 'lobby' } }).catch(() => {});
    beat(); const t = setInterval(beat, 10000);
    return () => clearInterval(t);
  }, [id, active]);
  useEffect(() => () => { api(`/api/rooms/${id}/presence`, { body: { here: false } }).catch(() => {}); }, [id]);

  // el anfitrión empezó: cuenta regresiva y a leer
  useEffect(() => onBus<{ room: Room }>('started', ({ room: r }) => {
    if (r.id !== id || !r.book) return;
    sfx.join(); haptic('success'); setCount(3);
  }), [id]);
  useEffect(() => {
    if (count === null) return;
    if (count === 0) return;
    sfx.tick(); haptic('light');
    const t = setTimeout(() => setCount((c) => (c === null ? c : c - 1)), 850);
    return () => clearTimeout(t);
  }, [count]);
  useEffect(() => {
    if (count !== 0 || !room?.book) return;
    confetti({ count: 80, hearts: true });
    const bookId = room.book.id;
    const t = setTimeout(() => { setCount(null); pushLayer({ type: 'reader', bookId, roomId: id }); }, 650);
    return () => clearTimeout(t);
  }, [count, room?.book?.id, id]);

  const mine = useMemo(() => (books || []).filter((b) => b.owner_id === me.id), [books, me.id]);
  const theirs = useMemo(() => (books || []).filter((b) => b.owner_id !== me.id), [books, me.id]);

  if (!room) return <div className="screen"><Spinner size={30} /></div>;
  const isHost = room.host_id === me.id;
  const host = room.members.find((m) => m.id === room.host_id);
  const live = room.status === 'reading' && room.book;
  const link = `${location.origin}/?join=${room.code}`;

  async function copyCode() {
    const shared = await shareText('Entrelíneas', `Entra a «${room!.name}» para leer juntos. Código: ${room!.code}`, link);
    if (!shared) toast('Código copiado', { body: `${room!.code} · pégalo donde quieras`, icon: '📋' });
    haptic('light');
  }
  async function stop() { try { await api(`/api/rooms/${id}/stop`, { body: {} }); toast('Sesión terminada', { icon: '🌙' }); } catch (e) { toast('Ups', { body: errMsg(e), icon: '😿' }); } }
  async function leave() {
    try { await api(`/api/rooms/${id}/leave`, { body: {} }); await loadRooms(); setMenu(false); onClose(); toast('Saliste de la sala', { icon: '👋' }); }
    catch (e) { toast('Ups', { body: errMsg(e), icon: '😿' }); }
  }
  async function nudge() { try { await api(`/api/rooms/${id}/nudge`, { body: {} }); sfx.heart(); haptic('success'); toast('¡Aviso enviado!', { body: 'Le llegó una notificación 💌', icon: '💌' }); } catch (e) { toast('Ups', { body: errMsg(e), icon: '😿' }); } }

  return (
    <div className="screen" style={{ paddingBottom: 60 }}>
      <div className="container wide">
        <header className="screen-head" style={{ paddingBottom: 10 }}>
          <button className="icon-btn" aria-label="Volver" onClick={onClose}><ChevronLeft size={24} /></button>
          <div className="grow" style={{ textAlign: 'center', minWidth: 0 }}><div className="t-cap">Sala</div><h1 className="t-title ellip">{room.name}</h1></div>
          <button className="icon-btn" aria-label="Más opciones" onClick={() => setMenu(true)}><MoreHorizontal size={22} /></button>
        </header>

        <motion.section className="card" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={softSpring} style={{ textAlign: 'center', marginBottom: 16, padding: '24px 18px' }}>
          <div style={{ display: 'flex', justifyContent: 'center', gap: 18, flexWrap: 'wrap' }}>
            {room.members.map((m, i) => (
              <motion.div key={m.id} initial={{ scale: 0, rotate: -12 }} animate={{ scale: 1, rotate: 0 }} transition={{ ...spring, delay: 0.1 + i * 0.08 }} style={{ textAlign: 'center', width: 84 }}>
                <motion.div animate={m.present ? { y: [0, -4, 0] } : {}} transition={{ repeat: Infinity, duration: 3, ease: 'easeInOut' }}><Avatar kind={m.avatar} tone={m.color} size={76} online={m.present} /></motion.div>
                <div className="t-head ellip" style={{ fontSize: 16, marginTop: 8 }}>{m.id === me.id ? 'Tú' : m.name}</div>
                <div className="t-cap">{m.reading ? 'Leyendo' : m.present ? 'En la sala' : m.host ? 'Anfitrión' : 'Desconectado'}</div>
              </motion.div>
            ))}
            {room.members.length < 2 && (
              <div style={{ textAlign: 'center', width: 84 }}>
                <div style={{ width: 76, height: 76, borderRadius: 38, border: '3px dashed var(--ink-3)', opacity: 0.5, display: 'grid', placeItems: 'center', fontSize: 28 }}>👯</div>
                <div className="t-cap" style={{ marginTop: 8 }}>Invita a alguien</div>
              </div>
            )}
          </div>
          <button className="row press" onClick={copyCode} aria-label="Compartir el código de la sala" style={{ margin: '20px auto 0', padding: '10px 14px 10px 20px', borderRadius: 30, background: 'var(--surface-3)', gap: 14 }}>
            <span className="display" style={{ fontSize: 28, letterSpacing: '0.22em', paddingLeft: '0.22em' }}>{room.code}</span>
            <span className="icon-btn" style={{ width: 40, height: 40 }}><Link2 size={19} /></span>
          </button>
          <div className="t-cap" style={{ marginTop: 8 }}>Comparte el código para que entren a esta sala ({room.members.length}/{room.max || 10})</div>
          {room.members.length < (room.max || 10) && <button className="btn btn-soft btn-sm" style={{ marginTop: 12 }} onClick={() => setInviting(true)}>💌 Invitar amigos</button>}
          <InviteSheet open={inviting} onClose={() => setInviting(false)} roomId={room.id} members={room.members.map((m) => m.id)} max={room.max || 10} />
          {room.members.length > 1 && room.members.some((m) => m.id !== me.id && !m.present) && <button className="btn btn-soft btn-sm" style={{ marginTop: 14 }} onClick={nudge}>💌 Avisar que ya estoy aquí</button>}
        </motion.section>

        <AnimatePresence initial={false}>
          {live && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} style={{ overflow: 'hidden' }}>
              <div className="card row" style={{ gap: 16, marginBottom: 16, background: 'linear-gradient(135deg, var(--pink-soft), var(--lila-soft))' }}>
                <BookCover book={room.book!} width={72} tilt={false} />
                <div className="grow">
                  <span className="chip pink" style={{ height: 24, fontSize: 12 }}>Leyendo ahora</span>
                  <div className="t-head clamp2" style={{ margin: '6px 0 2px' }}>{room.book!.title}</div>
                  <div className="t-sub">Página {room.page} de {room.book!.pages}</div>
                </div>
              </div>
              <div className="row" style={{ gap: 10, marginBottom: 20 }}>
                <button className="btn btn-primary grow" style={{ minHeight: 58 }} onClick={() => pushLayer({ type: 'reader', bookId: room.book!.id, roomId: id })}><BookOpenCheck size={22} /> Unirme a la lectura</button>
                {isHost && <button className="btn btn-plain" style={{ minHeight: 58 }} aria-label="Terminar sesión" onClick={stop}><Square size={18} fill="currentColor" /></button>}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <Tip id="room" icon="📖" title={isHost ? 'Eres la persona anfitriona' : 'Esperen al anfitrión'}>
          {isHost ? 'Elige un libro de la biblioteca compartida y la página donde quieren empezar. Cuando toques «Empezar», a tus amigos les llegará un aviso.' : `${host?.name || 'La persona anfitriona'} elegirá el libro y la página. Te avisaremos apenas empiece.`}
        </Tip>

        <h2 className="t-title" style={{ margin: '8px 4px 4px' }}>Biblioteca de la sala</h2>
        <p className="t-sub" style={{ margin: '0 4px 16px' }}>{isHost ? 'Toca un libro para elegirlo' : 'Los libros de todos, juntos'}</p>

        {books === null ? <div className="shelf">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton" style={{ aspectRatio: '2/3', borderRadius: 14 }} />)}</div>
          : books.length === 0 ? <div className="card"><Empty art={<ShelfArt />} title="Aún no hay libros" text="Sube un PDF en tu biblioteca y aparecerá aquí para los dos." action={<button className="btn btn-primary" onClick={onClose}>Ir a mi biblioteca</button>} /></div>
            : (
              <div className="stack" style={{ ['--gap' as any]: '28px' }}>
                {[{ t: 'De ' + (me.name.split(' ')[0] || 'ti'), l: mine, own: true }, { t: theirs[0]?.owner ? `De ${[...new Set(theirs.map((b) => b.owner?.name))].join(' y ')}` : '', l: theirs, own: false }].filter((g) => g.l.length).map((g) => (
                  <section key={g.t}>
                    <div className="t-cap" style={{ margin: '0 4px 12px' }}>{g.t.toUpperCase()}</div>
                    <div className="shelf">
                      {g.l.map((b, i) => (
                        <motion.button key={b.id} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ ...softSpring, delay: i * 0.04 }} className="press" style={{ textAlign: 'left', opacity: b.lent ? 0.6 : 1 }} disabled={!isHost || b.lent}
                          onClick={() => { haptic('light'); setPick(b); }} aria-label={`Elegir ${b.title}`}>
                          <div style={{ position: 'relative' }}>
                            <BookCover book={b} width="100%" status={b.lent ? 'lent' : undefined} />
                            {b.owner && <span style={{ position: 'absolute', left: -6, bottom: -8 }}><Avatar kind={b.owner.avatar} tone={b.owner.color} size={32} ring /></span>}
                            {room.book?.id === b.id && <span className="chip pink" style={{ position: 'absolute', top: 8, left: 8, height: 24, fontSize: 11.5 }}>En lectura</span>}
                          </div>
                          <div className="t-head clamp2" style={{ fontSize: 16, marginTop: 16, lineHeight: 1.2 }}>{b.title}</div>
                          <div className="t-cap">{b.pages} págs.</div>
                        </motion.button>
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            )}
      </div>

      <StartSheet room={room} book={pick} onClose={() => setPick(null)} />

      <Sheet open={menu} onClose={() => setMenu(false)} title="Opciones de la sala">
        <div className="stack" style={{ ['--gap' as any]: '10px' }}>
          <button className="btn btn-soft btn-block" onClick={copyCode}><Copy size={20} /> Compartir código y enlace</button>
          {isHost && <RenameRoom room={room} />}
          {!leaving ? <button className="btn btn-danger btn-block" onClick={() => setLeaving(true)}><LogOut size={20} /> Salir de la sala</button> : (
            <div className="card-flat" style={{ padding: 16 }}>
              <b className="t-head" style={{ fontSize: 17 }}>¿Salir de «{room.name}»?</b>
              <p className="t-sub" style={{ margin: '4px 0 12px' }}>Dejarán de ver sus libros mutuamente. Puedes volver con el código.</p>
              <div className="row" style={{ gap: 10 }}><button className="btn btn-plain btn-sm grow" onClick={() => setLeaving(false)}>Quedarme</button><button className="btn btn-danger btn-sm grow" onClick={leave}>Salir</button></div>
            </div>
          )}
        </div>
      </Sheet>

      <AnimatePresence>
        {count !== null && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} style={{ position: 'fixed', inset: 0, zIndex: 95, display: 'grid', placeItems: 'center', background: 'color-mix(in oklab, var(--bg) 80%, transparent)', backdropFilter: 'blur(14px)', WebkitBackdropFilter: 'blur(14px)' }}>
            <div style={{ textAlign: 'center' }}>
              <div className="t-cap" style={{ marginBottom: 10 }}>{host?.name} empezó a leer</div>
              <AnimatePresence mode="popLayout">
                <motion.div key={count} className="display" initial={{ scale: 0.3, opacity: 0, rotate: -12 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} exit={{ scale: 1.6, opacity: 0 }} transition={{ type: 'spring', stiffness: 320, damping: 16 }} style={{ fontSize: count === 0 ? 64 : 150, lineHeight: 1, color: 'var(--pink)' }}>
                  {count === 0 ? '¡A leer!' : count}
                </motion.div>
              </AnimatePresence>
              {room.book && <div className="t-head" style={{ marginTop: 18 }}>{room.book.title}</div>}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function RenameRoom({ room }: { room: Room }) {
  const [name, setName] = useState(room.name);
  return (
    <div className="row" style={{ gap: 8, alignItems: 'flex-end' }}>
      <div className="grow"><Field label="Nombre de la sala" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} /></div>
      <button className="btn btn-plain" style={{ minHeight: 54 }} disabled={!name.trim() || name === room.name} onClick={() => api(`/api/rooms/${room.id}`, { method: 'PATCH', body: { name } }).then(() => toast('Nombre actualizado', { icon: '✏️' })).catch((e) => toast('Ups', { body: errMsg(e), icon: '😿' }))}>Guardar</button>
    </div>
  );
}

function StartSheet({ room, book, onClose }: { room: Room; book: Book | null; onClose: () => void }) {
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const resume = room.book?.id === book?.id ? room.page : (book?.page || 1) > 1 ? book!.page! : 1;
  useEffect(() => { if (book) setPage(resume); }, [book?.id]);
  const max = Math.max(book?.pages || 1, 1);
  async function start() {
    if (!book) return; setBusy(true);
    try { await api(`/api/rooms/${room.id}/start`, { body: { book_id: book.id, page } }); haptic('success'); onClose(); }
    catch (e) { toast('No pudimos empezar', { body: errMsg(e), icon: '😿' }); } finally { setBusy(false); }
  }
  return (
    <Sheet open={!!book} onClose={onClose} title="Empezar a leer juntos" footer={<button className="btn btn-primary btn-block" disabled={busy} style={{ minHeight: 58 }} onClick={start}>{busy ? <Spinner /> : <><Play size={20} fill="currentColor" /> Empezar en la página {page}</>}</button>}>
      {book && (
        <div className="stack" style={{ ['--gap' as any]: '20px' }}>
          <div className="row" style={{ gap: 16 }}><BookCover book={book} width={86} tilt={false} /><div className="grow"><div className="t-title clamp2">{book.title}</div><div className="t-sub">{book.author || `${book.pages} páginas`}</div></div></div>
          <div className="card-flat" style={{ padding: 18, textAlign: 'center' }}>
            <div className="t-cap">¿Desde qué página?</div>
            <div className="display tnum" style={{ fontSize: 64, lineHeight: 1.05 }}>{page}</div>
            <div className="t-sub">de {max}</div>
            <input type="range" className="range" min={1} max={max} value={page} onChange={(e) => { setPage(Number(e.target.value)); }} aria-label="Página inicial" style={{ marginTop: 14 }} />
            <div className="row" style={{ gap: 8, justifyContent: 'center', marginTop: 12, flexWrap: 'wrap' }}>
              <button className="chip press" onClick={() => setPage(1)}>Desde el inicio</button>
              {resume > 1 && <button className="chip pink press" onClick={() => setPage(resume)}><Sparkles size={14} /> Donde quedamos · pág. {resume}</button>}
            </div>
          </div>
          <p className="t-cap" style={{ textAlign: 'center' }}>Todos verán esta misma página. Para avanzar, ambos tocan «Pasar página».</p>
        </div>
      )}
    </Sheet>
  );
}
