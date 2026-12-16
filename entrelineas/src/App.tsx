import { AnimatePresence, motion } from 'framer-motion';
import { BarChart3, Heart, Home as HomeIcon, Library as LibraryIcon, Users } from 'lucide-react';
import { lazy, Suspense, useEffect } from 'react';
import { Medal, ACH } from './components/art';
import { Toasts, spring } from './components/ui';
import { api } from './lib/api';
import { boot, errMsg, onBus, setState, toast, useStore } from './lib/store';
import { goTab, popLayer, pushLayer, Tab, useNav } from './lib/nav';
import { onNativeNotifTap } from './lib/native';
import { haptic } from './lib/fx';
import Auth from './screens/Auth';
import Home from './screens/Home';
import Library from './screens/Library';
import Rooms from './screens/Rooms';
import Friends from './screens/Friends';
import { Overlays } from './components/Overlays';
import Progress from './screens/Progress';
import Onboarding from './screens/Onboarding';
import RoomScreen from './screens/RoomScreen';
import { useState } from 'react';

const Reader = lazy(() => import('./screens/Reader'));
const Practice = lazy(() => import('./screens/Practice'));

const TABS: { id: Tab; label: string; icon: typeof HomeIcon }[] = [
  { id: 'home', label: 'Inicio', icon: HomeIcon },
  { id: 'library', label: 'Biblioteca', icon: LibraryIcon },
  { id: 'rooms', label: 'Salas', icon: Users },
  { id: 'friends', label: 'Amigos', icon: Heart },
  { id: 'progress', label: 'Progreso', icon: BarChart3 },
];

function NavButtons({ group }: { group: string }) {
  const { tab } = useNav();
  const live = useStore((s) => s.rooms.filter((r) => r.status === 'reading').length);
  const reqs = useStore((s) => s.friends.filter((f) => f.status === 'in').length);
  return (
    <>
      {TABS.map((t) => {
        const on = tab === t.id;
        return (
          <button key={t.id} className="tab" aria-current={on ? 'page' : undefined} onClick={() => { if (!on) { haptic('select'); goTab(t.id); } }}>
            {on && <motion.i layoutId={`pill-${group}`} className="pill" transition={spring} />}
            <t.icon size={24} strokeWidth={on ? 2.5 : 2.1} />
            <span>{t.label}</span>
            {t.id === 'friends' && reqs > 0 && <span className="tab-badge">{reqs}</span>}
            {t.id === 'rooms' && live > 0 && <span className="tab-badge">{live}</span>}
          </button>
        );
      })}
    </>
  );
}

function TrophyModal() {
  const t = useStore((s) => s.trophy);
  return (
    <AnimatePresence>
      {t && (
        <>
          <motion.div className="scrim" style={{ zIndex: 100 }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setState({ trophy: null })} />
          <div style={{ position: 'fixed', inset: 0, zIndex: 101, display: 'grid', placeItems: 'center', pointerEvents: 'none', padding: 24 }}>
            <motion.div role="dialog" aria-modal="true" className="card" style={{ pointerEvents: 'auto', textAlign: 'center', width: 'min(100%, 340px)', padding: '30px 24px 24px' }}
              initial={{ scale: 0.6, y: 40, opacity: 0 }} animate={{ scale: 1, y: 0, opacity: 1 }} exit={{ scale: 0.85, opacity: 0 }} transition={{ type: 'spring', stiffness: 300, damping: 20 }}>
              <div className="t-cap" style={{ color: 'var(--pink-ink)' }}>¡Trofeo desbloqueado!</div>
              <div style={{ display: 'flex', justifyContent: 'center', margin: '16px 0 10px' }}><Medal k={t.key} size={120} pop /></div>
              <h2 className="t-title">{t.title}</h2>
              <p className="muted" style={{ fontWeight: 700, margin: '6px 0 18px' }}>{ACH[t.key]?.hint}</p>
              <button className="btn btn-primary btn-block" onClick={() => setState({ trophy: null })}>¡Genial!</button>
            </motion.div>
          </div>
        </>
      )}
    </AnimatePresence>
  );
}

