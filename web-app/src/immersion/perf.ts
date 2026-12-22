import { isLiteDevice } from './immersionPrefs';

// ─────────────────────────────────────────────────────────────────────────────
// Frame-rate governor. The immersive layer must never cost the 60fps.
//
// The engine reports how long its frames actually take while something moves.
// If they run slow for a sustained stretch, the governor steps the visual
// quality down a tier (and remembers it for a few days):
//   0  full     – 3 star depths, motion blur in scene travel, live glass sheen
//   1  reduced  – 2 star depths, no blur, static sheen, half-rate tilt redraw
//   2  minimal  – 1 star depth, the sky ignores tilt (only the DOM layers move)
// Low battery (not charging, < 20%) forces at least tier 1: the world goes eco.
// ─────────────────────────────────────────────────────────────────────────────

export type PerfTier = 0 | 1 | 2;

const KEY = 'lux-perf-tier';

// What a phone can take is a property of the phone: the verdict is kept between
// launches, so a slow one starts light instead of stuttering until it is measured
// again. It expires, in case it was only busy (updating apps, hot, low battery).
const KEEP_MS = 5 * 24 * 60 * 60 * 1000;

const initial = (): PerfTier => {
  const floor: PerfTier = isLiteDevice ? 1 : 0;
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null') as { tier?: number; at?: number } | null;
    if (saved && (saved.tier === 1 || saved.tier === 2) && Date.now() - (saved.at || 0) < KEEP_MS) {
      return Math.max(floor, saved.tier) as PerfTier;
    }
  } catch { /* ignore */ }
  return floor;
};

// Changing tier restyles the page and re-seeds the sky. Done the moment frames got
// slow, it made the very stutter it was reacting to worse: it waits for a calm moment.
let emitQueued = false;
const emitWhenCalm = () => {
  if (emitQueued) return;
  emitQueued = true;
  const run = () => { emitQueued = false; emit(); };
  const ric = (window as any).requestIdleCallback as ((cb: () => void, o?: { timeout: number }) => number) | undefined;
  window.setTimeout(() => (ric ? ric(run, { timeout: 4000 }) : run()), 900);
};

let measured: PerfTier = initial();
let eco = false;
const listeners = new Set<() => void>();

export const getPerfTier = (): PerfTier => Math.max(measured, eco ? 1 : 0) as PerfTier;

export const subscribePerf = (l: () => void) => {
  listeners.add(l);
  return () => { listeners.delete(l); };
};

const emit = () => {
  document.documentElement.classList.toggle('lux-lite', getPerfTier() >= 1);
  listeners.forEach(l => l());
};

export const setEcoMode = (on: boolean) => {
  if (on === eco) return;
  eco = on;
  emit();
};

export const isEcoMode = () => eco;

let ema = 16.7;
let samples = 0;
let slowStreak = 0;

/** Called by the engine with the duration of each animated frame (ms). */
export const reportFrame = (ms: number) => {
  if (ms <= 0 || ms > 100) return; // stalls (tab switch, GC) are not a trend
  // One heavy frame (a view rendering on navigation) shouldn't count as much
  // as a device that is slow all the time.
  ema = ema * 0.93 + Math.min(ms, 50) * 0.07;
  samples++;
  slowStreak = ema > 21.5 ? slowStreak + 1 : 0;
  if (samples >= 50 && slowStreak >= 30 && measured < 2) {
    measured = (measured + 1) as PerfTier;
    samples = 0;
    slowStreak = 0;
    ema = 16.7;
    try { localStorage.setItem(KEY, JSON.stringify({ tier: measured, at: Date.now() })); } catch { /* ignore */ }
    emitWhenCalm();
  }
};

/** Apply the current tier to <html> (called once the engine starts). */
export const applyPerfClass = () => emit();
