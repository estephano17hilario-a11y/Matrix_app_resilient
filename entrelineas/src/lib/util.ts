import type { Tone } from './api';

export const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(' ');

export const TONE: Record<Tone, { main: string; soft: string; deep: string; name: string }> = {
  rosa: { main: '#ff7da8', soft: '#ffe0ec', deep: '#d6336f', name: 'Fresa' },
  cielo: { main: '#6fb7ff', soft: '#dcedff', deep: '#2f78d1', name: 'Cielo' },
  menta: { main: '#4fd6b0', soft: '#d8f6ec', deep: '#1c9a77', name: 'Menta' },
  mantequilla: { main: '#ffcb57', soft: '#fff1c8', deep: '#c28a00', name: 'Mantequilla' },
  lila: { main: '#b091ff', soft: '#ebe3ff', deep: '#6b46d6', name: 'Lila' },
  durazno: { main: '#ff9f7a', soft: '#ffe4d9', deep: '#d1572a', name: 'Durazno' },
};

export const pad = (n: number) => String(n).padStart(2, '0');
export const localDay = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const dayAdd = (day: string, n: number) => { const d = new Date(day + 'T12:00:00'); d.setDate(d.getDate() + n); return localDay(d); };

export function fmtDuration(secs: number) {
  const m = Math.round(secs / 60);
  if (m < 1) return secs > 0 ? '<1 min' : '0 min';
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
}
export function fmtNum(n: number) { return new Intl.NumberFormat('es').format(n); }
export function timeAgo(ts: number) {
  const s = Math.round((Date.now() - ts) / 1000);
  if (s < 45) return 'ahora';
  if (s < 3600) return `hace ${Math.round(s / 60)} min`;
  if (s < 86400) return `hace ${Math.round(s / 3600)} h`;
  const d = Math.round(s / 86400);
  return d === 1 ? 'ayer' : `hace ${d} días`;
}
export function daysLeft(ts: number) { return Math.max(0, Math.ceil((ts - Date.now()) / 86400000)); }
export const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));
export const WEEKDAYS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
export function weekdayIndex(day: string) { return (new Date(day + 'T12:00:00').getDay() + 6) % 7; }
export function greeting() {
  const h = new Date().getHours();
  return h < 6 ? 'Buenas noches' : h < 13 ? 'Buenos días' : h < 20 ? 'Buenas tardes' : 'Buenas noches';
}
export function firstName(n: string) { return n.trim().split(/\s+/)[0]; }
