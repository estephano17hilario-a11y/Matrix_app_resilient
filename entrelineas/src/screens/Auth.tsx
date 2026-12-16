import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Eye, EyeOff } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { Avatar } from '../components/Avatar';
import { HeroReaders } from '../components/art';
import { Field, Spinner, spring } from '../components/ui';
import { api, AVATARS, AvatarKind, Tone, TONES, User } from '../lib/api';
import { haptic, sfx } from '../lib/fx';
import { errMsg, startSession } from '../lib/store';
import { cx, TONE } from '../lib/util';

type Mode = 'welcome' | 'login' | 'reg1' | 'reg2';
const slide = {
  enter: (d: number) => ({ x: d * 48, opacity: 0, scale: 0.985 }),
  center: { x: 0, opacity: 1, scale: 1 },
  exit: (d: number) => ({ x: d * -48, opacity: 0, scale: 0.985 }),
};

export default function Auth() {
  const [mode, setMode] = useState<Mode>('welcome');
  const [dir, setDir] = useState(1);
  const go = (m: Mode, d = 1) => { setDir(d); setMode(m); haptic('select'); };

  const [avatar, setAvatar] = useState<AvatarKind>('gato');
  const [tone, setTone] = useState<Tone>('rosa');
  const [name, setName] = useState('');
  const [handle, setHandle] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<Record<string, string>>({});

  const handleOk = /^[a-z0-9_]{3,20}$/.test(handle);
  const next1 = () => {
    const e: Record<string, string> = {};
    if (!name.trim()) e.name = 'Dinos cómo te llamas 💗';
    if (!handleOk) e.handle = 'Usa 3 a 20 letras minúsculas, números o _';
    setErr(e);
    if (!Object.keys(e).length) go('reg2');
    else haptic('medium');
  };
  async function submit(e: FormEvent, kind: 'login' | 'register') {
    e.preventDefault();
    const er: Record<string, string> = {};
    if (!/^\S+@\S+\.\S+$/.test(email) && kind === 'register') er.email = 'Ese correo no parece correcto';
    if (kind === 'login' && !email.trim()) er.email = 'Escribe tu correo o usuario';
    if (password.length < 6) er.password = 'Al menos 6 caracteres';
    setErr(er);
    if (Object.keys(er).length) { haptic('medium'); return; }
    setBusy(true);
    try {
      const r = kind === 'login'
        ? await api<{ token: string; user: User }>('/api/auth/login', { body: { email, password } })
        : await api<{ token: string; user: User }>('/api/auth/register', { body: { email, password, name, handle, avatar, color: tone } });
      sfx.chime(); haptic('success');
      if (kind === 'register') localStorage.removeItem('el.onboarded');
      startSession(r.token, r.user);
    } catch (x) {
      setErr({ form: errMsg(x) }); haptic('medium');
    } finally { setBusy(false); }
  }

  return (
    <div className="screen" style={{ display: 'grid', placeItems: 'center', padding: 'calc(var(--sat) + 20px) 22px calc(var(--sab) + 24px)' }}>
      <div style={{ width: '100%', maxWidth: 440 }}>
        <AnimatePresence mode="wait" custom={dir} initial={false}>
          <motion.div key={mode} custom={dir} variants={slide} initial="enter" animate="center" exit="exit" transition={{ ...spring, stiffness: 340 }}>
            {mode === 'welcome' && (
              <div style={{ textAlign: 'center' }}>
                <motion.div initial={{ opacity: 0, y: 24, scale: 0.92 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ ...spring, delay: 0.05 }}><HeroReaders size={Math.min(330, innerWidth - 60)} /></motion.div>
                <motion.h1 className="t-large" style={{ fontSize: 44, marginTop: 14 }} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.18, ...spring }}>
                  Entre<span style={{ color: 'var(--pink)' }}>líneas</span>
                </motion.h1>
                <motion.p className="muted" style={{ fontSize: 18, fontWeight: 700, margin: '10px auto 30px', maxWidth: 330 }} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.26, ...spring }}>
                  El mismo libro, la misma página, al mismo tiempo. Leer juntos, aunque estén lejos.
                </motion.p>
                <motion.div className="stack" style={{ ['--gap' as any]: '10px' }} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.34, ...spring }}>
                  <button className="btn btn-primary btn-block" onClick={() => go('reg1')} style={{ minHeight: 58 }}>Crear mi cuenta</button>
                  <button className="btn btn-ghost btn-block" onClick={() => go('login')}>Ya tengo cuenta</button>
                </motion.div>
              </div>
            )}

            {mode === 'login' && (
              <form onSubmit={(e) => submit(e, 'login')} className="stack" style={{ ['--gap' as any]: '16px' }} noValidate>
                <button type="button" className="icon-btn" aria-label="Volver" onClick={() => go('welcome', -1)}><ArrowLeft size={22} /></button>
                <div><h1 className="t-large">Qué bueno verte de nuevo</h1><p className="muted" style={{ marginTop: 6, fontWeight: 700 }}>Tu libro sigue donde lo dejaron 📖</p></div>
                <Field label="Correo o @usuario" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" autoCapitalize="none" error={err.email} placeholder="tu@correo.com" />
                <div style={{ position: 'relative' }}>
                  <Field label="Contraseña" type={show ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" error={err.password} placeholder="••••••" />
                  <button type="button" className="icon-btn flat" aria-label={show ? 'Ocultar contraseña' : 'Mostrar contraseña'} onClick={() => setShow((s) => !s)} style={{ position: 'absolute', right: 6, top: 28 }}>{show ? <EyeOff size={20} /> : <Eye size={20} />}</button>
                </div>
                {err.form && <div className="field-err" role="alert" style={{ marginLeft: 0, fontSize: 15 }}>{err.form}</div>}
                <button className="btn btn-primary btn-block" disabled={busy} style={{ minHeight: 58 }}>{busy ? <Spinner /> : 'Entrar'}</button>
                <button type="button" className="btn btn-ghost btn-block" onClick={() => go('reg1')}>Soy nuevo, quiero crear cuenta</button>
              </form>
            )}

            {mode === 'reg1' && (
              <div className="stack" style={{ ['--gap' as any]: '16px' }}>
                <div className="row" style={{ justifyContent: 'space-between' }}>
                  <button type="button" className="icon-btn" aria-label="Volver" onClick={() => go('welcome', -1)}><ArrowLeft size={22} /></button>
                  <span className="chip">Paso 1 de 2</span>
                </div>
                <div><h1 className="t-large">¿Quién va a leer?</h1><p className="muted" style={{ marginTop: 6, fontWeight: 700 }}>Elige tu personaje, así te verán tus amigos y besties.</p></div>
                <div style={{ display: 'flex', justifyContent: 'center', margin: '4px 0' }}>
                  <motion.div key={avatar + tone} initial={{ scale: 0.7, rotate: -8 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 400, damping: 14 }}><Avatar kind={avatar} tone={tone} size={116} /></motion.div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10 }}>
                  {AVATARS.map((a) => (
                    <button key={a} type="button" aria-label={a} aria-pressed={avatar === a} className="press" onClick={() => { setAvatar(a); sfx.pop(); haptic('select'); }}
                      style={{ display: 'grid', placeItems: 'center', padding: 6, borderRadius: 24, background: avatar === a ? 'var(--surface)' : 'transparent', boxShadow: avatar === a ? 'var(--shadow-m)' : 'none', transform: avatar === a ? 'translateY(-2px)' : undefined }}>
                      <Avatar kind={a} tone={tone} size={56} />
                    </button>
                  ))}
                </div>
                <div className="row" style={{ justifyContent: 'center', gap: 12 }} role="group" aria-label="Color">
                  {TONES.map((t) => (
                    <button key={t} type="button" aria-label={TONE[t].name} aria-pressed={tone === t} onClick={() => { setTone(t); haptic('select'); }}
                      style={{ width: 34, height: 34, borderRadius: 17, background: TONE[t].main, boxShadow: tone === t ? `0 0 0 3px var(--bg), 0 0 0 5.5px ${TONE[t].main}` : 'none', transition: 'box-shadow .25s, transform .3s var(--ease-pop)', transform: tone === t ? 'scale(1.12)' : 'scale(1)' }} />
                  ))}
                </div>
                <Field label="Tu nombre" value={name} onChange={(e) => setName(e.target.value)} maxLength={30} autoComplete="given-name" error={err.name} placeholder="Ana" />
                <Field label="Tu @usuario (para que te encuentren)" value={handle} onChange={(e) => setHandle(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))} maxLength={20} autoCapitalize="none" error={err.handle} placeholder="ana_lee" />
                <button className="btn btn-primary btn-block" style={{ minHeight: 58 }} onClick={next1}>Siguiente <ArrowRight size={20} /></button>
              </div>
            )}

            {mode === 'reg2' && (
              <form onSubmit={(e) => submit(e, 'register')} className="stack" style={{ ['--gap' as any]: '16px' }} noValidate>
                <div className="row" style={{ justifyContent: 'space-between' }}>
                  <button type="button" className="icon-btn" aria-label="Volver" onClick={() => go('reg1', -1)}><ArrowLeft size={22} /></button>
                  <span className="chip">Paso 2 de 2</span>
                </div>
                <div className="row" style={{ gap: 14 }}>
                  <Avatar kind={avatar} tone={tone} size={64} />
                  <div><h1 className="t-large" style={{ fontSize: 28 }}>Hola, {name.trim().split(' ')[0]}</h1><p className="muted" style={{ fontWeight: 700 }}>@{handle}</p></div>
                </div>
                <Field label="Correo" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" autoCapitalize="none" error={err.email} placeholder="tu@correo.com" />
                <div style={{ position: 'relative' }}>
                  <Field label="Contraseña" type={show ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" error={err.password} placeholder="Mínimo 6 caracteres" />
                  <button type="button" className="icon-btn flat" aria-label={show ? 'Ocultar contraseña' : 'Mostrar contraseña'} onClick={() => setShow((s) => !s)} style={{ position: 'absolute', right: 6, top: 28 }}>{show ? <EyeOff size={20} /> : <Eye size={20} />}</button>
                </div>
                {err.form && <div className="field-err" role="alert" style={{ marginLeft: 0, fontSize: 15 }}>{err.form}</div>}
                <button className={cx('btn btn-primary btn-block')} disabled={busy} style={{ minHeight: 58 }}>{busy ? <Spinner /> : 'Empezar a leer'}</button>
                <p className="t-cap" style={{ textAlign: 'center' }}>Tus libros y tu progreso se guardan en tu cuenta.</p>
              </form>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
