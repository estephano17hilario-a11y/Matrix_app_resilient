import { motion } from 'framer-motion';
import { BellRing, CircleHelp, LogOut, Minus, MonitorSmartphone, Plus, Sparkles, Volume2 } from 'lucide-react';
import { ReactNode, useEffect, useState } from 'react';
import { Avatar } from '../components/Avatar';
import { Field, Segmented, Sheet, Toggle, resetTips } from '../components/ui';
import { api, AVATARS, TONES, User } from '../lib/api';
import { haptic, prefs, sfx } from '../lib/fx';
import { askOverlay, ensureNotifPermission, getReminder, isNative, notifPermission, overlayGranted, platform, setReminder, applyReminders } from '../lib/native';
import { errMsg, logout, setTheme, syncNative, toast, updateUser, useStore } from '../lib/store';
import { pushLayer } from '../lib/nav';
import { TONE } from '../lib/util';

function Row({ icon, title, sub, children }: { icon: ReactNode; title: string; sub?: string; children?: ReactNode }) {
  return (
    <div className="row" style={{ padding: '12px 0', gap: 14 }}>
      <span style={{ width: 40, height: 40, borderRadius: 14, background: 'var(--pink-soft)', color: 'var(--pink-ink)', display: 'grid', placeItems: 'center', flex: 'none' }}>{icon}</span>
      <div className="grow"><div className="t-head" style={{ fontSize: 17 }}>{title}</div>{sub && <div className="t-sub" style={{ fontSize: 13.5 }}>{sub}</div>}</div>
      {children}
    </div>
  );
}

