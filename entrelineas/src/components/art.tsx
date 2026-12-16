import { motion } from 'framer-motion';
import { BookMarked, BookOpen, Clock, Copy, Crown, Flame as FlameIcon, Gift, Heart, Library, Moon, Share2, Sparkles, Star, Sunrise, Trophy, Users } from 'lucide-react';
import { ReactNode, useId } from 'react';
import { Avatar } from './Avatar';
import type { AvatarKind, Tone } from '../lib/api';

// ───────── mascota de la racha
export function Flame({ size = 120, lit = true, level = 1, className }: { size?: number; lit?: boolean; level?: number; className?: string }) {
  const id = useId().replace(/:/g, '');
  const big = level >= 7, huge = level >= 30;
  return (
    <svg viewBox="0 0 120 150" width={size} height={size * 1.25} className={className} style={{ overflow: 'visible' }} aria-hidden>
      <defs>
        <linearGradient id={`o${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={lit ? '#ff9a5c' : '#c9c3e0'} /><stop offset="1" stopColor={lit ? '#ff4f87' : '#a79fcb'} />
        </linearGradient>
        <linearGradient id={`i${id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={lit ? '#ffe27a' : '#ddd8ee'} /><stop offset="1" stopColor={lit ? '#ffb347' : '#c9c3e0'} /></linearGradient>
      </defs>
      <g style={{ transformOrigin: '60px 130px', animation: lit ? 'flame 2.4s ease-in-out infinite' : 'none' }}>
        <ellipse cx="60" cy="140" rx="30" ry="5" fill="#2a2347" opacity=".1" />
        <path d="M60 6C62 30 94 44 94 84c0 26-16 48-34 48S26 110 26 84c0-22 12-30 19-46 5 14 11 12 13 2 1-10 0-22 2-34Z" fill={`url(#o${id})`} />
        <path d="M60 72c3 12 19 20 19 34 0 12-8 20-19 20s-19-8-19-20c0-14 16-22 19-34Z" fill={`url(#i${id})`} />
        {lit ? (<>
          <g fill="#2a2347"><ellipse cx="49" cy="100" rx="3.4" ry="4.2" /><ellipse cx="71" cy="100" rx="3.4" ry="4.2" /></g>
          <g fill="#fff"><circle cx="50.2" cy="98.6" r="1.2" /><circle cx="72.2" cy="98.6" r="1.2" /></g>
          <path d="M54 108q6 6 12 0" stroke="#2a2347" strokeWidth="2.4" fill="none" strokeLinecap="round" />
          <g fill="#ff4f87" opacity=".45"><ellipse cx="41" cy="108" rx="4.5" ry="3" /><ellipse cx="79" cy="108" rx="4.5" ry="3" /></g>
        </>) : (<>
          <path d="M44 100q5 4 10 0M66 100q5 4 10 0" stroke="#5c5580" strokeWidth="2.6" fill="none" strokeLinecap="round" />
          <ellipse cx="60" cy="110" rx="3" ry="2.4" fill="#5c5580" />
          <text x="86" y="62" fontFamily="Fredoka" fontWeight="700" fontSize="16" fill="#a79fcb">z</text><text x="96" y="46" fontFamily="Fredoka" fontWeight="700" fontSize="12" fill="#a79fcb">z</text>
        </>)}
      </g>
      {lit && big && (<g fill="#ffd36b"><path d="M16 40l3 8 8 3-8 3-3 8-3-8-8-3 8-3z" style={{ animation: 'bob 2.2s ease-in-out infinite' }} /><path d="M104 24l2.4 6 6 2.4-6 2.4-2.4 6-2.4-6-6-2.4 6-2.4z" style={{ animation: 'bob 2.8s ease-in-out infinite' }} /></g>)}
      {lit && huge && <path d="M42 20l6 8 12-14 12 14 6-8 2 16H40z" fill="#ffd36b" stroke="#fff" strokeWidth="3" strokeLinejoin="round" transform="translate(0 -12)" />}
    </svg>
  );
}

// ───────── trofeos
export interface AchInfo { icon: ReactNode; tone: Tone; hint: string }
const ic = (I: any) => <I size={26} strokeWidth={2.4} />;
export const ACH: Record<string, AchInfo> = {
  first_book: { icon: ic(BookMarked), tone: 'mantequilla', hint: 'Sube tu primer libro en PDF' },
  first_page: { icon: ic(BookOpen), tone: 'cielo', hint: 'Lee tu primera página' },
  first_room: { icon: ic(Users), tone: 'rosa', hint: 'Crea o únete a una sala' },
  first_together: { icon: ic(Heart), tone: 'rosa', hint: 'Pasen una página juntos' },
  streak_3: { icon: ic(FlameIcon), tone: 'durazno', hint: 'Lee 3 días seguidos' },
  streak_7: { icon: ic(FlameIcon), tone: 'durazno', hint: 'Una semana sin faltar' },
  streak_14: { icon: ic(FlameIcon), tone: 'rosa', hint: 'Dos semanas seguidas' },
  streak_30: { icon: ic(Crown), tone: 'mantequilla', hint: '30 días seguidos' },
  streak_100: { icon: ic(Crown), tone: 'lila', hint: 'Cien días de lectura' },
  pages_100: { icon: ic(BookOpen), tone: 'menta', hint: 'Lee 100 páginas' },
  pages_500: { icon: ic(BookOpen), tone: 'cielo', hint: 'Lee 500 páginas' },
  pages_1000: { icon: ic(Trophy), tone: 'mantequilla', hint: 'Lee 1.000 páginas' },
  finish_book: { icon: ic(Star), tone: 'mantequilla', hint: 'Termina un libro' },
  finish_3: { icon: ic(Library), tone: 'lila', hint: 'Termina tres libros' },
  night_owl: { icon: ic(Moon), tone: 'lila', hint: 'Lee pasada la medianoche' },
  early_bird: { icon: ic(Sunrise), tone: 'durazno', hint: 'Lee antes de las 7 am' },
  together_hour: { icon: ic(Clock), tone: 'rosa', hint: 'Una hora leyendo juntos' },
  gift_given: { icon: ic(Gift), tone: 'rosa', hint: 'Regala un libro' },
  lend_given: { icon: ic(Share2), tone: 'cielo', hint: 'Presta un libro' },
  copy_given: { icon: ic(Copy), tone: 'menta', hint: 'Comparte una copia' },
  library_10: { icon: ic(Library), tone: 'menta', hint: 'Ten 10 libros en tu biblioteca' },
};
const MEDAL: Record<Tone, [string, string, string]> = {
  rosa: ['#ffa3c3', '#ef4880', '#fff0f6'], cielo: ['#9bd0ff', '#4b8df0', '#eef7ff'], menta: ['#7be8c8', '#1fb18a', '#effffa'],
  mantequilla: ['#ffe08a', '#f2a900', '#fffbea'], lila: ['#c9b3ff', '#7f5be8', '#f6f1ff'], durazno: ['#ffb99c', '#f0683a', '#fff3ed'],
};
export function Medal({ k, unlocked = true, size = 84, pop = false }: { k: string; unlocked?: boolean; size?: number; pop?: boolean }) {
  const a = ACH[k] || { icon: ic(Sparkles), tone: 'rosa' as Tone, hint: '' };
  const [c1, c2, c3] = MEDAL[a.tone];
  const id = useId().replace(/:/g, '');
  return (
    <motion.div initial={pop ? { scale: 0, rotate: -40 } : false} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 14 }} style={{ width: size, height: size * 1.12, position: 'relative', flex: 'none' }}>
      <svg viewBox="0 0 100 112" width={size} height={size * 1.12} style={{ display: 'block', filter: unlocked ? 'drop-shadow(0 8px 10px rgba(80,60,160,.22))' : 'none' }}>
        <defs><linearGradient id={`m${id}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={unlocked ? c1 : '#d9d5ec'} /><stop offset="1" stopColor={unlocked ? c2 : '#b7b1d6'} /></linearGradient></defs>
        <path d="M30 70 18 108l18-8 8 12 8-34Z" fill={unlocked ? c2 : '#b7b1d6'} opacity=".85" /><path d="M70 70 82 108l-18-8-8 12-8-34Z" fill={unlocked ? c1 : '#c9c4e2'} />
        <circle cx="50" cy="44" r="40" fill={`url(#m${id})`} /><circle cx="50" cy="44" r="32.5" fill={unlocked ? c3 : '#efecf8'} opacity={unlocked ? 0.96 : 1} />
        <circle cx="50" cy="44" r="40" fill="none" stroke="#fff" strokeOpacity=".6" strokeWidth="2.4" />
        <path d="M24 30a30 30 0 0 1 22-15" stroke="#fff" strokeWidth="4" strokeLinecap="round" fill="none" opacity={unlocked ? 0.85 : 0.5} />
      </svg>
      <div style={{ position: 'absolute', top: size * 0.17, left: 0, right: 0, height: size * 0.5, display: 'grid', placeItems: 'center', color: unlocked ? c2 : '#a39dc4' }}>{a.icon}</div>
    </motion.div>
  );
}

// ───────── ilustraciones
export function HeroReaders({ a = 'gato', b = 'conejo', ta = 'rosa', tb = 'cielo', size = 300 }: { a?: AvatarKind; b?: AvatarKind; ta?: Tone; tb?: Tone; size?: number }) {
  const s = size / 300;
  return (
    <div style={{ position: 'relative', width: size, height: size * 0.82, margin: '0 auto' }} aria-hidden>
      <div style={{ position: 'absolute', left: '50%', top: '14%', width: size * 0.9, height: size * 0.62, transform: 'translateX(-50%)', borderRadius: '50%', background: 'radial-gradient(closest-side, color-mix(in oklab, var(--butter) 55%, transparent), transparent)', filter: 'blur(6px)' }} />
      <motion.div style={{ position: 'absolute', left: 14 * s, top: 28 * s }} animate={{ y: [0, -6, 0], rotate: [-4, -1, -4] }} transition={{ repeat: Infinity, duration: 4.4, ease: 'easeInOut' }}><Avatar kind={a} tone={ta} size={112 * s} /></motion.div>
      <motion.div style={{ position: 'absolute', right: 14 * s, top: 28 * s }} animate={{ y: [0, -6, 0], rotate: [4, 1, 4] }} transition={{ repeat: Infinity, duration: 4.4, ease: 'easeInOut', delay: 0.6 }}><Avatar kind={b} tone={tb} size={112 * s} /></motion.div>
      <svg viewBox="0 0 300 120" width={size} style={{ position: 'absolute', left: 0, bottom: 0 }}>
        <ellipse cx="150" cy="104" rx="120" ry="9" fill="#2a2347" opacity=".1" />
        <path d="M150 38C120 20 62 18 22 34v66c40-14 98-12 128 6Z" fill="var(--surface)" stroke="var(--line)" strokeWidth="2" />
        <path d="M150 38c30-18 88-20 128-4v66c-40-14-98-12-128 6Z" fill="var(--surface-2)" stroke="var(--line)" strokeWidth="2" />
        <path d="M150 38v68" stroke="var(--line)" strokeWidth="3" />
        <g stroke="var(--pink-soft)" strokeWidth="4" strokeLinecap="round" fill="none"><path d="M42 54c24-6 56-4 90 8M42 72c24-6 56-4 90 8M168 62c34-12 66-14 90-8M168 80c34-12 66-14 90-8" /></g>
        <path d="M150 18c-6-12-26-12-26 3 0 12 15 20 26 30 11-10 26-18 26-30 0-15-20-15-26-3Z" fill="var(--pink)" transform="translate(0 -8) scale(.9) translate(16 2)" />
      </svg>
      {[['12%', '4%', 0], ['82%', '2%', 1.1], ['46%', '-2%', 0.5]].map(([l, t, d], i) => (
        <motion.span key={i} style={{ position: 'absolute', left: l as string, top: t as string, color: 'var(--pink)', fontSize: 18 * s }} animate={{ y: [0, -14, 0], opacity: [0.3, 1, 0.3] }} transition={{ repeat: Infinity, duration: 3.2, delay: d as number }}>
          <Heart size={16 * s} fill="currentColor" strokeWidth={0} />
        </motion.span>
      ))}
    </div>
  );
}
export const ShelfArt = () => (
  <svg viewBox="0 0 200 140" width="190" aria-hidden>
    <ellipse cx="100" cy="128" rx="82" ry="8" fill="#2a2347" opacity=".08" />
    <rect x="36" y="82" width="128" height="30" rx="8" fill="#9a78ff" /><rect x="36" y="98" width="128" height="4" fill="#fff" opacity=".35" />
    <rect x="48" y="52" width="108" height="30" rx="8" fill="#ff7da8" /><rect x="48" y="68" width="108" height="4" fill="#fff" opacity=".4" />
    <rect x="30" y="22" width="112" height="30" rx="8" fill="#6fb7ff" transform="rotate(-4 86 37)" /><rect x="40" y="36" width="92" height="4" fill="#fff" opacity=".4" transform="rotate(-4 86 37)" />
    <path d="M150 26c-4-9-18-9-18 2 0 8 10 13 18 20 8-7 18-12 18-20 0-11-14-11-18-2Z" fill="#ffcb57" stroke="#fff" strokeWidth="3" />
  </svg>
);
export const RoomArt = () => (
  <svg viewBox="0 0 200 140" width="190" aria-hidden>
    <ellipse cx="100" cy="128" rx="82" ry="8" fill="#2a2347" opacity=".08" />
    <rect x="22" y="26" width="104" height="62" rx="26" fill="#ffe0ec" /><path d="M48 88l-6 20 24-18Z" fill="#ffe0ec" />
    <rect x="80" y="48" width="98" height="62" rx="26" fill="#dcedff" /><path d="M150 110l8 18-26-20Z" fill="#dcedff" />
    <path d="M74 62c-3-7-14-7-14 2 0 6 8 10 14 15 6-5 14-9 14-15 0-9-11-9-14-2Z" fill="#ef4880" />
    <g stroke="#4b8df0" strokeWidth="5" strokeLinecap="round"><path d="M104 70h54M104 86h38" /></g>
  </svg>
);
export const LetterArt = () => (
  <svg viewBox="0 0 200 130" width="170" aria-hidden>
    <ellipse cx="100" cy="118" rx="70" ry="7" fill="#2a2347" opacity=".08" />
    <rect x="30" y="30" width="140" height="82" rx="16" fill="#fff" stroke="#e8e2fb" strokeWidth="3" /><path d="M34 40l66 44 66-44" stroke="#e8e2fb" strokeWidth="3" fill="none" strokeLinejoin="round" />
    <path d="M100 98c-5-9-20-9-20 2 0 8 11 13 20 21 9-8 20-13 20-21 0-11-15-11-20-2Z" fill="#ef4880" transform="translate(0 -30) scale(.7) translate(43 28)" />
  </svg>
);
