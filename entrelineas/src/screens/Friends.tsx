import { AnimatePresence, motion } from 'framer-motion';
import { Check, Pin, PinOff, Search, UserPlus, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Avatar } from '../components/Avatar';
import { Empty, Field, Sheet, Spinner, Tip, softSpring } from '../components/ui';
import { api, Friend, User } from '../lib/api';
import { haptic, sfx } from '../lib/fx';
import { errMsg, loadFriends, toast, useStore } from '../lib/store';
import { timeAgo } from '../lib/util';

export function activityText(f: Friend) {
  const a = f.activity;
  if (!a) return 'Sin actividad reciente';
  if (a.now) return a.in_room ? `Leyendo «${a.title}» en una sala` : `Leyendo «${a.title}» · pág. ${a.page}`;
  return `Leyó «${a.title}» ${timeAgo(a.at)}`;
}

function Row({ f, onChange }: { f: Friend; onChange: () => void }) {
  const [busy, setBusy] = useState(false);
  const act = async (fn: () => Promise<any>) => { setBusy(true); try { await fn(); haptic('light'); await loadFriends(); onChange(); } catch (e) { toast('Ups', { body: errMsg(e), icon: '😿' }); } finally { setBusy(false); } };
  const live = !!f.activity?.now;
  return (
    <motion.div layout transition={softSpring} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96 }} className="card-flat row" style={{ padding: 12, gap: 12 }}>
      <Avatar kind={f.avatar} tone={f.color} size={52} online={live} />
      <div className="grow" style={{ minWidth: 0 }}>
        <div className="t-head clamp2" style={{ fontSize: 17, overflowWrap: 'anywhere' }}>{f.name}</div>
        <div className="t-cap" style={{ overflowWrap: 'anywhere' }}>@{f.handle}</div>
        {f.status === 'accepted' && <div className="t-sub" style={{ fontSize: 13, marginTop: 2, overflowWrap: 'anywhere' }}>{activityText(f)}</div>}
        {f.status === 'out' && <div className="t-sub" style={{ fontSize: 13 }}>Solicitud enviada…</div>}
      </div>
      {f.status === 'in' && (
        <div className="row" style={{ gap: 8 }}>
          <button className="icon-btn" aria-label={`Rechazar a ${f.name}`} disabled={busy} onClick={() => act(() => api(`/api/friends/${f.id}`, { method: 'DELETE' }))}><X size={20} /></button>
          <button className="icon-btn" aria-label={`Aceptar a ${f.name}`} disabled={busy} style={{ background: 'var(--mint)', color: '#fff' }} onClick={() => act(async () => { await api(`/api/friends/${f.id}/accept`, { body: {} }); sfx.join(); })}><Check size={20} /></button>
        </div>
      )}
      {f.status === 'accepted' && (
        <button className="icon-btn" aria-pressed={f.pinned} aria-label={f.pinned ? `Quitar a ${f.name} de besties` : `Fijar a ${f.name} como bestie`} disabled={busy}
          style={{ color: f.pinned ? 'var(--pink-ink)' : undefined, background: f.pinned ? 'var(--pink-soft)' : undefined }}
          onClick={() => act(() => api(`/api/friends/${f.id}/pin`, { body: { pinned: !f.pinned } }))}>
          {f.pinned ? <Pin size={20} fill="currentColor" /> : <PinOff size={20} />}
        </button>
      )}
      {f.status === 'out' && <button className="icon-btn" aria-label="Cancelar solicitud" disabled={busy} onClick={() => act(() => api(`/api/friends/${f.id}`, { method: 'DELETE' }))}><X size={20} /></button>}
    </motion.div>
  );
}

function AddSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [q, setQ] = useState('');
  const [res, setRes] = useState<(User & { relation: string | null })[] | null>(null);
  const [loading, setLoading] = useState(false);
  const myHandle = useStore((s) => s.user?.handle);
  useEffect(() => { if (!open) { setQ(''); setRes(null); } }, [open]);
  useEffect(() => {
    const t = q.trim().replace(/^@/, '');
    if (t.length < 3) { setRes(null); return; }
    setLoading(true);
    const id = setTimeout(() => api<{ users: any[] }>(`/api/users/search?q=${encodeURIComponent(t)}`).then((r) => setRes(r.users)).catch(() => setRes([])).finally(() => setLoading(false)), 280);
    return () => clearTimeout(id);
  }, [q]);
  async function add(u: User) {
    try { await api('/api/friends/request', { body: { handle: u.handle } }); sfx.pop(); haptic('success'); toast('Solicitud enviada', { body: `Para ${u.name}`, icon: '💌' }); await loadFriends(); onClose(); }
    catch (e) { toast('No se pudo', { body: errMsg(e), icon: '😿' }); }
  }
  return (
    <Sheet open={open} onClose={onClose} title="Agregar amigos">
      <div className="stack" style={{ ['--gap' as any]: '12px' }}>
        <Field label="Busca por usuario o nombre" placeholder="@usuario" value={q} onChange={(e) => setQ(e.target.value)} autoCapitalize="none" autoCorrect="off" />
        {loading && <div style={{ display: 'grid', placeItems: 'center', padding: 10 }}><Spinner /></div>}
        {res && !loading && res.length === 0 && <p className="muted" style={{ textAlign: 'center', fontWeight: 700 }}>No encontramos a nadie con ese nombre.</p>}
        {res?.map((u) => (
          <div key={u.id} className="card-flat row" style={{ padding: 12, gap: 12 }}>
            <Avatar kind={u.avatar} tone={u.color} size={46} />
            <div className="grow" style={{ minWidth: 0 }}><div className="t-head" style={{ fontSize: 16, overflowWrap: 'anywhere' }}>{u.name}</div><div className="t-cap">@{u.handle}</div></div>
            {u.relation === 'accepted' ? <span className="chip mint">Amigos</span> : u.relation ? <span className="chip">Pendiente</span> : <button className="btn btn-primary btn-sm" onClick={() => add(u)}><UserPlus size={16} /> Agregar</button>}
          </div>
        ))}
        {!res && <p className="t-cap" style={{ textAlign: 'center' }}>Escribe al menos 3 letras. Tu usuario es @{myHandle}.</p>}
      </div>
    </Sheet>
  );
}

export default function Friends() {
  const friends = useStore((s) => s.friends);
  const [add, setAdd] = useState(false);
  useEffect(() => { loadFriends().catch(() => {}); }, []);
  const reqs = friends.filter((f) => f.status === 'in');
  const ok = friends.filter((f) => f.status === 'accepted');
  const pinned = ok.filter((f) => f.pinned), rest = ok.filter((f) => !f.pinned);
  const sent = friends.filter((f) => f.status === 'out');
  const none = friends.length === 0;
  return (
    <div className="screen">
      <div className="container">
        <header className="screen-head">
          <div><div className="t-cap">Tu gente</div><h1 className="t-title">Amigos</h1></div>
          <button className="btn btn-primary btn-sm" onClick={() => setAdd(true)}><UserPlus size={18} /> Agregar</button>
        </header>
        <Tip id="friends" icon="💞" title="Fija a tus besties">Toca el pin de un amigo y aparecerá en tu inicio con lo que está leyendo. Puedes fijar hasta 8.</Tip>
        {none && <Empty art={<div style={{ fontSize: 64 }}>👯</div>} title="Aún no tienes amigos aquí" text="Agrega a tus amigas y amigos por su usuario y lean juntos en una sala." action={<button className="btn btn-primary" onClick={() => setAdd(true)}><Search size={18} /> Buscar amigos</button>} />}
        <div className="stack" style={{ ['--gap' as any]: '10px' }}>
          <AnimatePresence initial={false}>
            {reqs.length > 0 && <motion.h2 key="h-in" layout className="t-head" style={{ margin: '6px 4px 0' }}>Solicitudes</motion.h2>}
            {reqs.map((f) => <Row key={f.id} f={f} onChange={() => {}} />)}
            {pinned.length > 0 && <motion.h2 key="h-p" layout className="t-head" style={{ margin: '10px 4px 0' }}>Besties</motion.h2>}
            {pinned.map((f) => <Row key={f.id} f={f} onChange={() => {}} />)}
            {rest.length > 0 && <motion.h2 key="h-r" layout className="t-head" style={{ margin: '10px 4px 0' }}>Amigos</motion.h2>}
            {rest.map((f) => <Row key={f.id} f={f} onChange={() => {}} />)}
            {sent.length > 0 && <motion.h2 key="h-s" layout className="t-head" style={{ margin: '10px 4px 0' }}>Enviadas</motion.h2>}
            {sent.map((f) => <Row key={f.id} f={f} onChange={() => {}} />)}
          </AnimatePresence>
        </div>
      </div>
      <AddSheet open={add} onClose={() => setAdd(false)} />
    </div>
  );
}

