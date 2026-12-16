import { motion } from 'framer-motion';
import { Bell, BookPlus, Check, ChevronRight, Radio, Sparkles } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Avatar } from '../components/Avatar';
import { Flame, RoomArt, ShelfArt } from '../components/art';
import { BookCover, Empty, Tip, softSpring, spring } from '../components/ui';
import { emitBus, useStore } from '../lib/store';
import { goTab, pushLayer } from '../lib/nav';
import { dayAdd, firstName, fmtDuration, greeting, localDay, weekdayIndex, WEEKDAYS } from '../lib/util';
import Inbox from './Inbox';
import Profile from './Profile';
import { activityText } from './Friends';

const list = { hidden: {}, show: { transition: { staggerChildren: 0.07, delayChildren: 0.04 } } };
const item = { hidden: { opacity: 0, y: 18 }, show: { opacity: 1, y: 0, transition: softSpring } };

export default function Home() {
  const user = useStore((s) => s.user)!;
  const stats = useStore((s) => s.stats);
  const owned = useStore((s) => s.owned);
  const borrowed = useStore((s) => s.borrowed);
  const rooms = useStore((s) => s.rooms);
  const unread = useStore((s) => s.inbox.filter((i) => !i.read).length);
  const [inbox, setInbox] = useState(false);
  const [profile, setProfile] = useState(false);
  const allFriends = useStore((s) => s.friends);
  const besties = useMemo(() => allFriends.filter((f) => f.status === 'accepted' && f.pinned), [allFriends]);

  const today = localDay();
  const week = useMemo(() => {
    const monday = dayAdd(today, -weekdayIndex(today));
    return Array.from({ length: 7 }, (_, i) => {
      const d = dayAdd(monday, i);
      const r = stats?.daily.find((x) => x.day === d);
      return { d, i, done: !!r && r.solo_pages + r.room_pages > 0, today: d === today, future: d > today };
    });
  }, [stats, today]);

  const st = stats?.streak;
  const goalFrac = st ? Math.min(1, st.todayPages / Math.max(1, st.goal)) : 0;
  const live = rooms.filter((r) => r.status === 'reading');
  const reading = [...owned, ...borrowed].filter((b) => (b.page || 1) > 1 && !b.finished && !b.lent_to);
  const none = owned.length + borrowed.length === 0;
  const weekPages = week.reduce((a, w) => a + (stats?.daily.find((x) => x.day === w.d) ? (stats!.daily.find((x) => x.day === w.d)!.solo_pages + stats!.daily.find((x) => x.day === w.d)!.room_pages) : 0), 0);

  return (
    <div className="screen">
      <motion.div className="container" variants={list} initial="hidden" animate="show">
        <motion.header variants={item} className="screen-head">
          <button className="row press" onClick={() => setProfile(true)} aria-label="Tu perfil y ajustes" style={{ gap: 12, textAlign: 'left' }}>
            <Avatar kind={user.avatar} tone={user.color} size={52} />
            <div>
              <div className="t-cap">{greeting()}</div>
              <div className="t-title">{firstName(user.name)}</div>
            </div>
          </button>
          <button className="icon-btn" aria-label={`Avisos${unread ? `, ${unread} nuevos` : ''}`} onClick={() => setInbox(true)} style={{ position: 'relative' }}>
            <Bell size={22} />
            {unread > 0 && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={spring} className="tab-badge" style={{ top: 2, right: 0 }}>{unread}</motion.span>}
          </button>
        </motion.header>

        <motion.div variants={item}>
          <Tip id="home" icon="👋" title="Te damos la bienvenida a tu rincón de lectura">Aquí ves tu racha, tus libros y las salas de lectura. Empieza subiendo un PDF en la pestaña Biblioteca.</Tip>
        </motion.div>

        {besties.length > 0 && (
          <motion.section variants={item} aria-label="Tus besties" style={{ marginBottom: 16 }}>
            <div className="row" style={{ justifyContent: 'space-between', margin: '0 4px 8px' }}><h2 className="t-head">Tus besties</h2><button className="btn btn-plain btn-sm" onClick={() => goTab('friends')}>Ver todos</button></div>
            <div className="row" style={{ gap: 10, overflowX: 'auto', paddingBottom: 6, scrollSnapType: 'x proximity' }}>
              {besties.map((f) => (
                <button key={f.id} className="card-flat press" onClick={() => goTab('friends')} style={{ flex: 'none', width: 168, padding: 12, textAlign: 'left', scrollSnapAlign: 'start' }}>
                  <Avatar kind={f.avatar} tone={f.color} size={44} online={!!f.activity?.now} />
                  <div className="t-head clamp2" style={{ fontSize: 15, marginTop: 8, overflowWrap: 'anywhere' }}>{f.name}</div>
                  <div className="t-cap clamp2" style={{ overflowWrap: 'anywhere' }}>{activityText(f)}</div>
                </button>
              ))}
            </div>
          </motion.section>
        )}

        {live.map((r) => {
          const host = r.members.find((m) => m.id !== user.id && m.present) || r.members.find((m) => m.id !== user.id);
          return (
            <motion.button key={r.id} variants={item} className="card press" onClick={() => pushLayer({ type: 'room', id: r.id })}
              style={{ width: '100%', textAlign: 'left', marginBottom: 16, background: 'linear-gradient(135deg, var(--pink-soft), var(--lila-soft))', display: 'flex', alignItems: 'center', gap: 14 }}>
              <div style={{ position: 'relative' }}>
                {host && <Avatar kind={host.avatar} tone={host.color} size={54} online={host.present} />}
                <i style={{ position: 'absolute', inset: -4, borderRadius: '50%', border: '2px solid var(--pink)', animation: 'pulse-ring 1.8s ease-out infinite' }} />
              </div>
              <div className="grow">
                <span className="chip pink" style={{ height: 24, fontSize: 12 }}><Radio size={13} /> Leyendo ahora</span>
                <div className="t-head ellip" style={{ marginTop: 4 }}>{r.book?.title}</div>
                <div className="t-sub ellip">{r.name} · página {r.page}</div>
              </div>
              <span className="btn btn-primary btn-sm" style={{ pointerEvents: 'none' }}>Unirme</span>
            </motion.button>
          );
        })}

        <motion.section variants={item} className="card" style={{ marginBottom: 16, overflow: 'hidden', background: st?.todayDone ? 'linear-gradient(145deg, #fff3e8, var(--pink-soft))' : undefined }} aria-label="Racha de lectura">
          <div className="row" style={{ gap: 6, alignItems: 'center' }}>
            <div style={{ marginLeft: -6, marginTop: -4 }}><Flame size={92} lit={!!st && (st.todayDone || st.current > 0)} level={st?.current || 0} /></div>
            <div className="grow">
              <div className="row" style={{ alignItems: 'baseline', gap: 8 }}>
                <span className="display tnum" style={{ fontSize: 54, lineHeight: 1, letterSpacing: '-0.03em' }}>{st?.current ?? 0}</span>
                <span className="t-head muted">{st?.current === 1 ? 'día seguido' : 'días seguidos'}</span>
              </div>
              <div className="t-sub" style={{ marginTop: 4 }}>
                {!st ? ' ' : st.todayDone ? '¡Llama encendida hoy! 🎉' : st.current > 0 ? 'Lee una página y la mantienes viva' : 'Lee hoy y enciende tu primera llama'}
              </div>
            </div>
          </div>
          <div className="row" style={{ justifyContent: 'space-between', gap: 0, margin: '14px 2px 0' }}>
            {week.map((w) => (
              <div key={w.d} style={{ textAlign: 'center', width: 34 }}>
                <div className="t-cap" style={{ marginBottom: 6, color: w.today ? 'var(--pink-ink)' : undefined }}>{WEEKDAYS[w.i]}</div>
                <motion.div initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ ...spring, delay: 0.25 + w.i * 0.05 }}
                  style={{ width: 34, height: 34, borderRadius: 17, display: 'grid', placeItems: 'center', background: w.done ? 'linear-gradient(160deg, #ff9a5c, var(--pink))' : 'var(--surface-3)', color: '#fff', outline: w.today ? '2.5px solid var(--pink)' : 'none', outlineOffset: 2, opacity: w.future ? 0.45 : 1 }}>
                  {w.done && <Check size={18} strokeWidth={3.4} />}
                </motion.div>
              </div>
            ))}
          </div>
          <div style={{ marginTop: 18 }}>
            <div className="row" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
              <span className="t-cap">Meta de hoy</span><span className="t-cap tnum">{st?.todayPages ?? 0} / {st?.goal ?? 10} páginas</span>
            </div>
            <div className="progress-track"><motion.div className="progress-fill" initial={{ width: 0 }} animate={{ width: `${goalFrac * 100}%` }} transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }} /></div>
          </div>
        </motion.section>

        {none ? (
          <motion.div variants={item} className="card">
            <Empty art={<ShelfArt />} title="Tu biblioteca está vacía" text="Sube un libro en PDF y estará listo para leer solo o con tus amigos." action={<button className="btn btn-primary" onClick={() => { goTab('library'); setTimeout(() => emitBus('pick-upload'), 450); }}><BookPlus size={20} /> Subir mi primer libro</button>} />
          </motion.div>
        ) : (
          <motion.section variants={item} style={{ marginBottom: 20 }}>
            <div className="row" style={{ justifyContent: 'space-between', margin: '4px 4px 12px' }}>
              <h2 className="t-title">{reading.length ? 'Sigue leyendo' : 'Tus libros'}</h2>
              <button className="btn-ghost row t-sub" onClick={() => goTab('library')} style={{ gap: 2, fontWeight: 800 }}>Ver todo <ChevronRight size={18} /></button>
            </div>
            <div className="hide-scroll" style={{ display: 'flex', gap: 16, overflowX: 'auto', margin: '0 -18px', padding: '6px 18px 18px', scrollSnapType: 'x proximity' }}>
              {(reading.length ? reading : [...owned, ...borrowed].filter((b) => !b.lent_to)).slice(0, 10).map((b) => (
                <button key={b.id} className="press" style={{ textAlign: 'left', width: 120, flex: 'none', scrollSnapAlign: 'start' }} onClick={() => pushLayer({ type: 'reader', bookId: b.id, solo: true })} aria-label={`Leer ${b.title}`}>
                  <BookCover book={b} width={120} progress={b.pages ? (b.page || 1) / b.pages : 0} status={b.finished ? 'finished' : undefined} />
                  <div className="t-sub clamp2" style={{ marginTop: 10, color: 'var(--ink)', fontWeight: 800, lineHeight: 1.2 }}>{b.title}</div>
                  <div className="t-cap">{b.finished ? 'Terminado' : `Pág. ${b.page || 1} de ${b.pages || '?'}`}</div>
                </button>
              ))}
            </div>
          </motion.section>
        )}

        <motion.section variants={item} style={{ marginBottom: 20 }}>
          <div className="row" style={{ justifyContent: 'space-between', margin: '4px 4px 12px' }}>
            <h2 className="t-title">Tus salas</h2>
            <button className="btn-ghost row t-sub" onClick={() => goTab('rooms')} style={{ gap: 2, fontWeight: 800 }}>{rooms.length ? 'Ver todas' : 'Crear'} <ChevronRight size={18} /></button>
          </div>
          {rooms.length === 0 ? (
            <div className="card"><Empty art={<RoomArt />} title="Leer juntos empieza aquí" text="Crea una sala, comparte el código y sus bibliotecas se juntarán en una sola." action={<button className="btn btn-primary" onClick={() => goTab('rooms')}><Sparkles size={20} /> Crear una sala</button>} /></div>
          ) : rooms.slice(0, 3).map((r) => (
            <button key={r.id} className="card-flat row press" onClick={() => pushLayer({ type: 'room', id: r.id })} style={{ width: '100%', padding: 14, marginBottom: 10, textAlign: 'left', gap: 14 }}>
              <div style={{ display: 'flex' }}>{r.members.slice(0, 3).map((m, i) => <span key={m.id} style={{ marginLeft: i ? -14 : 0 }}><Avatar kind={m.avatar} tone={m.color} size={44} online={m.present} /></span>)}</div>
              <div className="grow"><div className="t-head ellip">{r.name}</div><div className="t-sub ellip">{r.status === 'reading' && r.book ? `Leyendo «${r.book.title}» · pág. ${r.page}` : `${r.members.length} ${r.members.length === 1 ? 'persona' : 'personas'} · código ${r.code}`}</div></div>
              <ChevronRight size={20} color="var(--ink-3)" />
            </button>
          ))}
        </motion.section>

        {stats && (stats.totals.solo_pages + stats.totals.room_pages) > 0 && (
          <motion.button variants={item} className="card row press" style={{ width: '100%', textAlign: 'left', gap: 14 }} onClick={() => goTab('progress')}>
            <div className="grow"><div className="t-cap">Esta semana</div><div className="display" style={{ fontSize: 28 }}>{weekPages} <span className="t-sub">páginas</span></div><div className="t-sub">{fmtDuration(week.reduce((a, w) => { const r = stats.daily.find((x) => x.day === w.d); return a + (r ? r.solo_secs + r.room_secs : 0); }, 0))} de lectura</div></div>
            <div className="row" style={{ alignItems: 'flex-end', gap: 5, height: 56 }}>
              {week.map((w) => { const r = stats.daily.find((x) => x.day === w.d); const v = r ? r.solo_pages + r.room_pages : 0; return <i key={w.d} style={{ width: 10, height: Math.max(6, Math.min(56, v * 3)), borderRadius: 5, background: v ? 'var(--pink)' : 'var(--surface-3)' }} />; })}
            </div>
            <ChevronRight size={20} color="var(--ink-3)" />
          </motion.button>
        )}
      </motion.div>
      <Inbox open={inbox} onClose={() => setInbox(false)} />
      <Profile open={profile} onClose={() => setProfile(false)} />
    </div>
  );
}
