// Sonido suave (WebAudio sintetizado), vibración y confeti. Sin archivos de audio.
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';

let ctx: AudioContext | null = null;
export const prefs = {
  get sound() { return localStorage.getItem('el.sound') !== '0'; },
  set sound(v: boolean) { localStorage.setItem('el.sound', v ? '1' : '0'); },
  get haptics() { return localStorage.getItem('el.haptics') !== '0'; },
  set haptics(v: boolean) { localStorage.setItem('el.haptics', v ? '1' : '0'); },
};
function audio() {
  if (!prefs.sound) return null;
  if (!ctx) { try { ctx = new (window.AudioContext || (window as any).webkitAudioContext)(); } catch { return null; } }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}
function noiseBuffer(c: AudioContext, secs: number) {
  const b = c.createBuffer(1, Math.floor(c.sampleRate * secs), c.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}
function tone(c: AudioContext, freq: number, start: number, dur: number, vol = 0.08, type: OscillatorType = 'sine') {
  const o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, start);
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(vol, start + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  o.connect(g).connect(c.destination); o.start(start); o.stop(start + dur + 0.05);
}
export const sfx = {
  // papel que se desliza
  turn(dir: 'next' | 'prev' = 'next') {
    const c = audio(); if (!c) return;
    const t = c.currentTime;
    const src = c.createBufferSource(); src.buffer = noiseBuffer(c, 0.7);
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 0.9;
    const from = dir === 'next' ? 1800 : 3200, to = dir === 'next' ? 3400 : 1500;
    bp.frequency.setValueAtTime(from, t); bp.frequency.exponentialRampToValueAtTime(to, t + 0.42);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.1, t + 0.09); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    src.connect(bp).connect(g).connect(c.destination); src.start(t); src.stop(t + 0.6);
    tone(c, 196, t + 0.28, 0.12, 0.025, 'triangle');
  },
  pop() { const c = audio(); if (!c) return; const t = c.currentTime; tone(c, 520, t, 0.1, 0.07); tone(c, 780, t + 0.05, 0.12, 0.05); },
  vote() { const c = audio(); if (!c) return; const t = c.currentTime; tone(c, 660, t, 0.14, 0.06, 'triangle'); },
  unvote() { const c = audio(); if (!c) return; const t = c.currentTime; tone(c, 440, t, 0.12, 0.05, 'triangle'); },
  chime() { const c = audio(); if (!c) return; const t = c.currentTime; [784, 988, 1175, 1568].forEach((f, i) => tone(c, f, t + i * 0.09, 0.5, 0.06)); },
  join() { const c = audio(); if (!c) return; const t = c.currentTime; tone(c, 587, t, 0.2, 0.06); tone(c, 880, t + 0.1, 0.35, 0.06); },
  heart() { const c = audio(); if (!c) return; const t = c.currentTime; tone(c, 700, t, 0.09, 0.05); tone(c, 940, t + 0.07, 0.16, 0.045); },
  tick() { const c = audio(); if (!c) return; tone(c, 900, c.currentTime, 0.05, 0.03, 'triangle'); },
};

export function haptic(kind: 'light' | 'medium' | 'success' | 'select' = 'light') {
  if (!prefs.haptics) return;
  if (Capacitor.isNativePlatform()) {
    try {
      if (kind === 'success') Haptics.notification({ type: NotificationType.Success });
      else if (kind === 'select') Haptics.selectionChanged();
      else Haptics.impact({ style: kind === 'medium' ? ImpactStyle.Medium : ImpactStyle.Light });
    } catch {}
  } else if (navigator.vibrate) navigator.vibrate(kind === 'success' ? [12, 40, 18] : kind === 'medium' ? 18 : 8);
}

// ── confeti pastel con corazones
interface P { x: number; y: number; vx: number; vy: number; r: number; rot: number; vr: number; c: string; shape: number; life: number }
export function confetti(opts: { x?: number; y?: number; count?: number; power?: number; hearts?: boolean } = {}) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cv = document.createElement('canvas');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = innerWidth * dpr; cv.height = innerHeight * dpr;
  Object.assign(cv.style, { position: 'fixed', inset: '0', width: '100vw', height: '100vh', pointerEvents: 'none', zIndex: '120' });
  document.body.appendChild(cv);
  const g = cv.getContext('2d')!; g.scale(dpr, dpr);
  const colors = ['#ff7da8', '#ffcb57', '#6fb7ff', '#4fd6b0', '#b091ff', '#ff9f7a', '#ffffff'];
  const n = opts.count ?? 90, pw = opts.power ?? 1;
  const ox = opts.x ?? innerWidth / 2, oy = opts.y ?? innerHeight * 0.55;
  const ps: P[] = Array.from({ length: n }, () => {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.15, s = (6 + Math.random() * 10) * pw;
    return { x: ox, y: oy, vx: Math.cos(a) * s, vy: Math.sin(a) * s, r: 4 + Math.random() * 6, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, c: colors[(Math.random() * colors.length) | 0], shape: opts.hearts !== false && Math.random() < 0.28 ? 2 : Math.random() < 0.5 ? 0 : 1, life: 1 };
  });
  let last = performance.now();
  const heart = (r: number) => { g.beginPath(); g.moveTo(0, r * 0.35); g.bezierCurveTo(-r * 1.3, -r * 0.5, -r * 0.5, -r * 1.2, 0, -r * 0.45); g.bezierCurveTo(r * 0.5, -r * 1.2, r * 1.3, -r * 0.5, 0, r * 0.35); g.fill(); };
  (function frame(now: number) {
    const dt = Math.min(2, (now - last) / 16.67); last = now;
    g.clearRect(0, 0, innerWidth, innerHeight);
    let alive = 0;
    for (const p of ps) {
      p.vy += 0.32 * dt; p.vx *= 0.992; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt; p.life -= 0.0075 * dt;
      if (p.life <= 0 || p.y > innerHeight + 30) continue;
      alive++;
      g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.globalAlpha = Math.min(1, p.life * 2.2); g.fillStyle = p.c;
      if (p.shape === 0) g.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); else if (p.shape === 1) { g.beginPath(); g.arc(0, 0, p.r / 2.2, 0, 7); g.fill(); } else heart(p.r * 0.8);
      g.restore();
    }
    if (alive) requestAnimationFrame(frame); else cv.remove();
  })(last);
}