/** Selector para invitar amistades a una sala (máx. 10 personas en total). */
export function InviteSheet({ open, onClose, roomId, members, max }: { open: boolean; onClose: () => void; roomId: string; members: string[]; max: number }) {
  const all = useStore((s) => s.friends);
  const friends = useMemo(() => all.filter((f) => f.status === 'accepted' && !members.includes(f.id)), [all, members.join(',')]); // eslint-disable-line
  const [sel, setSel] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) setSel([]); }, [open]);
  const room = max - members.length;
  const toggle = (id: string) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : s.length < room ? [...s, id] : s));
  async function send() {
    setBusy(true);
    try { const r = await api<{ sent: number }>(`/api/rooms/${roomId}/invite`, { body: { user_ids: sel } }); sfx.pop(); haptic('success'); toast('Invitaciones enviadas', { body: `${r.sent} ${r.sent === 1 ? 'persona recibirá' : 'personas recibirán'} tu aviso`, icon: '💌' }); onClose(); }
    catch (e) { toast('No se pudo invitar', { body: errMsg(e), icon: '😿' }); } finally { setBusy(false); }
  }
  return (
    <Sheet open={open} onClose={onClose} title="Invitar a la sala" footer={<button className="btn btn-primary btn-block" disabled={!sel.length || busy} onClick={send}>{sel.length ? `Invitar a ${sel.length}` : 'Elige a quién invitar'}</button>}>
      {friends.length === 0 ? <p className="muted" style={{ textAlign: 'center', fontWeight: 700 }}>No hay más amigos para invitar. Agrégalos en la pestaña Amigos o comparte el código.</p> : (
        <div className="stack" style={{ ['--gap' as any]: '8px' }}>
          <p className="t-cap">Quedan {room} lugares (máximo {max} personas)</p>
          {friends.map((f) => {
            const on = sel.includes(f.id);
            return (
              <button key={f.id} className="card-flat row press" aria-pressed={on} onClick={() => toggle(f.id)} style={{ padding: 10, gap: 12, textAlign: 'left', width: '100%', outline: on ? '2px solid var(--pink)' : 'none' }}>
                <Avatar kind={f.avatar} tone={f.color} size={44} online={!!f.activity?.now} />
                <div className="grow" style={{ minWidth: 0 }}><div className="t-head" style={{ fontSize: 16, overflowWrap: 'anywhere' }}>{f.name}</div><div className="t-cap" style={{ overflowWrap: 'anywhere' }}>{f.pinned ? '⭐ bestie · ' : ''}{activityText(f)}</div></div>
                <span style={{ width: 26, height: 26, borderRadius: 13, display: 'grid', placeItems: 'center', background: on ? 'var(--pink)' : 'var(--surface-3)', color: '#fff' }}>{on && <Check size={16} />}</span>
              </button>
            );
          })}
        </div>
      )}
    </Sheet>
  );
}
