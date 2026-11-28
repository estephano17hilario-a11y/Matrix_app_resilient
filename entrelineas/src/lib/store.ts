// Estado global mínimo (sin librerías) + conexión en tiempo real.
import { useSyncExternalStore } from 'react';
import { api, API, ApiError, Book, Friend, getToken, InboxItem, Room, RoomSummary, setToken, Stats, User } from './api';
import { localDay } from './util';
import { applyReminders, notifyLocal, pushWidgetData, startWatcher, stopWatcher, showOverlay, isNative } from './native';
import { confetti, haptic, sfx } from './fx';

export interface Toast { id: number; title: string; body?: string; icon?: string; ms: number; onTap?: () => void }
type Theme = 'auto' | 'light' | 'dark';
export interface State {
  booted: boolean; user: User | null; owned: Book[]; borrowed: Book[]; rooms: Room[]; stats: Stats | null; inbox: InboxItem[];
  toasts: Toast[]; theme: Theme; trophy: { key: string; title: string } | null; connected: boolean;
  friends: Friend[]; call: CallInvite | null; invite: RoomInvite | null; summary: RoomSummary | null;
}
export interface CallInvite { roomId: string; roomName: string; from: User; book: Book; page: number }
export interface RoomInvite { roomId: string; roomName: string; code: string; from: User }

let state: State = {
  booted: false, user: null, owned: [], borrowed: [], rooms: [], stats: null, inbox: [], toasts: [],
  theme: (localStorage.getItem('el.theme') as Theme) || 'auto', trophy: null, connected: false,
  friends: [], call: null, invite: null, summary: null,
};
const listeners = new Set<() => void>();
export const getState = () => state;
export function setState(patch: Partial<State> | ((s: State) => Partial<State>)) {
  state = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) };
  listeners.forEach((l) => l());
}
export function useStore<T>(sel: (s: State) => T): T {
  return useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, () => sel(state));
}

// bus de eventos de sala
export const bus = new EventTarget();
export const emitBus = (type: string, detail?: any) => bus.dispatchEvent(new CustomEvent(type, { detail }));
export function onBus<T = any>(type: string, fn: (d: T) => void) {
  const h = (e: Event) => fn((e as CustomEvent).detail);
  bus.addEventListener(type, h);
  return () => bus.removeEventListener(type, h);
}

// ── tema
export function applyTheme(t: Theme = state.theme) {
  const dark = t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#17142b' : '#f3f1ff');
}
export function setTheme(t: Theme) { localStorage.setItem('el.theme', t); setState({ theme: t }); applyTheme(t); }
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => applyTheme());

// ── toasts
let tid = 1;
export function toast(title: string, opts: { body?: string; icon?: string; ms?: number; onTap?: () => void } = {}) {
  const t: Toast = { id: tid++, title, body: opts.body, icon: opts.icon, ms: opts.ms ?? 3600, onTap: opts.onTap };
  setState((s) => ({ toasts: [...s.toasts.slice(-2), t] }));
  setTimeout(() => dismissToast(t.id), t.ms);
  return t.id;
}
export const dismissToast = (id: number) => setState((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
export const errMsg = (e: unknown) => (e instanceof ApiError ? e.message : 'Algo salió mal, intenta de nuevo');

// ── cargas
export async function loadBooks() {
  const r = await api<{ owned: Book[]; borrowed: Book[] }>('/api/books');
  setState({ owned: r.owned, borrowed: r.borrowed });
}
export async function loadRooms() {
  const r = await api<{ rooms: Room[] }>('/api/rooms');
  setState({ rooms: r.rooms });
  return r.rooms;
}
export async function loadFriends() {
  const r = await api<{ friends: Friend[] }>('/api/friends');
  setState({ friends: r.friends });
  return r.friends;
}
export async function loadStats() {
  const s = await api<Stats>(`/api/stats?today=${localDay()}`);
  setState({ stats: s });
  syncNative();
  return s;
}
export async function loadInbox() {
  const r = await api<{ items: InboxItem[] }>('/api/inbox');
  setState({ inbox: r.items });
}
export async function markInboxRead() {
  setState((s) => ({ inbox: s.inbox.map((i) => ({ ...i, read: true })) }));
  api('/api/inbox/read', { method: 'POST', body: {} }).catch(() => {});
}
export async function refreshAll() {
  await Promise.allSettled([loadBooks(), loadRooms(), loadStats(), loadInbox(), loadFriends()]);
}

export function syncNative() {
  const { stats, user, rooms, owned } = state;
  if (!stats || !user) return;
  const active = rooms.find((r) => r.status === 'reading') || rooms[0] || null;
  const partner = active?.members.find((m) => m.id !== user.id);
  const last7: number[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i);
    const row = stats.daily.find((x) => x.day === localDay(d));
    last7.push(row ? row.solo_pages + row.room_pages : 0);
  }
  const reading = owned.find((b) => (b.page || 1) > 1 && !b.finished) || owned.find((b) => !b.finished) || null;
  pushWidgetData({
    name: user.name, streak: stats.streak.current, todayDone: stats.streak.todayDone, todayPages: stats.streak.todayPages, goal: stats.streak.goal,
    last7, pagesTotal: stats.totals.solo_pages + stats.totals.room_pages, booksFinished: stats.totals.finished,
    room: active ? { id: active.id, name: active.name, code: active.code, status: active.status, page: active.page, book: active.book?.title || null, partner: partner?.name || null, partnerHere: !!partner?.present, members: active.members.length } : null,
    reading: reading ? { title: reading.title, page: reading.page || 1, pages: reading.pages } : null,
    updated: Date.now(),
  });
  applyReminders({ streak: stats.streak.current, todayDone: stats.streak.todayDone });
}

// ── sesión
export async function boot() {
  applyTheme();
  if (!getToken()) { setState({ booted: true }); return; }
  try {
    const { user } = await api<{ user: User }>('/api/me');
    setState({ user, booted: true });
    refreshAll();
    connect();
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) { setToken(null); setState({ user: null, booted: true }); }
    else setState({ booted: true, user: JSON.parse(localStorage.getItem('el.user') || 'null') });
  }
}
export function startSession(token: string, user: User) {
  setToken(token); localStorage.setItem('el.user', JSON.stringify(user));
  setState({ user, owned: [], borrowed: [], rooms: [], stats: null, inbox: [], friends: [] });
  refreshAll(); connect();
}
export function logout() {
  setToken(null); localStorage.removeItem('el.user'); disconnect(); stopWatcher();
  setState({ user: null, owned: [], borrowed: [], rooms: [], stats: null, inbox: [], friends: [], call: null, invite: null, summary: null });
}
export function updateUser(u: User) { localStorage.setItem('el.user', JSON.stringify(u)); setState({ user: u }); }
window.addEventListener('el:unauthorized', () => { if (state.user) { logout(); toast('Tu sesión expiró', { body: 'Entra de nuevo para seguir leyendo', icon: '🔑' }); } });

