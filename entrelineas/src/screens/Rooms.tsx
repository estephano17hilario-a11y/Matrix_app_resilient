import { AnimatePresence, motion } from 'framer-motion';
import { ChevronRight, DoorOpen, Plus, Radio } from 'lucide-react';
import { useState } from 'react';
import { Avatar } from '../components/Avatar';
import { RoomArt } from '../components/art';
import { Empty, Field, Sheet, Spinner, Tip, softSpring } from '../components/ui';
import { api, Room } from '../lib/api';
import { confetti, haptic, sfx } from '../lib/fx';
import { errMsg, loadRooms, toast, useStore } from '../lib/store';
import { pushLayer } from '../lib/nav';

export default function Rooms() {
  const rooms = useStore((s) => s.rooms);
  const me = useStore((s) => s.user)!;
  const [mode, setMode] = useState<null | 'create' | 'join'>(null);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  async function create() {
    setBusy(true); setErr('');
    try {
      const r = await api<{ room: Room }>('/api/rooms', { body: { name: name.trim() || undefined } });
      await loadRooms(); sfx.chime(); haptic('success'); confetti({ count: 60 });
      setMode(null); setName(''); setTimeout(() => pushLayer({ type: 'room', id: r.room.id }), 260);
    } catch (e) { setErr(errMsg(e)); } finally { setBusy(false); }
  }
  async function join() {
    setBusy(true); setErr('');
    try {
      const r = await api<{ room: Room }>('/api/rooms/join', { body: { code } });
      await loadRooms(); sfx.join(); haptic('success'); confetti({ count: 70 });
      toast('¡Entraste a la sala!', { body: 'Sus bibliotecas ahora son una sola 📚', icon: '💗' });
      setMode(null); setCode(''); setTimeout(() => pushLayer({ type: 'room', id: r.room.id }), 260);
    } catch (e) { setErr(errMsg(e)); haptic('medium'); } finally { setBusy(false); }
  }

  return (
    <div className="screen">
      <div className="container">
        <header className="screen-head"><div><h1 className="t-large">Salas</h1><div className="t-sub">Leer juntos, al mismo tiempo</div></div></header>
        <Tip id="rooms" icon="💞" title="¿Cómo funciona una sala?">Una persona crea la sala y comparte el código. Al entrar, sus bibliotecas se juntan. La persona anfitriona elige el libro y la página, ¡y a leer! Para avanzar, ambos tocan «Pasar página».</Tip>

        <div className="row" style={{ gap: 12, marginBottom: 22 }}>
          <button className="btn btn-primary grow" style={{ minHeight: 60 }} onClick={() => { setErr(''); setMode('create'); }}><Plus size={22} /> Crear sala</button>
          <button className="btn btn-plain grow" style={{ minHeight: 60 }} onClick={() => { setErr(''); setMode('join'); }}><DoorOpen size={22} /> Tengo un código</button>
        </div>

        {rooms.length === 0 ? (
          <div className="card"><Empty art={<RoomArt />} title="Todavía no tienes salas" text="Crea una y pásale el código a tus amigos. Cuando entren, tendrán una biblioteca compartida." /></div>
        ) : (
          <div className="stack" style={{ ['--gap' as any]: '14px' }}>
            {rooms.map((r, i) => (
              <motion.button key={r.id} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ ...softSpring, delay: i * 0.06 }} className="card press" onClick={() => pushLayer({ type: 'room', id: r.id })} style={{ width: '100%', textAlign: 'left', display: 'block' }}>
                <div className="row" style={{ gap: 14 }}>
                  <div style={{ display: 'flex' }}>{r.members.slice(0, 4).map((m, k) => <span key={m.id} style={{ marginLeft: k ? -16 : 0, position: 'relative', zIndex: 5 - k }}><Avatar kind={m.avatar} tone={m.color} size={52} online={m.present} /></span>)}</div>
                  <div className="grow"><div className="t-head ellip">{r.name}</div><div className="t-sub">{r.members.map((m) => (m.id === me.id ? 'Tú' : m.name)).join(' · ')}</div></div>
                  <ChevronRight color="var(--ink-3)" />
                </div>
                <div className="row" style={{ gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
                  {r.status === 'reading' && r.book ? <span className="chip pink"><Radio size={14} /> Leyendo «{r.book.title}» · pág. {r.page}</span> : <span className="chip">Sin lectura activa</span>}
                  <span className="chip lila">Código {r.code}</span>
                </div>
              </motion.button>
            ))}
          </div>
        )}
      </div>

      <Sheet open={mode === 'create'} onClose={() => setMode(null)} title="Nueva sala" footer={<button className="btn btn-primary btn-block" disabled={busy} onClick={create}>{busy ? <Spinner /> : 'Crear sala'}</button>}>
        <div className="stack" style={{ ['--gap' as any]: '14px' }}>
          <p className="muted" style={{ fontWeight: 700 }}>Ponle un nombre cariñoso. Después compartirás un código para que tus amigos entren.</p>
          <Field label="Nombre de la sala" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="Nuestro rincón" />
          {err && <div className="field-err" role="alert">{err}</div>}
        </div>
      </Sheet>
      <Sheet open={mode === 'join'} onClose={() => setMode(null)} title="Unirme a una sala" footer={<button className="btn btn-primary btn-block" disabled={busy || code.length < 6} onClick={join}>{busy ? <Spinner /> : 'Entrar'}</button>}>
        <div className="stack" style={{ ['--gap' as any]: '14px' }}>
          <p className="muted" style={{ fontWeight: 700 }}>Escribe el código de 6 letras que te compartieron.</p>
          <input className="input display" aria-label="Código de sala" style={{ height: 70, fontSize: 34, textAlign: 'center', letterSpacing: '0.3em', textTransform: 'uppercase' }} value={code} maxLength={6} autoCapitalize="characters" autoComplete="off" placeholder="ABC123" onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} />
          <AnimatePresence>{err && <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="field-err" role="alert">{err}</motion.div>}</AnimatePresence>
        </div>
      </Sheet>
    </div>
  );
}
