import React, { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { prefersReducedMotion } from '../../../immersion/immersionPrefs';

export type DialState = 'idle' | 'running' | 'paused';

interface FocusDialProps {
  state: DialState;
  /** Seconds since the start of the block. */
  elapsed: number;
  /** Length of the block in seconds; 0 = open-ended (one lap per hour). */
  total: number;
  /** false: the arc empties as time goes by; true: it fills up. */
  fill: boolean;
  aura: boolean;
  /** Bump it to send light waves out of the dial (a block just finished). */
  celebrate: number;
  children: React.ReactNode;
}



const TICKS = Array.from({ length: 60 }, (_, i) => i);
const COMET = Array.from({ length: 22 }, (_, i) => i);
const polar = (deg: number, r: number) => {
  const a = ((deg - 90) * Math.PI) / 180;
  return `${(100 + r * Math.cos(a)).toFixed(2)} ${(100 + r * Math.sin(a)).toFixed(2)}`;
};

/** Painted once. */
const Bezel = memo(() => (
  <svg viewBox="0 0 200 200" aria-hidden="true">
    {TICKS.map(i => (
      <path key={i} d={`M${polar(i * 6, 98)}L${polar(i * 6, i % 5 ? 95.4 : 93.4)}`} stroke="#fff" strokeOpacity={i % 5 ? 0.16 : 0.42} strokeWidth={i % 5 ? 0.7 : 1.1} strokeLinecap="round" />
    ))}
    <circle cx="100" cy="100" r="88.2" fill="none" stroke="#fff" strokeOpacity="0.07" strokeWidth="5.2" />
  </svg>
));

/** The second hand: a comet that travels the bezel once a minute. Its tail is painted once, then only turned. */
const Comet = memo(({ innerRef }: { innerRef: React.RefObject<SVGSVGElement> }) => (
  <svg ref={innerRef} viewBox="0 0 200 200" aria-hidden="true" style={{ willChange: 'transform' }}>
    {COMET.map(i => (
      <path key={i} d={`M${polar(-44 + i * 2, 96.6)}A96.6 96.6 0 0 1 ${polar(-41.7 + i * 2, 96.6)}`} fill="none" stroke="var(--fx)" strokeOpacity={((i + 1) / COMET.length) ** 1.8} strokeWidth="2.4" />
    ))}
    <circle cx="100" cy="3.4" r="2.1" fill="#fff" />
  </svg>
));

/** Angles of the two half rings and the tip for a lap fraction. */
const angles = (p: number) => {
  const a = Math.max(0, Math.min(1, p)) * 360;
  return [Math.min(180, a), Math.max(0, a - 180), a];
};
const turn = (deg: number) => ({ transform: `rotate(${deg.toFixed(3)}deg)` });
const HOUR = 3600;

export const FocusDial: React.FC<FocusDialProps> = memo(({ state, elapsed, total, fill, aura, celebrate, children }) => {
  const right = useRef<HTMLElement>(null);
  const left = useRef<HTMLElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const comet = useRef<SVGSVGElement>(null);
  const run = useRef<Animation[]>([]);
  const shown = useRef(0);
  const [waves, setWaves] = useState<{ id: number; n: number } | null>(null);

  const lap = total || HOUR;
  const at = total ? Math.min(elapsed, total) : elapsed % HOUR;
  const fraction = fill || !total ? at / lap : 1 - at / lap;

  // The whole block is ONE animation of the arc, handed to the GPU when the timer starts. The ticks of
  // the timer only correct it if it ever drifts (the app came back from the background).
  useLayoutEffect(() => {
    const parts = [right.current, left.current, tip.current];
    if (parts.some(p => !p || typeof p.animate !== 'function')) return;
    if (state === 'idle') {
      run.current.forEach(a => a.cancel());
      run.current = [];
      const from = shown.current;
      shown.current = fraction;
      const end = angles(fraction);
      if (Math.abs(from - fraction) < 0.002 || prefersReducedMotion()) {
        parts.forEach((p, i) => { p!.style.transform = turn(end[i]).transform; });
        return;
      }
      const N = 24;
      const frames = Array.from({ length: N + 1 }, (_, k) => angles(from + (fraction - from) * (1 - (1 - k / N) ** 3)));
      const anims = parts.map((p, i) => {
        p!.style.transform = turn(end[i]).transform;
        return p!.animate(frames.map(f => turn(f[i])), { duration: 900 });
      });
      return () => anims.forEach(a => a.cancel());
    }
    const drains = !(fill || !total);
    const timing: KeyframeAnimationOptions = { duration: lap * 1000, iterations: total ? 1 : Infinity, fill: 'both', direction: drains ? 'reverse' : 'normal' };
    const half = angles(0.5), full = angles(1), zero = angles(0);
    run.current = parts.map((p, i) => p!.animate([turn(zero[i]), turn(half[i]), turn(full[i])], timing));
    if (comet.current) run.current.push(comet.current.animate([turn(0), turn(360)], { duration: 60000, iterations: Infinity }));
    run.current.forEach(a => a.pause());
    return () => { run.current.forEach(a => a.cancel()); run.current = []; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state === 'idle', state === 'idle' ? fraction : 0, lap, total, fill]);

  useLayoutEffect(() => {
    if (state === 'idle') return;
    shown.current = fraction;
    run.current.forEach(a => {
      const now = Number(a.currentTime) || 0;
      if (Math.abs(now - elapsed * 1000) > 1400) a.currentTime = total ? Math.min(elapsed * 1000, lap * 1000 - 1) : elapsed * 1000;
      if (state === 'running' && a.playState !== 'running') a.play();
      else if (state === 'paused' && a.playState === 'running') a.pause();
    });
  }, [state, elapsed, lap, total, fill, fraction]);

  // One wave when it starts, three when a block is done.
  const before = useRef(state);
  useEffect(() => {
    if (before.current === 'idle' && state === 'running') setWaves(w => ({ id: (w?.id ?? 0) + 1, n: 1 }));
    before.current = state;
  }, [state]);
  useEffect(() => { if (celebrate) setWaves(w => ({ id: (w?.id ?? 0) + 1, n: 3 })); }, [celebrate]);

  return (
    <div className="fx-dial" data-state={state}>
      {aura && <div className="fx-aura"><i /></div>}
      <div className="fx-face" />
      <Bezel />
      <div className="fx-sweep"><Comet innerRef={comet} /></div>
      <div className="fx-ring">
        <div className="fx-half fx-r"><i ref={right} /></div>
        <div className="fx-half fx-l"><i ref={left} /></div>
        <div className="fx-tip" ref={tip}><i /></div>
      </div>
      {waves && Array.from({ length: waves.n }, (_, i) => <div key={`${waves.id}-${i}`} className="fx-wave" style={{ animationDelay: `${i * 0.26}s` }} />)}
      <div className="fx-center">{children}</div>
    </div>
  );
});

/** One figure of the clock: the old one leaves upwards while the new one rises into place. */
const Digit = memo(({ value }: { value: string }) => {
  const last = useRef(value);
  const [leaving, setLeaving] = useState<string | null>(null);
  useLayoutEffect(() => {
    if (last.current === value) return;
    setLeaving(last.current);
    last.current = value;
    const id = window.setTimeout(() => setLeaving(null), 320);
    return () => window.clearTimeout(id);
  }, [value]);
  return (
    <span className="fx-digit">
      {leaving !== null && leaving !== value && <span key={`o${leaving}`} className="fx-out" aria-hidden="true">{leaving}</span>}
      <span key={value} className={leaving === null ? undefined : 'fx-in'}>{value}</span>
    </span>
  );
});

export const formatClock = (seconds: number) => {
  const s = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

export const ClockDigits: React.FC<{ seconds: number }> = memo(({ seconds }) => {
  const text = formatClock(seconds);
  // Keyed from the right, so seconds stay the same element when a third minute figure appears.
  return <>{text.split('').map((ch, i) => (ch === ':' ? <span key="c" className="fx-colon">:</span> : <Digit key={text.length - i} value={ch} />))}</>;
});
