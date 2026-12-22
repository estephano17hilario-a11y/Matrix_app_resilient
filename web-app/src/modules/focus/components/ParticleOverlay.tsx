import React, { useEffect, useMemo, useRef } from 'react';
import { isLiteDevice, prefersReducedMotion } from '../../../immersion/immersionPrefs';

export interface ParticleConfig {
  enabled: boolean;
  trigger: 'BREAK_ONLY' | 'FOCUS_ONLY' | 'BOTH';
  focusDirection: 'FALLING' | 'RISING';
  focusColor: string;
  breakDirection: 'FALLING' | 'RISING';
  breakColor: string;
  auraEnabled: boolean;
  ringMode: 'DRAIN' | 'FILL';
  showRoutinePomodorosOnProjects?: boolean;
}

export const DEFAULT_PARTICLE_CONFIG: ParticleConfig = {
  enabled: true,
  trigger: 'BREAK_ONLY',
  focusDirection: 'FALLING',
  focusColor: '',
  breakDirection: 'FALLING',
  breakColor: '',
  auraEnabled: true,
  ringMode: 'DRAIN',
  showRoutinePomodorosOnProjects: true
};

interface ParticleOverlayProps {
  config: ParticleConfig;
  isBreak: boolean;
  isActive: boolean; // true = timer running (play), false = paused / stopped
  color?: string;
}

// Each mote is a tiny element that the GPU moves on its own: nothing is drawn per frame (the canvas this
// replaces repainted the full screen, with a blur per particle, 60 times a second).
const COUNT = isLiteDevice ? 14 : 28;
const SWAY = 8;

export const ParticleOverlay: React.FC<ParticleOverlayProps> = React.memo(({ config, isBreak, isActive, color = '#3b82f6' }) => {
  const root = useRef<HTMLDivElement>(null);
  const motes = useRef<Animation[]>([]);
  const speed = useRef(isActive ? 1 : 0);

  const shown = config.enabled && (config.trigger === 'BREAK_ONLY' ? isBreak : config.trigger === 'FOCUS_ONLY' ? !isBreak : true);
  const falling = (isBreak ? config.breakDirection : config.focusDirection) !== 'RISING';
  const tint = isBreak ? (config.breakColor || color) : (config.focusColor || color);

  const seeds = useMemo(() => Array.from({ length: COUNT }, () => ({
    x: Math.random() * 100,
    size: Math.random() * 3 + 2.5,
    pace: Math.random() * 40 + 25, // px per second
    sway: Math.random() * 14 + 5,
    phase: Math.random() * Math.PI * 2,
    opacity: Math.random() * 0.45 + 0.35,
    at: Math.random(),
  })), []);

  useEffect(() => {
    const el = root.current;
    if (!shown || !el || typeof el.animate !== 'function') return;
    const h = window.innerHeight + 24;
    motes.current = Array.from(el.children).map((node, i) => {
      const s = seeds[i];
      const duration = (h / s.pace) * 1000;
      const frames = Array.from({ length: SWAY + 1 }, (_, k) => {
        const p = k / SWAY;
        const y = (falling ? p : 1 - p) * h - 12;
        return { transform: `translate3d(${(Math.sin(s.phase + p * Math.PI * 4) * s.sway).toFixed(1)}px, ${y.toFixed(1)}px, 0)` };
      });
      const a = node.animate(frames, { duration, iterations: Infinity });
      a.currentTime = s.at * duration;
      if (speed.current === 0) a.pause(); else a.playbackRate = speed.current;
      return a;
    });
    return () => { motes.current.forEach(a => a.cancel()); motes.current = []; };
  }, [shown, falling, seeds]);

  // Play and pause ease in and out over a second and a half instead of freezing the scene.
  useEffect(() => {
    if (!shown) return;
    const target = isActive ? 1 : 0;
    const id = window.setInterval(() => {
      const v = speed.current + (target - speed.current) * 0.3;
      speed.current = Math.abs(target - v) < 0.04 ? target : v;
      motes.current.forEach(a => {
        if (speed.current === 0) { a.pause(); return; }
        a.updatePlaybackRate(speed.current);
        if (a.playState !== 'running') a.play();
      });
      if (speed.current === target) window.clearInterval(id);
    }, 120);
    return () => window.clearInterval(id);
  }, [isActive, shown]);

  if (!shown || prefersReducedMotion()) return null;
  return (
    <div ref={root} className="fx-motes" aria-hidden="true">
      {seeds.map((s, i) => (
        <i key={i} style={{ left: `${s.x}%`, width: s.size * 2, height: s.size * 2, opacity: s.opacity, background: `radial-gradient(circle, ${tint} 0%, color-mix(in srgb, ${tint} 45%, transparent) 45%, transparent 72%)` }} />
      ))}
    </div>
  );
});