// ── tiempo real (SSE)
let es: EventSource | null = null;
let hiddenAt = 0;
export function connect() {
  disconnect();
  const token = getToken(); if (!token) return;
  es = new EventSource(`${API}/api/stream?token=${encodeURIComponent(token)}`);
  es.onopen = () => { const was = state.connected; setState({ connected: true }); if (!was) refreshAll(); };
  es.onerror = () => setState({ connected: false });
  es.onmessage = (m) => { try { handle(JSON.parse(m.data)); } catch {} };
  if (isNative) startWatcher(API || location.origin, token);
}
export function disconnect() { es?.close(); es = null; setState({ connected: false }); }
document.addEventListener('visibilitychange', () => {
  if (document.hidden) hiddenAt = Date.now();
  else if (state.user && (Date.now() - hiddenAt > 15000)) { if (!state.connected) connect(); refreshAll(); emitBus('resume'); }
});

function handle(e: any) {
  const me = state.user?.id;
  switch (e.t) {
    case 'room': {
      if (e.left) { setState((s) => ({ rooms: s.rooms.filter((r) => r.id !== e.id) })); break; }
      const st: Room = e.state;
      setState((s) => ({ rooms: s.rooms.some((r) => r.id === st.id) ? s.rooms.map((r) => (r.id === st.id ? st : r)) : [st, ...s.rooms] }));
      emitBus('room', { room: st, ...e });
      if (e.turn) emitBus('turn', { roomId: st.id, ...e.turn });
      if (e.started) { startedAt.set(st.id, Date.now()); setState((s) => (s.call?.roomId === st.id ? { call: null } : {})); emitBus('started', { room: st }); }
      if (e.callCancelled) setState((s) => (s.call?.roomId === st.id ? { call: null } : {}));
      if (e.stopped) { if (e.summary) setState({ summary: e.summary }); emitBus('stopped', { room: st, summary: e.summary }); loadStats().catch(() => {}); loadFriends().catch(() => {}); }
      if (e.presence && e.presence.user !== me) {
        const who = st.members.find((m) => m.id === e.presence.user);
        if (who && e.presence.here) sfx.join();
      }
      break;
    }
    case 'friends': loadFriends().catch(() => {}); break;
    case 'call':
      setState({ call: { roomId: e.id, roomName: e.room_name, from: e.from, book: e.book, page: e.page } });
      sfx.chime(); haptic('success');
      break;
    case 'invite':
      setState({ invite: { roomId: e.room.id, roomName: e.room.name, code: e.room.code, from: e.from } });
      sfx.heart(); haptic('success');
      break;
    case 'library': loadBooks().catch(() => {}); emitBus('library', e); break;
    case 'inbox': {
      const item: InboxItem = e.item;
      setState((s) => ({ inbox: [{ ...item, read: false }, ...s.inbox].slice(0, 60) }));
      if (item.kind !== 'achievement') {
        const iconFor: Record<string, string> = { room_start: '📖', gift: '🎁', loan: '📚', copy: '✨', nudge: '💌', room: '🏠', finished: '🎉', friend: '🫶', friend_request: '👋', room_invite: '💌', room_call: '📖' };
        // las invitaciones y llamadas a leer ya salen como ventana emergente
        if (!document.hidden && (item.kind === 'room_call' || item.kind === 'room_invite')) break;
        toast(item.title, { body: item.body, icon: iconFor[item.kind] || '💗', ms: 5200, onTap: () => emitBus('open-room', item.data) });
        haptic('light');
        if (document.hidden) {
          notifyLocal(item.title, item.body, { kind: item.kind, ...(item.data || {}) });
          showOverlay({ title: item.title, body: item.body, roomId: item.data?.room_id });
        }
      }
      break;
    }
    case 'achievement':
      loadStats().catch(() => {});
      setState({ trophy: { key: e.key, title: e.title } });
      sfx.chime(); haptic('success'); confetti({ count: 120 });
      break;
    case 'nudge': sfx.heart(); emitBus('nudge', e); break;
    case 'react': emitBus('react', e); break;
  }
  if (e.t === 'room' || e.t === 'library') syncNative();
}

// ── utilidades derivadas
// momento en que arrancó la lectura de cada sala (para abrir la cuenta regresiva aunque la sala no estuviera abierta)
export const startedAt = new Map<string, number>();
// invitaciones a leer que la persona rechazó (clave sala:momento)
export const dismissedCalls = new Set<string>();
export const findBook = (s: State, id: string) => s.owned.find((b) => b.id === id) || s.borrowed.find((b) => b.id === id) || null;
