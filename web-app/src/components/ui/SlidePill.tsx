import React, { useLayoutEffect, useRef } from 'react';

// The highlight that slides between the options of a selector (tabs, segmented controls).
//
// Rendered inside the active option, like framer-motion's `layoutId`, but it only looks at the
// layout when the selection actually changes. `layoutId` measured the whole page (scroll, rects)
// on every React commit of the tree it lives in: opening a section paid up to 200 ms on a phone
// for pills that nobody had touched.

/** Option each group last highlighted (forgotten once its screen is closed). */
const lastHost = new Map<string, HTMLElement>();

interface SlidePillProps {
  /** Same id for every option of one selector. */
  group: string;
  className?: string;
  style?: React.CSSProperties;
  duration?: number;
  children?: React.ReactNode;
}

export const SlidePill: React.FC<SlidePillProps> = ({ group, className, style, duration = 280, children }) => {
  const ref = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    const host = el?.parentElement;
    if (!el || !host) return;
    const from = lastHost.get(group);
    lastHost.set(group, host);
    const forget = () => {
      window.setTimeout(() => { if (!host.isConnected && lastHost.get(group) === host) lastHost.delete(group); }, 0);
    };
    // First highlight, or another copy of the screen: nothing to slide from.
    if (!from || from === host || !from.isConnected || !host.parentElement?.parentElement?.contains(from) || typeof el.animate !== 'function') return forget;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return forget;
    const a = from.getBoundingClientRect();
    const b = host.getBoundingClientRect();
    if (!a.width || !b.width) return forget;
    el.animate(
      [{ transform: `translate(${a.left - b.left}px, ${a.top - b.top}px) scaleX(${a.width / b.width})` }, { transform: 'none' }],
      { duration, easing: 'cubic-bezier(0.22, 1.12, 0.36, 1)' },
    );
    return forget;
  }, [group, duration]);

  return <span ref={ref} aria-hidden className={className} style={{ ...style, transformOrigin: '0 50%' }}>{children}</span>;
};
