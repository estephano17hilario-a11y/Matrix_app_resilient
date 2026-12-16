// Puente nativo (Capacitor). En web todo degrada a APIs del navegador o no hace nada.
import { Capacitor, registerPlugin } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { Share } from '@capacitor/share';
import { App as CapApp } from '@capacitor/app';

interface NativePlugin {
  setWidgetData(o: { json: string }): Promise<void>;
  canOverlay(): Promise<{ granted: boolean }>;
  requestOverlay(): Promise<void>;
  showOverlay(o: { title: string; body: string; accent?: string; roomId?: string }): Promise<void>;
  startWatcher(o: { api: string; token: string }): Promise<void>;
  stopWatcher(): Promise<void>;
}
const Native = registerPlugin<NativePlugin>('EntrelineasNative');
export const isNative = Capacitor.isNativePlatform();
export const platform = Capacitor.getPlatform();

export async function ensureNotifPermission(): Promise<boolean> {
  try {
    if (isNative) {
      let p = await LocalNotifications.checkPermissions();
      if (p.display === 'prompt' || p.display === 'prompt-with-rationale') p = await LocalNotifications.requestPermissions();
      return p.display === 'granted';
    }
    if (!('Notification' in window)) return false;
    if (Notification.permission === 'default') await Notification.requestPermission();
    return Notification.permission === 'granted';
  } catch { return false; }
}
export function notifPermission(): 'granted' | 'denied' | 'default' | 'unsupported' {
  if (isNative) return 'default';
  if (!('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

const REMINDER_ID = 4101, GUARD_ID = 4102;
const reminderLines = [
  ['Hora de nuestro ratito 📖', 'Un par de páginas antes de dormir, ¿sí?'],
  ['Tu libro te está esperando', 'Abre Entrelíneas y sigue donde lo dejaron 💗'],
  ['Leer un poquito hoy', 'Tu racha te lo va a agradecer 🔥'],
];
export interface ReminderPrefs { on: boolean; time: string }
export const getReminder = (): ReminderPrefs => { try { return { on: false, time: '21:00', ...JSON.parse(localStorage.getItem('el.reminder') || '{}') }; } catch { return { on: false, time: '21:00' }; } };
export const setReminder = (r: ReminderPrefs) => localStorage.setItem('el.reminder', JSON.stringify(r));

export async function applyReminders(opts: { streak: number; todayDone: boolean }) {
  if (!isNative) return;
  try {
    const r = getReminder();
    await LocalNotifications.cancel({ notifications: [{ id: REMINDER_ID }, { id: GUARD_ID }] });
    if (!r.on) return;
    if (!(await ensureNotifPermission())) return;
    const [hh, mm] = r.time.split(':').map(Number);
    const line = reminderLines[new Date().getDate() % reminderLines.length];
    const list: any[] = [{
      id: REMINDER_ID, title: line[0], body: line[1], schedule: { on: { hour: hh, minute: mm }, allowWhileIdle: true },
      smallIcon: 'ic_stat_book', channelId: 'lectura', extra: { open: 'home' },
    }];
    if (opts.streak > 0) {
      const t = new Date(); t.setHours(21, 45, 0, 0);
      if (opts.todayDone || t.getTime() < Date.now()) t.setDate(t.getDate() + 1);
      list.push({
        id: GUARD_ID, title: `Tu llama de ${opts.streak} ${opts.streak === 1 ? 'día' : 'días'} está por apagarse 🔥`,
        body: 'Lee una sola página y la salvas.', schedule: { at: t, allowWhileIdle: true }, smallIcon: 'ic_stat_book', channelId: 'lectura',
      });
    }
    await LocalNotifications.createChannel({ id: 'lectura', name: 'Recordatorios de lectura', importance: 4, visibility: 1 }).catch(() => {});
    await LocalNotifications.schedule({ notifications: list });
  } catch (e) { console.warn('reminders', e); }
}

let nid = 9000;
export async function notifyLocal(title: string, body: string, data?: any) {
  try {
    if (isNative) {
      if (!(await ensureNotifPermission())) return;
      await LocalNotifications.createChannel({ id: 'salas', name: 'Salas y avisos', importance: 5, visibility: 1 }).catch(() => {});
      await LocalNotifications.schedule({ notifications: [{ id: nid++ % 9900, title, body, schedule: { at: new Date(Date.now() + 400) }, channelId: 'salas', smallIcon: 'ic_stat_book', extra: data }] });
    } else if ('Notification' in window && Notification.permission === 'granted' && document.hidden) {
      new Notification(title, { body, icon: '/icon-192.png', tag: 'el' });
    }
  } catch {}
}

export async function pushWidgetData(data: any) { if (isNative) await Native.setWidgetData({ json: JSON.stringify(data) }).catch(() => {}); }
export async function overlayGranted() { if (platform !== 'android') return false; try { return (await Native.canOverlay()).granted; } catch { return false; } }
export async function askOverlay() { if (platform === 'android') await Native.requestOverlay().catch(() => {}); }
export async function showOverlay(o: { title: string; body: string; accent?: string; roomId?: string }) { if (platform === 'android') await Native.showOverlay(o).catch(() => {}); }
export async function startWatcher(api: string, token: string) { if (platform === 'android') await Native.startWatcher({ api, token }).catch(() => {}); }
export async function stopWatcher() { if (platform === 'android') await Native.stopWatcher().catch(() => {}); }

export async function shareText(title: string, text: string, url?: string) {
  try {
    if (isNative) { await Share.share({ title, text, url, dialogTitle: title }); return true; }
    if (navigator.share) { await navigator.share({ title, text, url }); return true; }
  } catch { return false; }
  try { await navigator.clipboard.writeText(url ? `${text} ${url}` : text); } catch {}
  return false;
}

export function onAppState(cb: (active: boolean) => void) {
  if (isNative) { const h = CapApp.addListener('appStateChange', (s) => cb(s.isActive)); return () => { h.then((x) => x.remove()); }; }
  const f = () => cb(!document.hidden); document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f);
}
export function onNativeNotifTap(cb: (extra: any) => void) {
  if (!isNative) return () => {};
  const h = LocalNotifications.addListener('localNotificationActionPerformed', (e) => cb(e.notification.extra));
  return () => { h.then((x) => x.remove()); };
}
