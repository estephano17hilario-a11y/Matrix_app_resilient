import { motion } from 'framer-motion';
import { Flame as FlameIcon, Heart, Trophy } from 'lucide-react';
import { useState } from 'react';
import { Avatar } from '../components/Avatar';
import { ACH, Flame, Medal } from '../components/art';
import { Donut, Heat, WeekBars } from '../components/charts';
import { Segmented, Tip, softSpring } from '../components/ui';
import { toast, useStore } from '../lib/store';
import { fmtDuration, fmtNum } from '../lib/util';

const list = { hidden: {}, show: { transition: { staggerChildren: 0.07 } } };
const item = { hidden: { opacity: 0, y: 18 }, show: { opacity: 1, y: 0, transition: softSpring } };

export default function Progress() {
  const stats = useStore((s) => s.stats);
  const rooms = useStore((s) => s.rooms);
  const [range, setRange] = useState<'7' | '30'>('7');
  if (!stats) return <div className="screen"><div className="container"><div className="skeleton" style={{ height: 240, borderRadius: 28 }} /></div></div>;
  const t = stats.totals;
  const pages = t.solo_pages + t.room_pages;
  const secs = t.solo_secs + t.room_secs;
  const unlocked = new Set(stats.achievements.map((a) => a.key));
  const keys = Object.keys(stats.catalog);
  const maxRoom = Math.max(1, ...stats.rooms.map((r) => r.pages));

  return (
    <div className="screen">
      <motion.div className="container wide" variants={list} initial="hidden" animate="show">
        <motion.header variants={item} className="screen-head"><div><h1 className="t-large">Progreso</h1><div className="t-sub">Lo que han leído, página a página</div></div></motion.header>
        <motion.div variants={item}><Tip id="progress" icon="🏆" title="Celebra cada página">Aquí verás tu racha, cuánto leíste solo y cuánto en sala, y los trofeos que vas desbloqueando.</Tip></motion.div>

        <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))', alignItems: 'start' }}>
          <div className="stack" style={{ ['--gap' as any]: '16px' }}>
            <motion.section variants={item} className="card row" style={{ gap: 8, background: 'linear-gradient(135deg, #fff3e8, var(--pink-soft))' }}>
              <div style={{ marginLeft: -4 }}><Flame size={84} lit={stats.streak.current > 0} level={stats.streak.current} /></div>
              <div className="grow">
                <div className="t-cap">Racha actual</div>
                <div className="display tnum" style={{ fontSize: 46, lineHeight: 1 }}>{stats.streak.current}<span className="t-head muted" style={{ marginLeft: 6 }}>{stats.streak.current === 1 ? 'día' : 'días'}</span></div>
                <div className="t-sub">Mejor racha: {stats.streak.best} {stats.streak.best === 1 ? 'día' : 'días'}</div>
              </div>
            </motion.section>

            <motion.section variants={item} className="card" aria-label="Resumen">
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', textAlign: 'center' }}>
                {[{ v: fmtNum(t.finished), l: t.finished === 1 ? 'libro terminado' : 'libros terminados' }, { v: fmtNum(pages), l: 'páginas leídas' }, { v: fmtDuration(secs), l: 'de lectura' }].map((x, i) => (
                  <div key={x.l} style={{ borderLeft: i ? '1px solid var(--line)' : 'none', padding: '4px 6px' }}><div className="display tnum" style={{ fontSize: 26, lineHeight: 1.1 }}>{x.v}</div><div className="t-cap" style={{ marginTop: 4 }}>{x.l}</div></div>
                ))}
              </div>
            </motion.section>

            <motion.section variants={item} className="card">
              <div className="row" style={{ justifyContent: 'space-between', marginBottom: 14 }}>
                <h2 className="t-title">Páginas por día</h2>
                <div style={{ width: 150 }}><Segmented value={range} onChange={setRange} options={[{ value: '7', label: '7 d' }, { value: '30', label: '30 d' }]} /></div>
              </div>
              <WeekBars daily={stats.daily} days={Number(range)} />
            </motion.section>
          </div>

          <div className="stack" style={{ ['--gap' as any]: '16px' }}>
            <motion.section variants={item} className="card">
              <h2 className="t-title" style={{ marginBottom: 16 }}>Solo y juntos</h2>
              <Donut solo={t.solo_secs} room={t.room_secs} />
              <div className="divider" />
              <p className="t-sub" style={{ fontSize: 15 }}><Heart size={16} color="var(--pink)" fill="var(--pink)" style={{ verticalAlign: '-2px' }} /> Han leído <b style={{ color: 'var(--ink)' }}>{fmtNum(t.room_pages)} {t.room_pages === 1 ? 'página' : 'páginas'}</b> en sala y <b style={{ color: 'var(--ink)' }}>{fmtNum(t.solo_pages)}</b> en solitario.</p>
            </motion.section>

            {stats.rooms.length > 0 && (
              <motion.section variants={item} className="card">
                <h2 className="t-title" style={{ marginBottom: 14 }}>Nuestras salas</h2>
                <div className="stack" style={{ ['--gap' as any]: '16px' }}>
                  {stats.rooms.map((r) => {
                    const room = rooms.find((x) => x.id === r.id);
                    return (
                      <div key={r.id}>
                        <div className="row" style={{ gap: 12 }}>
                          <div style={{ display: 'flex' }}>{room?.members.slice(0, 3).map((m, i) => <span key={m.id} style={{ marginLeft: i ? -12 : 0 }}><Avatar kind={m.avatar} tone={m.color} size={36} /></span>)}</div>
                          <div className="grow"><div className="t-head ellip" style={{ fontSize: 17 }}>{r.name}</div><div className="t-cap">{fmtNum(r.pages)} págs. juntos · {fmtDuration(r.seconds)}</div></div>
                        </div>
                        <div className="progress-track" style={{ marginTop: 8 }}><motion.div className="progress-fill" initial={{ width: 0 }} animate={{ width: `${(r.pages / maxRoom) * 100}%` }} transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }} /></div>
                      </div>
                    );
                  })}
                </div>
              </motion.section>
            )}

            <motion.section variants={item} className="card">
              <div className="row" style={{ justifyContent: 'space-between', marginBottom: 14 }}><h2 className="t-title">Constancia</h2><span className="chip"><FlameIcon size={14} /> 13 semanas</span></div>
              <Heat daily={stats.daily} />
            </motion.section>
          </div>
        </div>

        <motion.section variants={item} style={{ marginTop: 24 }}>
          <div className="row" style={{ justifyContent: 'space-between', margin: '0 4px 14px' }}>
            <h2 className="t-title row" style={{ gap: 8 }}><Trophy size={24} color="var(--butter)" /> Trofeos</h2>
            <span className="chip butter tnum">{unlocked.size} / {keys.length}</span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(104px, 1fr))', gap: 12 }}>
            {keys.map((k, i) => {
              const on = unlocked.has(k);
              return (
                <motion.button key={k} initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ ...softSpring, delay: 0.2 + i * 0.025 }} className="card-flat press" onClick={() => toast(stats.catalog[k], { body: on ? '¡Desbloqueado! 🎉' : ACH[k]?.hint, icon: on ? '🏆' : '🔒' })}
                  style={{ padding: '14px 8px 12px', textAlign: 'center', display: 'grid', justifyItems: 'center', gap: 8 }} aria-label={`${stats.catalog[k]}${on ? ', desbloqueado' : ', bloqueado'}`}>
                  <Medal k={k} unlocked={on} size={64} />
                  <span className="t-cap" style={{ color: on ? 'var(--ink)' : 'var(--ink-3)', lineHeight: 1.2, fontSize: 12.5 }}>{stats.catalog[k]}</span>
                </motion.button>
              );
            })}
          </div>
        </motion.section>
      </motion.div>
    </div>
  );
}
