import { useCallback, useEffect, useMemo, useRef } from 'react';

type LongPressEvent = React.TouchEvent | React.MouseEvent;

/** Movement (px) that turns a press into a scroll or a drag. */
const SLOP = 10;
/**
 * When the phone is busy the timer can come due before the touchmove / touchcancel that already
 * happened has been delivered: a plain scroll then opened the long-press menu. The last stretch of
 * the wait is a second timer, which lets those queued events arrive (and cancel) first.
 */
const GRACE_MS = 60;

export const useLongPress = (
  callback: (e: LongPressEvent) => void,
  options: { threshold?: number; onStart?: () => void; onFinish?: () => void; onCancel?: () => void } = {}
) => {
  const { threshold = 500 } = options;
  const latest = useRef({ callback, ...options });
  useEffect(() => { latest.current = { callback, ...options }; });

  const timer = useRef<number | null>(null);
  const from = useRef<{ x: number; y: number } | null>(null);
  const cancelRef = useRef<() => void>(() => {});

  const stop = useCallback(() => {
    if (timer.current === null) return false;
    window.clearTimeout(timer.current);
    timer.current = null;
    window.removeEventListener('scroll', cancelRef.current, true);
    return true;
  }, []);

  const clear = useCallback(() => {
    if (stop()) latest.current.onCancel?.();
  }, [stop]);

  useEffect(() => {
    cancelRef.current = clear;
    return () => { stop(); };
  }, [clear, stop]);

  const start = useCallback((event: LongPressEvent) => {
    stop(); // a second finger must not leave the first timer running
    if ('touches' in event && event.touches.length > 1) return;
    const point = 'touches' in event ? event.touches[0] : event;
    from.current = point ? { x: point.clientX, y: point.clientY } : null;
    latest.current.onStart?.();
    window.addEventListener('scroll', cancelRef.current, { capture: true, passive: true });
    timer.current = window.setTimeout(() => {
      timer.current = window.setTimeout(() => {
        stop();
        latest.current.callback(event);
        latest.current.onFinish?.();
      }, GRACE_MS);
    }, Math.max(0, threshold - GRACE_MS));
  }, [stop, threshold]);

  // Same handlers on every render, so the rows they are spread on do not change.
  return useMemo(() => ({
    onMouseDown: (e: React.MouseEvent) => start(e),
    onTouchStart: (e: React.TouchEvent) => start(e),
    onMouseUp: () => clear(),
    onMouseLeave: () => clear(),
    onTouchEnd: () => clear(),
    // The browser took the touch over (it became a scroll, a system gesture…)
    onTouchCancel: () => clear(),
    onTouchMove: (e: React.TouchEvent) => {
      const p = e.touches[0];
      if (!from.current || !p || Math.hypot(p.clientX - from.current.x, p.clientY - from.current.y) > SLOP) clear();
    },
  }), [start, clear]);
};
