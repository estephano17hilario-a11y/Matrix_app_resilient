import { AnimatePresence, motion } from 'framer-motion';
import { BookOpen, BookPlus, Gift, Heart, Pencil, Search, Share2, Trash2, Undo2, Users } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Avatar } from '../components/Avatar';
import { ShelfArt } from '../components/art';
import { BookCover, Empty, Field, Segmented, Sheet, Spinner, Tip, softSpring, spring } from '../components/ui';
import { api, Book, TONES, uploadBook, uploadCover } from '../lib/api';
import { confetti, haptic, sfx } from '../lib/fx';
import { inspectPdf } from '../lib/pdf';
import { errMsg, loadBooks, loadStats, onBus, toast, useStore } from '../lib/store';
import { pushLayer } from '../lib/nav';
import { daysLeft } from '../lib/util';
import ShareSheet from './ShareSheet';

interface Upload { id: number; name: string; p: number; stage: 'leyendo' | 'subiendo' | 'listo' }
type View = 'mine' | 'shared';

export default function Library() {
  const owned = useStore((s) => s.owned);
  const borrowed = useStore((s) => s.borrowed);
  const rooms = useStore((s) => s.rooms);
  const me = useStore((s) => s.user)!;
  const [view, setView] = useState<View>('mine');
  const [q, setQ] = useState('');
  const [detail, setDetail] = useState<Book | null>(null);
  const [share, setShare] = useState<Book | null>(null);
  const [ups, setUps] = useState<Upload[]>([]);
  const [drag, setDrag] = useState(false);
  const [shared, setShared] = useState<{ room: string; roomName: string; books: Book[] }[]>([]);
  const input = useRef<HTMLInputElement>(null);

  const pick = useCallback(() => input.current?.click(), []);
  useEffect(() => onBus('pick-upload', pick), [pick]);

  useEffect(() => {
    if (view !== 'shared') return;
    let live = true;
    Promise.all(rooms.map((r) => api<{ books: Book[] }>(`/api/rooms/${r.id}/books`).then((x) => ({ room: r.id, roomName: r.name, books: x.books })).catch(() => null)))
      .then((x) => live && setShared(x.filter(Boolean) as any));
    return () => { live = false; };
  }, [view, rooms, owned.length]);

  async function handleFiles(files: FileList | File[]) {
    const pdfs = Array.from(files).filter((f) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name));
    if (!pdfs.length) { toast('Solo PDF por ahora', { body: 'Sube tus libros en formato PDF', icon: '📄' }); return; }
    for (const file of pdfs) {
      const id = Date.now() + Math.random();
      setUps((u) => [...u, { id, name: file.name.replace(/\.pdf$/i, ''), p: 0, stage: 'leyendo' }]);
      try {
        const meta = await inspectPdf(file);
        setUps((u) => u.map((x) => (x.id === id ? { ...x, name: meta.title, stage: 'subiendo' } : x)));
        const book = await uploadBook(file, { title: meta.title, author: meta.author, pages: meta.pages, color: TONES[Math.floor(Math.random() * TONES.length)] }, (p) => setUps((u) => u.map((x) => (x.id === id ? { ...x, p } : x))));
        if (meta.cover) await uploadCover(book.id, meta.cover).catch(() => {});
        setUps((u) => u.map((x) => (x.id === id ? { ...x, p: 1, stage: 'listo' } : x)));
        await loadBooks(); loadStats();
        sfx.chime(); haptic('success'); confetti({ count: 50, power: 0.8 });
        toast('¡Libro agregado!', { body: meta.title, icon: '📚' });
      } catch (e) { toast('No pudimos subirlo', { body: errMsg(e) || 'Revisa que el PDF no esté dañado', icon: '😿' }); }
      setTimeout(() => setUps((u) => u.filter((x) => x.id !== id)), 900);
    }
  }

  const list = useMemo(() => {
    const all = [...owned, ...borrowed];
    const s = q.trim().toLowerCase();
    return s ? all.filter((b) => (b.title + ' ' + b.author).toLowerCase().includes(s)) : all;
  }, [owned, borrowed, q]);

  const total = owned.length + borrowed.length;

  return (
    <div className="screen" onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={(e) => e.currentTarget === e.target && setDrag(false)} onDrop={(e) => { e.preventDefault(); setDrag(false); handleFiles(e.dataTransfer.files); }}>
      <input ref={input} type="file" accept="application/pdf,.pdf" multiple hidden onChange={(e) => { if (e.target.files) handleFiles(e.target.files); e.target.value = ''; }} />
      <div className="container wide">
        <header className="screen-head">
          <div><h1 className="t-large">Biblioteca</h1><div className="t-sub">{total ? `${total} ${total === 1 ? 'libro' : 'libros'}` : 'Tu estantería de PDFs'}</div></div>
          <button className="btn btn-primary btn-sm" onClick={pick}><BookPlus size={20} /> Subir PDF</button>
        </header>

        <Tip id="library" icon="📚" title="Tus libros, tu estantería">Sube PDFs y aparecerán aquí con su portada. Al crear una sala con tus amigos, sus bibliotecas se juntan en la pestaña «En salas».</Tip>

        {rooms.length > 0 && <div style={{ marginBottom: 16, maxWidth: 420 }}><Segmented value={view} onChange={setView} options={[{ value: 'mine', label: 'Mis libros' }, { value: 'shared', label: 'En salas' }]} /></div>}

        <AnimatePresence initial={false}>
          {ups.map((u) => (
            <motion.div key={u.id} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} style={{ overflow: 'hidden' }}>
              <div className="card-flat row" style={{ padding: 14, gap: 14, marginBottom: 12 }}>
                <span style={{ width: 44, height: 44, borderRadius: 14, background: 'var(--pink-soft)', display: 'grid', placeItems: 'center', color: 'var(--pink-ink)' }}>{u.stage === 'listo' ? <Heart size={22} fill="currentColor" /> : <Spinner />}</span>
                <div className="grow"><div className="t-head ellip" style={{ fontSize: 16 }}>{u.name}</div><div className="progress-track" style={{ margin: '8px 0 4px' }}><div className="progress-fill" style={{ width: `${Math.max(6, u.p * 100)}%`, transition: 'width .3s' }} /></div><div className="t-cap">{u.stage === 'leyendo' ? 'Preparando tu libro…' : u.stage === 'subiendo' ? `Subiendo ${Math.round(u.p * 100)}%` : '¡Listo!'}</div></div>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>

        {view === 'mine' ? (
          total === 0 && !ups.length ? (
            <div className="card">
              <Empty art={<ShelfArt />} title="Aquí vivirán tus libros" text="Arrastra un PDF aquí o toca el botón. Tus amigos podrán leerlo contigo cuando estén en una sala." action={<button className="btn btn-primary" onClick={pick}><BookPlus size={20} /> Elegir un PDF</button>} />
            </div>
          ) : (
            <>
              {total > 6 && <label className="row" style={{ position: 'relative', marginBottom: 18 }}><Search size={20} style={{ position: 'absolute', left: 18, color: 'var(--ink-3)' }} /><input className="input" style={{ paddingLeft: 48 }} placeholder="Buscar por título o autor" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar libros" /></label>}
              <motion.div className="shelf" layout>
                <AnimatePresence initial={false}>
                  {list.map((b, i) => (
                    <motion.button key={b.id} layout initial={{ opacity: 0, y: 24, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }} transition={{ ...softSpring, delay: Math.min(i, 12) * 0.035 }}
                      className="press" style={{ textAlign: 'left', display: 'block' }} onClick={() => { haptic('light'); setDetail(b); }} aria-label={b.title}>
                      <BookCover book={b} width="100%" progress={b.pages ? (b.page || 1) / b.pages : 0} status={b.finished ? 'finished' : b.lent_to ? 'lent' : undefined} />
                      <div className="t-head clamp2" style={{ fontSize: 16, marginTop: 12, lineHeight: 1.2 }}>{b.title}</div>
                      <div className="t-cap ellip" style={{ marginTop: 2 }}>
                        {b.lent_to ? `Prestado a ${b.lent_to.name}` : b.borrowed_from ? `De ${b.borrowed_from.name} · ${daysLeft(b.due_at!)} d` : b.origin === 'gift' && b.from ? `Regalo de ${b.from.name} 🎁` : b.author || `${b.pages} págs.`}
                      </div>
                    </motion.button>
                  ))}
                </AnimatePresence>
              </motion.div>
              {list.length === 0 && <p className="muted" style={{ textAlign: 'center', padding: 30, fontWeight: 700 }}>No encontramos «{q}» 🔍</p>}
            </>
          )
        ) : (
          <div className="stack" style={{ ['--gap' as any]: '26px' }}>
            {shared.map((s) => (
              <section key={s.room}>
                <div className="row" style={{ margin: '0 4px 14px' }}><Users size={20} color="var(--pink)" /><h2 className="t-title grow">{s.roomName}</h2><button className="btn btn-soft btn-sm" onClick={() => pushLayer({ type: 'room', id: s.room })}>Abrir sala</button></div>
                <div className="shelf">
                  {s.books.map((b) => (
                    <button key={b.id} className="press" style={{ textAlign: 'left' }} onClick={() => pushLayer({ type: 'room', id: s.room })}>
                      <div style={{ position: 'relative' }}><BookCover book={b} width="100%" status={b.lent ? 'lent' : undefined} /><span style={{ position: 'absolute', left: -6, bottom: -8 }}>{b.owner && <Avatar kind={b.owner.avatar} tone={b.owner.color} size={34} ring />}</span></div>
                      <div className="t-head clamp2" style={{ fontSize: 16, marginTop: 16, lineHeight: 1.2 }}>{b.title}</div>
                      <div className="t-cap">{b.owner_id === me.id ? 'Tuyo' : `De ${b.owner?.name}`}</div>
                    </button>
                  ))}
                  {s.books.length === 0 && <p className="muted" style={{ fontWeight: 700 }}>Aún no hay libros en esta sala.</p>}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>

      <AnimatePresence>
        {drag && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} style={{ position: 'fixed', inset: 16, zIndex: 80, borderRadius: 40, border: '4px dashed var(--pink)', background: 'color-mix(in oklab, var(--pink-soft) 88%, transparent)', display: 'grid', placeItems: 'center', pointerEvents: 'none' }}>
            <div style={{ textAlign: 'center' }}><div style={{ fontSize: 56 }}>📚</div><div className="t-title">Suelta tus PDF aquí</div></div>
          </motion.div>
        )}
      </AnimatePresence>

      <BookDetail book={detail} onClose={() => setDetail(null)} onShare={(b) => { setDetail(null); setTimeout(() => setShare(b), 260); }} />
      <ShareSheet book={share} onClose={() => setShare(null)} onDone={() => setShare(null)} />
    </div>
  );
}

function BookDetail({ book, onClose, onShare }: { book: Book | null; onClose: () => void; onShare: (b: Book) => void }) {
  const rooms = useStore((s) => s.rooms);
  const me = useStore((s) => s.user)!;
  const [edit, setEdit] = useState(false);
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [del, setDel] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (book) { setTitle(book.title); setAuthor(book.author); setEdit(false); setDel(false); } }, [book?.id]);
  const mine = book?.owner_id === me.id;
  const myRooms = rooms;

  async function save() {
    if (!book) return; setBusy(true);
    try { await api(`/api/books/${book.id}`, { method: 'PATCH', body: { title, author } }); await loadBooks(); setEdit(false); toast('Guardado', { icon: '✏️' }); onClose(); }
    catch (e) { toast('No se pudo guardar', { body: errMsg(e), icon: '😿' }); } finally { setBusy(false); }
  }
  async function remove() {
    if (!book) return; setBusy(true);
    try { await api(`/api/books/${book.id}`, { method: 'DELETE' }); await loadBooks(); toast('Libro eliminado', { icon: '🗑️' }); onClose(); }
    catch (e) { toast('No se pudo eliminar', { body: errMsg(e), icon: '😿' }); } finally { setBusy(false); }
  }
  async function recall() { if (!book) return; try { await api(`/api/books/${book.id}/recall`, { body: {} }); await loadBooks(); toast('Libro de vuelta contigo', { icon: '📚' }); onClose(); } catch (e) { toast('Ups', { body: errMsg(e), icon: '😿' }); } }
  async function giveBack() { if (!book?.loan_id) return; try { await api(`/api/loans/${book.loan_id}/return`, { body: {} }); await loadBooks(); toast('Libro devuelto', { icon: '💌' }); onClose(); } catch (e) { toast('Ups', { body: errMsg(e), icon: '😿' }); } }

  return (
    <Sheet open={!!book} onClose={onClose}>
      {book && (
        <div className="stack" style={{ ['--gap' as any]: '16px' }}>
          <div className="row" style={{ gap: 18, alignItems: 'flex-end' }}>
            <BookCover book={book} width={128} progress={book.pages ? (book.page || 1) / book.pages : 0} status={book.finished ? 'finished' : book.lent_to ? 'lent' : undefined} tilt={false} />
            <div className="grow" style={{ paddingBottom: 6 }}>
              {edit ? (<div className="stack" style={{ ['--gap' as any]: '8px' }}><input className="input" style={{ height: 46 }} value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Título" /><input className="input" style={{ height: 46 }} value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="Autor" aria-label="Autor" /></div>) : (<>
                <h2 className="t-title clamp2 selectable">{book.title}</h2>
                <div className="t-sub" style={{ marginTop: 4 }}>{book.author || 'Autor desconocido'}</div>
                <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
                  <span className="chip">{book.pages} págs.</span>
                  {book.origin === 'gift' && book.from && <span className="chip pink"><Gift size={14} /> De {book.from.name}</span>}
                  {book.origin === 'copy' && book.from && <span className="chip lila">Copia de {book.from.name}</span>}
                  {book.borrowed_from && <span className="chip butter">Prestado · {daysLeft(book.due_at!)} d</span>}
                </div></>)}
            </div>
          </div>

          {book.lent_to ? (
            <div className="card-flat row" style={{ padding: 14, gap: 12 }}><Avatar kind={book.lent_to.avatar} tone={book.lent_to.color} size={44} /><div className="grow"><b className="t-head" style={{ fontSize: 17 }}>Prestado a {book.lent_to.name}</b><div className="t-cap">Vuelve en {daysLeft(book.due_at!)} días</div></div><button className="btn btn-soft btn-sm" onClick={recall}><Undo2 size={18} /> Pedirlo</button></div>
          ) : edit ? (
            <div className="row" style={{ gap: 10 }}><button className="btn btn-plain grow" onClick={() => setEdit(false)}>Cancelar</button><button className="btn btn-primary grow" disabled={busy} onClick={save}>Guardar</button></div>
          ) : (
            <>
              <button className="btn btn-primary btn-block" style={{ minHeight: 58 }} onClick={() => { onClose(); setTimeout(() => pushLayer({ type: 'reader', bookId: book.id, solo: true }), 250); }}><BookOpen size={22} /> {(book.page || 1) > 1 && !book.finished ? `Seguir leyendo · pág. ${book.page}` : 'Leer solo'}</button>
              {myRooms.length > 0 && (
                <div>
                  <div className="t-cap" style={{ margin: '4px 0 8px 6px' }}>Leer juntos en una sala</div>
                  <div className="stack" style={{ ['--gap' as any]: '8px' }}>
                    {myRooms.map((r) => (
                      <button key={r.id} className="card-flat row press" style={{ padding: 12, gap: 12, width: '100%', textAlign: 'left' }} onClick={() => { onClose(); setTimeout(() => pushLayer({ type: 'room', id: r.id }), 250); }}>
                        <div style={{ display: 'flex' }}>{r.members.slice(0, 3).map((m, i) => <span key={m.id} style={{ marginLeft: i ? -12 : 0 }}><Avatar kind={m.avatar} tone={m.color} size={36} /></span>)}</div>
                        <span className="grow t-head ellip" style={{ fontSize: 16 }}>{r.name}</span><Heart size={18} color="var(--pink)" />
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {mine ? (
                <div className="row" style={{ gap: 10 }}>
                  <button className="btn btn-soft grow" onClick={() => onShare(book)}><Share2 size={20} /> Compartir</button>
                  <button className="icon-btn" aria-label="Editar" style={{ width: 52, height: 52 }} onClick={() => setEdit(true)}><Pencil size={20} /></button>
                  <button className="icon-btn" aria-label="Eliminar" style={{ width: 52, height: 52, color: 'var(--danger)' }} onClick={() => setDel(true)}><Trash2 size={20} /></button>
                </div>
              ) : book.borrowed_from ? <button className="btn btn-plain btn-block" onClick={giveBack}><Undo2 size={20} /> Devolver a {book.borrowed_from.name}</button> : null}
              <AnimatePresence>
                {del && (
                  <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} style={{ overflow: 'hidden' }}>
                    <div className="card-flat" style={{ padding: 16, background: 'color-mix(in oklab, var(--danger) 10%, var(--surface))' }}>
                      <b className="t-head" style={{ fontSize: 17 }}>¿Eliminar «{book.title}»?</b>
                      <p className="t-sub" style={{ margin: '4px 0 12px' }}>Se borrará de tu biblioteca y de las salas. No se puede deshacer.</p>
                      <div className="row" style={{ gap: 10 }}><button className="btn btn-plain btn-sm grow" onClick={() => setDel(false)}>Mejor no</button><button className="btn btn-danger btn-sm grow" disabled={busy} onClick={remove}>Sí, eliminar</button></div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </>
          )}
        </div>
      )}
    </Sheet>
  );
}
