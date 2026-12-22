// Decorative loops (glows, shimmers, floating blobs) rest while nobody can see them.
//
// The browser plays a loop on the GPU only while its element is being painted. Scrolled away, or behind a
// full-screen layer, it falls back to the main thread: a lightbulb glowing under an open screen was enough
// to keep it busy on every frame, taking the time from what the user was actually looking at.

const PERIOD = 900;
/** After a tap: by then the screen it opened has finished arriving. */
const AFTER_TAP = 520;

const resting = new Set<Animation>();

const targetOf = (a: Animation) => (a.effect as KeyframeEffect | null)?.target ?? null;
const isLoop = (a: Animation) => a.effect?.getComputedTiming().endTime === Infinity;

/** The full-screen layer an element belongs to, if any. The app itself does not count as one. */
const layerOf = (el: Element | null, seen: Map<Element, Element | null>): Element | null => {
  if (!el) return null;
  const known = seen.get(el);
  if (known !== undefined) return known;
  let layer: Element | null = null;
  for (let e: Element | null = el; e && e !== document.body; e = e.parentElement) {
    if (getComputedStyle(e).position !== 'fixed') continue;
    const r = e.getBoundingClientRect();
    if (r.width >= innerWidth * 0.94 && r.height >= innerHeight * 0.94 && !e.querySelector('[data-lux-stage]')) layer = e;
  }
  seen.set(el, layer);
  return layer;
};

const isSeen = (t: Element, seen: Map<Element, Element | null>) => {
  if (typeof t.checkVisibility === 'function' && !t.checkVisibility({ checkVisibilityCSS: true } as CheckVisibilityOptions)) return false;
  const r = t.getBoundingClientRect();
  if (r.bottom <= 0 || r.right <= 0 || r.top >= innerHeight || r.left >= innerWidth) return false;
  if (t.closest('.lux-world')) return true;
  const x = (Math.max(0, r.left) + Math.min(innerWidth, r.right)) / 2;
  const y = (Math.max(0, r.top) + Math.min(innerHeight, r.bottom)) / 2;
  const hit = document.elementFromPoint(x, y);
  if (!hit || hit === t || hit.contains(t) || t.contains(hit)) return true;
  const layer = layerOf(hit, seen);
  return !layer || layer.contains(t);
};

const check = () => {
  const seen = new Map<Element, Element | null>();
  resting.forEach(a => {
    const t = targetOf(a);
    if (!t?.isConnected || a.playState !== 'paused') { resting.delete(a); return; }
    // A hidden section keeps everything still; it is ours again once it is back.
    if (t.closest('[data-view-active="false"]') || !isSeen(t, seen)) return;
    resting.delete(a);
    try { a.play(); } catch { /* removed meanwhile */ }
  });
  document.getAnimations().forEach(a => {
    if (a.playState !== 'running' || !isLoop(a)) return;
    const t = targetOf(a);
    if (!t || isSeen(t, seen)) return;
    a.pause();
    resting.add(a);
  });
};

let timer = 0;
const plan = (ms: number) => {
  window.clearTimeout(timer);
  timer = window.setTimeout(() => {
    const run = () => { if (!document.hidden) check(); plan(PERIOD); };
    if (typeof requestIdleCallback === 'function') requestIdleCallback(run, { timeout: 600 }); else run();
  }, ms);
};

export const startRestHidden = () => {
  if (typeof document.getAnimations !== 'function') return;
  window.addEventListener('click', () => plan(AFTER_TAP), { capture: true, passive: true });
  plan(PERIOD);
};
