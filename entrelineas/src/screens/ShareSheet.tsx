import { AnimatePresence, motion } from 'framer-motion';
import { Copy, Gift, Send } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Avatar } from '../components/Avatar';
import { BookCover, Sheet, Spinner, softSpring } from '../components/ui';
import { api, Book, User } from '../lib/api';
import { confetti, haptic, sfx } from '../lib/fx';
import { errMsg, loadBooks, toast, useStore } from '../lib/store';
import { cx } from '../lib/util';

type Mode = 'lend' | 'copy' | 'gift';
const MODES: { id: Mode; icon: typeof Send; title: string; text: string; cta: string }[] = [
  { id: 'lend', icon: Send, title: 'Prestar', text: 'Lo lee un tiempo y después vuelve a ti. Mientras tanto no podrás abrirlo.', cta: 'Prestar libro' },
  { id: 'copy', icon: Copy, title: 'Duplicar', text: 'Le damos una copia: los dos conservan el libro en su biblioteca.', cta: 'Compartir copia' },
  { id: 'gift', icon: Gift, title: 'Regalar', text: 'Pasa a ser suyo para siempre. Tú ya no lo tendrás.', cta: 'Regalar con cariño' },
];

export default function ShareSheet({ book, onClose, onDone }: { book: Book | null; onClose: () => void; onDone: () => void }) {
  const me = useStore((s) => s.user)!;
  const rooms = useStore((s) => s.rooms);
  const [mode, setMode] = useState<Mode>('copy');
  const [handle, setHandle] = useState('');
  const [found, setFound] = useState<User | null>(null);
  const [err, setErr] = useState('');
  const [days, setDays] = useState(14);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const friends = Array.from(new Map(rooms.flatMap((r) => r.members).filter((m) => m.id !== me.id).map((m) => [m.id, m])).values());

  useEffect(() => { if (book) { setMode('copy'); setHandle(''); setFound(null); setErr(''); setNote(''); setDays(14); } }, [book?.id]);
  useEffect(() => {
    const h = handle.trim().replace(/^@/, '').toLowerCase();
    setFound(null); setErr('');
    if (h.length < 3) return;
    const t = setTimeout(() => { api<{ user: User }>(`/api/users/lookup?handle=${encodeURIComponent(h)}`).then((r) => r.user.id === me.id ? setErr('Ese eres tú 😄') : setFound(r.user)).catch((e) => setErr(errMsg(e))); }, 350);
    return () => clearTimeout(t);
  }, [handle, me.id]);

  async function go() {
    if (!book || !found) return;
    setBusy(true);
    try {
      await api(`/api/books/${book.id}/share`, { body: { to: found.handle, mode, days, note } });
      sfx.chime(); haptic('success'); confetti({ count: mode === 'gift' ? 140 : 70 });
      toast(mode === 'gift' ? '¡Regalo enviado!' : mode === 'lend' ? '¡Libro prestado!' : '¡Copia compartida!', { body: `«${book.title}» ya está con ${found.name}`, icon: mode === 'gift' ? '🎁' : '💌' });
      await loadBooks(); onDone();
    } catch (e) { setErr(errMsg(e)); haptic('medium'); } finally { setBusy(false); }
  }
  const cur = MODES.find((m) => m.id === mode)!;

  return (
    <Sheet open={!!book} onClose={onClose} title="Compartir libro"
      footer={<button className="btn btn-primary btn-block" disabled={!found || busy} onClick={go}>{busy ? <Spinner /> : <><cur.icon size={20} /> {cur.cta}</>}</button>}>
      {book && (
        <div className="stack" style={{ ['--gap' as any]: '18px' }}>
          <div className="row" style={{ gap: 14 }}><BookCover book={book} width={62} tilt={false} /><div className="grow"><div className="t-head clamp2">{book.title}</div><div className="t-sub">{book.author || 'Sin autor'}</div></div></div>

          <div role="radiogroup" aria-label="Cómo compartir" style={{ display: 'grid', gap: 10 }}>
            {MODES.map((m) => (
              <button key={m.id} role="radio" aria-checked={mode === m.id} className={cx('row press')} onClick={() => { setMode(m.id); haptic('select'); }}
                style={{ gap: 14, padding: 14, borderRadius: 24, textAlign: 'left', background: mode === m.id ? 'var(--surface)' : 'var(--surface-3)', boxShadow: mode === m.id ? 'var(--shadow-m)' : 'none', outline: mode === m.id ? '2.5px solid var(--pink)' : 'none' }}>
                <span style={{ width: 46, height: 46, borderRadius: 16, display: 'grid', placeItems: 'center', background: mode === m.id ? 'var(--pink-soft)' : 'var(--surface)', color: mode === m.id ? 'var(--pink-ink)' : 'var(--ink-3)', flex: 'none', transition: 'all .25s' }}><m.icon size={22} /></span>
                <span className="grow"><b className="t-head" style={{ fontSize: 18, display: 'block' }}>{m.title}</b><span className="t-sub" style={{ fontSize: 14 }}>{m.text}</span></span>
              </button>
            ))}
          </div>

          <AnimatePresence initial={false}>
            {mode === 'lend' && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={softSpring} style={{ overflow: 'hidden' }}>
                <div className="t-cap" style={{ margin: '0 0 8px 6px' }}>¿Por cuánto tiempo?</div>
                <div className="row" style={{ gap: 8 }}>{[7, 14, 30, 60].map((d) => <button key={d} className={cx('chip', days === d && 'pink')} style={{ flex: 1, height: 42, justifyContent: 'center', fontSize: 15 }} onClick={() => { setDays(d); haptic('select'); }}>{d} días</button>)}</div>
              </motion.div>
            )}
          </AnimatePresence>

          <div>
            <label className="field"><span>¿A quién? (su @usuario)</span>
              <input className={cx('input', err && 'err')} value={handle} onChange={(e) => setHandle(e.target.value.toLowerCase())} placeholder="@usuario" autoCapitalize="none" autoCorrect="off" />
            </label>
            {friends.length > 0 && <div className="row" style={{ gap: 8, marginTop: 10, flexWrap: 'wrap' }}>{friends.map((f) => <button key={f.id} className="chip press" onClick={() => setHandle(f.handle)} style={{ height: 40, paddingLeft: 4 }}><Avatar kind={f.avatar} tone={f.color} size={30} /> {f.name}</button>)}</div>}
            <div style={{ minHeight: 56, marginTop: 10 }}>
              {err && <div className="field-err" role="alert">{err}</div>}
              {found && <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={softSpring} className="row card-flat" style={{ padding: 10, gap: 12 }}><Avatar kind={found.avatar} tone={found.color} size={42} /><div><b className="t-head" style={{ fontSize: 17 }}>{found.name}</b><div className="t-cap">@{found.handle}</div></div></motion.div>}
            </div>
          </div>
          <label className="field"><span>Una notita (opcional)</span><input className="input" value={note} maxLength={140} onChange={(e) => setNote(e.target.value)} placeholder="Este te va a encantar 💗" /></label>
        </div>
      )}
    </Sheet>
  );
}