function Shell() {
  const nav = useNav();
  const [onboarded, setOnboarded] = useState(() => !!localStorage.getItem('el.onboarded'));

  useEffect(() => {
    // enlaces de invitación ?join=CODIGO
    const code = new URLSearchParams(location.search).get('join');
    if (code) {
      history.replaceState({}, '', location.pathname);
      api('/api/rooms/join', { body: { code } }).then((r: any) => { goTab('rooms'); pushLayer({ type: 'room', id: r.room.id }); toast('¡Entraste a la sala!', { icon: '💗', body: r.room.name }); }).catch((e) => toast('No pudimos entrar', { body: errMsg(e), icon: '🔍' }));
    }
    const off1 = onBus<any>('open-room', (d) => { if (d?.room_id) { goTab('rooms'); pushLayer({ type: 'room', id: d.room_id }); } else if (d?.book_id) goTab('library'); });
    const off2 = onNativeNotifTap((x) => { if (x?.room_id) { goTab('rooms'); pushLayer({ type: 'room', id: x.room_id }); } });
    return () => { off1(); off2(); };
  }, []);

  return (
    <div className="app">
      <nav className="rail" aria-label="Secciones"><NavButtons group="rail" /></nav>
      <main className="main">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={nav.tab} style={{ position: 'absolute', inset: 0 }} initial={{ opacity: 0, y: 10, filter: 'blur(4px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} exit={{ opacity: 0, y: -6, filter: 'blur(3px)' }} transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}>
            {nav.tab === 'home' && <Home />}
            {nav.tab === 'library' && <Library />}
            {nav.tab === 'rooms' && <Rooms />}
            {nav.tab === 'friends' && <Friends />}
            {nav.tab === 'progress' && <Progress />}
          </motion.div>
        </AnimatePresence>
      </main>
      <nav className="tabbar" aria-label="Secciones"><NavButtons group="bar" /></nav>

      <AnimatePresence>
        {nav.layers.map((l, i) => {
          if (l.type === 'room') return (
            <motion.div key={`room-${l.id}`} style={{ position: 'fixed', inset: 0, zIndex: 40, background: 'var(--bg)' }} initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ type: 'spring', stiffness: 320, damping: 36 }}>
              <RoomScreen id={l.id} onClose={popLayer} />
            </motion.div>
          );
          if (l.type === 'reader') return (
            <motion.div key={`reader-${l.bookId}-${i}`} style={{ position: 'fixed', inset: 0, zIndex: 50 }} initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.97 }} transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}>
              <Suspense fallback={<div className="reader" />}><Reader bookId={l.bookId} roomId={l.roomId} onClose={popLayer} /></Suspense>
            </motion.div>
          );
          return (
            <motion.div key="practice" style={{ position: 'fixed', inset: 0, zIndex: 55 }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <Suspense fallback={<div className="reader" />}><Practice onClose={popLayer} /></Suspense>
            </motion.div>
          );
        })}
      </AnimatePresence>

      <AnimatePresence>{!onboarded && <Onboarding onDone={() => { localStorage.setItem('el.onboarded', '1'); setOnboarded(true); }} />}</AnimatePresence>
      <TrophyModal />
      <Overlays />
    </div>
  );
}

export default function App() {
  const booted = useStore((s) => s.booted);
  const user = useStore((s) => s.user);
  useEffect(() => { boot(); }, []);
  return (
    <>
      {!booted ? (
        <div className="app" style={{ display: 'grid', placeItems: 'center' }}>
          <motion.div initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 16 }} className="display" style={{ fontSize: 34 }}>
            Entre<span style={{ color: 'var(--pink)' }}>líneas</span>
          </motion.div>
        </div>
      ) : user ? <Shell /> : <div className="app"><div className="main"><Auth /></div></div>}
      <Toasts />
    </>
  );
}