export default function Profile({ open, onClose }: { open: boolean; onClose: () => void }) {
  const user = useStore((s) => s.user)!;
  const theme = useStore((s) => s.theme);
  const stats = useStore((s) => s.stats);
  const [name, setName] = useState(user.name);
  const [sound, setSound] = useState(prefs.sound);
  const [hap, setHap] = useState(prefs.haptics);
  const [rem, setRem] = useState(getReminder());
  const [ovl, setOvl] = useState(false);
  const [perm, setPerm] = useState(notifPermission());
  const goal = stats?.streak.goal ?? user.goal_pages ?? 10;

  useEffect(() => { if (open) { setName(user.name); overlayGranted().then(setOvl); setPerm(notifPermission()); } }, [open, user.name]);

  async function save(patch: Partial<User> & { goal_pages?: number }) {
    try {
      const r = await api<{ user: User }>('/api/me', { method: 'PATCH', body: patch });
      updateUser(r.user);
      if (patch.goal_pages !== undefined) syncNative();
    } catch (e) { toast('No se pudo guardar', { body: errMsg(e), icon: '😿' }); }
  }
  async function setReminderOn(on: boolean) {
    if (on && !(await ensureNotifPermission()) && isNative) { toast('Activa las notificaciones', { body: 'Hazlo desde los ajustes del teléfono', icon: '🔔' }); return; }
    const r = { ...rem, on }; setRem(r); setReminder(r); setPerm(notifPermission());
    applyReminders({ streak: stats?.streak.current || 0, todayDone: !!stats?.streak.todayDone });
    if (on) toast('Recordatorio activado', { body: `Te avisaremos a las ${r.time}`, icon: '⏰' });
  }

  return (
    <Sheet open={open} onClose={onClose} title="Tu perfil">
      <div className="stack" style={{ ['--gap' as any]: '18px' }}>
        <div className="card" style={{ textAlign: 'center' }}>
          <div style={{ display: 'flex', justifyContent: 'center' }}><motion.div key={user.avatar + user.color} initial={{ scale: 0.8, rotate: -6 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 14 }}><Avatar kind={user.avatar} tone={user.color} size={96} /></motion.div></div>
          <div className="t-sub" style={{ margin: '8px 0 12px' }}>@{user.handle} · {user.email}</div>
          <div className="hide-scroll" style={{ display: 'flex', gap: 8, overflowX: 'auto', justifyContent: 'safe center', padding: '4px 2px' }}>
            {AVATARS.map((a) => <button key={a} aria-label={a} aria-pressed={user.avatar === a} className="press" onClick={() => { sfx.pop(); save({ avatar: a }); }} style={{ padding: 4, borderRadius: 24, background: user.avatar === a ? 'var(--surface-3)' : 'transparent', flex: 'none' }}><Avatar kind={a} tone={user.color} size={46} /></button>)}
          </div>
          <div className="row" style={{ justifyContent: 'center', gap: 12, marginTop: 12 }}>
            {TONES.map((t) => <button key={t} aria-label={TONE[t].name} aria-pressed={user.color === t} onClick={() => { haptic('select'); save({ color: t }); }} style={{ width: 30, height: 30, borderRadius: 15, background: TONE[t].main, boxShadow: user.color === t ? `0 0 0 3px var(--surface), 0 0 0 5px ${TONE[t].main}` : 'none' }} />)}
          </div>
          <div style={{ marginTop: 16, textAlign: 'left' }}><Field label="Nombre" value={name} maxLength={30} onChange={(e) => setName(e.target.value)} onBlur={() => name.trim() && name !== user.name && save({ name })} /></div>
        </div>

        <div className="card">
          <Row icon={<Sparkles size={20} />} title="Meta diaria" sub="Páginas para mantener tu racha">
            <div className="row" style={{ gap: 8 }}>
              <button className="icon-btn" style={{ width: 38, height: 38 }} aria-label="Menos" onClick={() => save({ goal_pages: Math.max(1, goal - 1) })}><Minus size={18} /></button>
              <span className="display tnum" style={{ fontSize: 22, minWidth: 28, textAlign: 'center' }}>{goal}</span>
              <button className="icon-btn" style={{ width: 38, height: 38 }} aria-label="Más" onClick={() => save({ goal_pages: Math.min(200, goal + 1) })}><Plus size={18} /></button>
            </div>
          </Row>
          <div className="divider" style={{ margin: 0 }} />
          <div style={{ padding: '12px 0' }}>
            <div className="t-head" style={{ fontSize: 17, marginBottom: 10 }}>Apariencia</div>
            <Segmented value={theme} onChange={setTheme} options={[{ value: 'auto', label: 'Auto' }, { value: 'light', label: 'Día' }, { value: 'dark', label: 'Noche' }]} />
          </div>
          <div className="divider" style={{ margin: 0 }} />
          <Row icon={<Volume2 size={20} />} title="Sonidos suaves" sub="Papel, notitas y campanitas"><Toggle label="Sonidos" on={sound} onChange={(v) => { prefs.sound = v; setSound(v); if (v) sfx.pop(); }} /></Row>
          <Row icon={<MonitorSmartphone size={20} />} title="Vibración" sub="Al pasar página y votar"><Toggle label="Vibración" on={hap} onChange={(v) => { prefs.haptics = v; setHap(v); }} /></Row>
        </div>

        <div className="card">
          <Row icon={<BellRing size={20} />} title="Recordatorio diario" sub={isNative ? 'Una notificación nativa a tu hora' : perm === 'denied' ? 'Bloqueadas en el navegador' : 'Disponible en la app del teléfono'}>
            <Toggle label="Recordatorio diario" on={rem.on} onChange={setReminderOn} />
          </Row>
          {rem.on && <div style={{ padding: '0 0 10px 54px' }}><input type="time" className="input" style={{ height: 46, width: 150 }} value={rem.time} onChange={(e) => { const r = { ...rem, time: e.target.value || '21:00' }; setRem(r); setReminder(r); applyReminders({ streak: stats?.streak.current || 0, todayDone: !!stats?.streak.todayDone }); }} aria-label="Hora del recordatorio" /></div>}
          {platform === 'android' && (<>
            <div className="divider" style={{ margin: 0 }} />
            <Row icon={<MonitorSmartphone size={20} />} title="Avisos sobre otras apps" sub={ovl ? 'Activado: verás una burbuja cuando un amigo te invite a leer' : 'Una burbuja discreta cuando te llamen a leer'}>
              {!ovl && <button className="btn btn-soft btn-sm" onClick={async () => { await askOverlay(); setTimeout(() => overlayGranted().then(setOvl), 800); }}>Permitir</button>}
            </Row>
          </>)}
        </div>

        <div className="card">
          <Row icon={<CircleHelp size={20} />} title="Practicar pasar página" sub="Un ensayo con un compañero de práctica"><button className="btn btn-soft btn-sm" onClick={() => { onClose(); setTimeout(() => pushLayer({ type: 'practice' }), 250); }}>Probar</button></Row>
          <Row icon={<Sparkles size={20} />} title="Ver el tutorial otra vez"><button className="btn btn-soft btn-sm" onClick={() => { localStorage.removeItem('el.onboarded'); resetTips(); location.reload(); }}>Ver</button></Row>
        </div>

        <button className="btn btn-danger btn-block" onClick={() => { onClose(); logout(); }}><LogOut size={20} /> Cerrar sesión</button>
        <p className="t-cap" style={{ textAlign: 'center' }}>Entrelíneas · hecho para leer de a dos 💗</p>
      </div>
    </Sheet>
  );
}
