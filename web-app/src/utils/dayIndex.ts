import { getHistoryDateKey, parseLocalDate, toLocalISOString } from './dateUtils';

// Dates already worked out, kept so that opening a section does not parse the whole history again.
//
// Sessions and habit histories are replaced, never edited in place, so an index lives as long as
// its array does; the length is still checked in case one is ever appended to. Local days depend
// on the time zone, so everything is dropped when the device changes it.

type SessionLike = { date: string | number | Date; duration?: number };

interface Indexed<T> { size: number; value: T }

let zone = NaN;
let dayTotals = new WeakMap<object, Indexed<Map<string, number>>>();
let sessionTimes = new WeakMap<object, Indexed<Float64Array>>();
let historyDays = new WeakMap<object, Indexed<Set<string>>>();

const checkZone = () => {
  const now = new Date().getTimezoneOffset();
  if (now === zone) return;
  zone = now;
  dayTotals = new WeakMap();
  sessionTimes = new WeakMap();
  historyDays = new WeakMap();
};

const cached = <T>(cache: WeakMap<object, Indexed<T>>, list: readonly unknown[], build: () => T): T => {
  const hit = cache.get(list);
  if (hit && hit.size === list.length) return hit.value;
  const value = build();
  cache.set(list, { size: list.length, value });
  return value;
};

/** Seconds of focus recorded on the local day `dayKey` (yyyy-MM-dd). */
export const secondsOnDay = (sessions: readonly SessionLike[] | undefined | null, dayKey: string): number => {
  if (!sessions?.length) return 0;
  checkZone();
  return cached(dayTotals, sessions, () => {
    const totals = new Map<string, number>();
    for (const s of sessions) {
      if (!s.date) continue;
      const d = new Date(s.date);
      if (Number.isNaN(d.getTime())) continue;
      const key = toLocalISOString(d);
      totals.set(key, (totals.get(key) || 0) + (Number.isFinite(s.duration) ? Math.max(0, s.duration as number) : 0));
    }
    return totals;
  }).get(dayKey) || 0;
};

/** `parseLocalDate(session.date).getTime()` of every session, in order (NaN when unreadable). */
export const timesOfSessions = (sessions: readonly SessionLike[]): Float64Array => {
  checkZone();
  return cached(sessionTimes, sessions, () => Float64Array.from(sessions, s => parseLocalDate(s.date).getTime()));
};

/** Whether the history holds an entry for the local day `dayKey` (yyyy-MM-dd). */
export const historyHasDay = (history: readonly (string | Date | number)[] | undefined | null, dayKey: string): boolean => {
  if (!history?.length) return false;
  checkZone();
  return cached(historyDays, history, () => new Set(history.map(getHistoryDateKey))).has(dayKey);
};
