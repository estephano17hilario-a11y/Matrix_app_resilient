import { describe, expect, it } from 'vitest';
import { historyHasDay, secondsOnDay, timesOfSessions } from './dayIndex';
import { getHistoryDateKey, parseLocalDate, toLocalISOString } from './dateUtils';

const at = (day: number, h: number) => new Date(2026, 4, day, h, 30).toISOString();

describe('dayIndex', () => {
  const sessions = [
    { date: at(3, 0), duration: 600 }, { date: at(3, 23), duration: 900 }, { date: at(4, 12), duration: 60 },
    { date: 'nope', duration: 5000 }, { date: at(4, 13), duration: Number.NaN }, { date: at(4, 14), duration: -20 },
  ];

  it('adds up each local day and ignores broken sessions', () => {
    expect(secondsOnDay(sessions, '2026-05-03')).toBe(1500);
    expect(secondsOnDay(sessions, '2026-05-04')).toBe(60);
    expect(secondsOnDay(sessions, '2026-05-05')).toBe(0);
    expect(secondsOnDay(undefined, '2026-05-05')).toBe(0);
  });

  it('sees a new session, in a new array or appended to the same one', () => {
    expect(secondsOnDay([...sessions, { date: at(5, 9), duration: 120 }], '2026-05-05')).toBe(120);
    const list = [{ date: at(6, 9), duration: 60 }];
    expect(secondsOnDay(list, '2026-05-06')).toBe(60);
    list.push({ date: at(6, 10), duration: 60 });
    expect(secondsOnDay(list, '2026-05-06')).toBe(120);
  });

  it('gives the same times as parseLocalDate', () => {
    const list = [{ date: '2026-05-03' }, { date: at(3, 5) }, { date: 'nope' }];
    expect([...timesOfSessions(list)]).toEqual(list.map(s => parseLocalDate(s.date).getTime()));
  });

  it('finds the same history days as getHistoryDateKey', () => {
    const history = ['2026-05-03', at(4, 0), at(5, 23)];
    for (let d = 1; d < 8; d++) {
      const key = toLocalISOString(new Date(2026, 4, d));
      expect(historyHasDay(history, key)).toBe(history.some(h => getHistoryDateKey(h) === key));
    }
  });
});
