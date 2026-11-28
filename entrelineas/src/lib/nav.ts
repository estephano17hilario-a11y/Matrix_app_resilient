// Navegación mínima: pestañas + capas apiladas (sala, lector) sincronizadas con el historial del navegador.
import { useSyncExternalStore } from 'react';

export type Tab = 'home' | 'library' | 'rooms' | 'friends' | 'progress';
export type Layer = { type: 'room'; id: string } | { type: 'reader'; bookId: string; roomId?: string; solo?: boolean } | { type: 'practice' } | { type: 'settings' };
interface Nav { tab: Tab; layers: Layer[] }
let nav: Nav = { tab: 'home', layers: [] };
const subs = new Set<() => void>();
const set = (n: Nav) => { nav = n; subs.forEach((s) => s()); };
export const useNav = () => useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb); }, () => nav);
export const getNav = () => nav;

export const goTab = (tab: Tab) => set({ ...nav, tab, layers: nav.layers });
export function pushLayer(l: Layer) {
  history.pushState({ el: nav.layers.length + 1 }, '');
  set({ ...nav, layers: [...nav.layers, l] });
}
export function replaceTopLayer(l: Layer) { set({ ...nav, layers: [...nav.layers.slice(0, -1), l] }); }
export function popLayer() {
  if (!nav.layers.length) return;
  if (history.state?.el) history.back(); else set({ ...nav, layers: nav.layers.slice(0, -1) });
}
export function clearLayers() { set({ ...nav, layers: [] }); }
window.addEventListener('popstate', () => { if (nav.layers.length) set({ ...nav, layers: nav.layers.slice(0, -1) }); });
