import { motion } from 'framer-motion';
import { useState } from 'react';
import type { DayStat } from '../lib/api';
import { dayAdd, fmtDuration, localDay, weekdayIndex, WEEKDAYS } from '../lib/util';

const niceMax = (v: number) => { if (v <= 5) return 5; const p = Math.pow(10, Math.floor(Math.log10(v))); const f = v / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p; };

// ───────── barras apiladas: solo (cielo) + juntos (fresa)
export function WeekBars({ daily, days = 7 }: { daily: DayStat[]; days?: number }) {
  const today = localDay();
  const rows = Array.from({ length: days }, (_, i) => {
    const d = dayAdd(today, i - (days - 1));
    const r = daily.find((x) => x.day === d);
    return { day: d, solo: r?.solo_pages || 0, room: r?.room_pages || 0, secs: (r?.solo_secs || 0) + (r?.room_secs || 0) };
  });
  const [sel, setSel] = useState<number>(rows.length - 1);
  const max = niceMax(Math.max(...rows.map((r) => r.solo + r.room), 1));
  const W = 320, H = 150, pad = 8, bw = days <= 7 ? 28 : days <= 14 ? 16 : 8, gap = (W - pad * 2 - bw * days) / Math.max(1, days - 1);
  const y = (v: number) => (v / max) * (H - 8);
  const s = rows[sel];
  return (
    <div>
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: 10, minHeight: 44 }}>
        <div>
          <div className="t-cap">{s.day === today ? 'Hoy' : new Date(s.day + 'T12:00:00').toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'short' })}</div>
          <div className="display" style={{ fontSize: 26 }}>{s.solo + s.room} <span className="t-sub">{s.solo + s.room === 1 ? 'página' : 'páginas'} · {fmtDuration(s.secs)}</span></div>
        </div>
        <div className="row" style={{ gap: 12, fontSize: 12.5, fontWeight: 800, color: 'var(--ink-2)' }}>
          <span className="row" style={{ gap: 5 }}><i style={{ width: 10, height: 10, borderRadius: 5, background: 'var(--sky)' }} />Solo</span>
          <span className="row" style={{ gap: 5 }}><i style={{ width: 10, height: 10, borderRadius: 5, background: 'var(--pink)' }} />Juntos</span>
        </div>
      </div>
      <svg viewBox={`0 0 ${W} ${H + 22}`} width="100%" role="img" aria-label="Páginas leídas por día">
        {[0.5, 1].map((f) => <line key={f} x1="0" x2={W} y1={H - f * (H - 8)} y2={H - f * (H - 8)} stroke="var(--line)" strokeDasharray="3 5" />)}
        {rows.map((r, i) => {
          const x = pad + i * (bw + gap);
          const hs = y(r.solo), hr = y(r.room);
          const on = i === sel;
          return (
            <g key={r.day} onClick={() => setSel(i)} style={{ cursor: 'pointer' }} opacity={on ? 1 : 0.62}>
              <rect x={x - 4} y={0} width={bw + 8} height={H + 20} fill="transparent" />
              <motion.rect x={x} width={bw} rx={Math.min(10, bw / 2)} fill="var(--sky)" initial={{ y: H, height: 0 }} animate={{ y: H - hs, height: Math.max(hs, r.solo ? 4 : 0) }} transition={{ type: 'spring', stiffness: 200, damping: 22, delay: i * 0.03 }} />
              <motion.rect x={x} width={bw} rx={Math.min(10, bw / 2)} fill="var(--pink)" initial={{ y: H, height: 0 }} animate={{ y: H - hs - hr - (r.solo && r.room ? 2 : 0), height: Math.max(hr, r.room ? 4 : 0) }} transition={{ type: 'spring', stiffness: 200, damping: 22, delay: i * 0.03 + 0.05 }} />
              {!r.solo && !r.room && <rect x={x} y={H - 5} width={bw} height="5" rx="2.5" fill="var(--line)" />}
              {(days <= 14 || i % 5 === 0) && (
                <text x={x + bw / 2} y={H + 17} textAnchor="middle" fontSize="11" fontWeight="800" fontFamily="Nunito" fill={on ? 'var(--pink-ink)' : 'var(--ink-3)'}>
                  {days <= 7 ? WEEKDAYS[weekdayIndex(r.day)] : r.day.slice(8)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

// ───────── dona: tiempo solo vs juntos
export function Donut({ solo, room }: { solo: number; room: number }) {
  const total = solo + room, R = 52, C = 2 * Math.PI * R;
  const fr = total ? room / total : 0, fs = total ? solo / total : 0;
  return (
    <div className="row" style={{ gap: 20 }}>
      <div style={{ position: 'relative', width: 132, height: 132, flex: 'none' }}>
        <svg viewBox="0 0 132 132" width="132" height="132" style={{ transform: 'rotate(-90deg)' }}>
          <circle cx="66" cy="66" r={R} fill="none" stroke="var(--surface-3)" strokeWidth="16" />
          <motion.circle cx="66" cy="66" r={R} fill="none" stroke="var(--pink)" strokeWidth="16" strokeLinecap="round" initial={{ strokeDasharray: `0 ${C}` }} animate={{ strokeDasharray: `${Math.max(0, fr * C - (fs && fr ? 6 : 0))} ${C}` }} transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }} />
          <motion.circle cx="66" cy="66" r={R} fill="none" stroke="var(--sky)" strokeWidth="16" strokeLinecap="round" initial={{ strokeDasharray: `0 ${C}`, strokeDashoffset: 0 }} animate={{ strokeDasharray: `${Math.max(0, fs * C - (fs && fr ? 6 : 0))} ${C}`, strokeDashoffset: -(fr * C) }} transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1], delay: 0.1 }} />
        </svg>
        <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', textAlign: 'center' }}>
          <div><div className="display" style={{ fontSize: 22, lineHeight: 1 }}>{fmtDuration(total)}</div><div className="t-cap" style={{ marginTop: 3 }}>en total</div></div>
        </div>
      </div>
      <div className="grow stack" style={{ ['--gap' as any]: '12px' }}>
        <div className="row"><i style={{ width: 12, height: 12, borderRadius: 6, background: 'var(--pink)' }} /><div className="grow"><div className="t-cap">En sala, juntos</div><div className="display" style={{ fontSize: 19 }}>{fmtDuration(room)}</div></div></div>
        <div className="row"><i style={{ width: 12, height: 12, borderRadius: 6, background: 'var(--sky)' }} /><div className="grow"><div className="t-cap">En solitario</div><div className="display" style={{ fontSize: 19 }}>{fmtDuration(solo)}</div></div></div>
      </div>
    </div>
  );
}

// ───────── calendario de calor (últimas semanas)
export function Heat({ daily, weeks = 13 }: { daily: DayStat[]; weeks?: number }) {
  const today = localDay();
  const end = dayAdd(today, 6 - weekdayIndex(today));
  const cells: { day: string; v: number; future: boolean }[] = [];
  const map = new Map(daily.map((d) => [d.day, d.solo_pages + d.room_pages]));
  for (let i = weeks * 7 - 1; i >= 0; i--) { const d = dayAdd(end, -i); cells.push({ day: d, v: map.get(d) || 0, future: d > today }); }
  const max = Math.max(5, ...cells.map((c) => c.v));
  return (
    <div style={{ overflowX: 'auto' }} className="hide-scroll">
      <div style={{ display: 'grid', gridAutoFlow: 'column', gridTemplateRows: 'repeat(7, 1fr)', gap: 5, minWidth: weeks * 22 }}>
        {cells.map((c, i) => {
          const f = c.v ? 0.25 + 0.75 * Math.min(1, c.v / max) : 0;
          return (
            <motion.i key={c.day} title={`${c.day} · ${c.v} ${c.v === 1 ? 'pág.' : 'págs.'}`} initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: c.future ? 0.35 : 1 }} transition={{ delay: Math.min(0.5, i * 0.004), type: 'spring', stiffness: 400, damping: 20 }}
              style={{ aspectRatio: '1', borderRadius: 7, background: c.v ? `color-mix(in oklab, var(--pink) ${Math.round(f * 100)}%, var(--surface-3))` : 'var(--surface-3)', outline: c.day === today ? '2.5px solid var(--pink)' : 'none', outlineOffset: 1 }} />
          );
        })}
      </div>
    </div>
  );
}
