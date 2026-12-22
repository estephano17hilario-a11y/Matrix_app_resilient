import React, { startTransition, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { hasArrived } from '@/immersion/engine';
import { pinHidden } from '@/immersion/reveal';

interface ViewContainerProps {
    isActive: boolean;
    children: React.ReactNode;
    className?: string;
    id?: string;
    /** 'plain': no z-index of its own (it would become a stacking context inside a flex parent). */
    variant?: 'default' | 'minimal' | 'plain';
}

// Inactive sections are hidden with `content-visibility: hidden` (collapsed to
// zero height) instead of `display: none`. The browser then keeps their style
// and layout, so coming back to a section costs ~1ms instead of laying the
// whole section out again (5–40ms on desktop, several times that on a phone),
// and while hidden they are skipped entirely: not styled, laid out, painted or
// hit-tested. Where content-visibility isn't supported, height 0 + overflow
// hidden still hides them.
//
// No pointer-events here on purpose: it is an INHERITED property, so toggling it
// on the container restyled every element inside the section that was arriving
// (~900 elements, 100+ ms on a phone, on the tap). A hidden section is not
// hit-testable anyway: content-visibility skips it and the 0-height box clips it.
const HIDDEN: React.CSSProperties = {
    contentVisibility: 'hidden',
    height: 0,
    overflow: 'hidden',
};

// A hidden section keeps the elements it last showed (React skips the subtree), so a tap only
// renders the section that arrives. Whatever changed meanwhile (its own isActive=false, a habit
// completed elsewhere, data from the server) is rendered as a low-priority update once things have
// been quiet for a moment: the section is then already up to date when it is opened, instead of
// redrawing itself on the tap.
const SETTLE_MS = 450;

// Warm-up: a section that was never shown (or whose content changed while it was
// hidden) has not been styled or laid out, so its next visit paid for all of it on
// the tap. Once the app is idle, each of those sections is laid out, one per idle
// period (still collapsed and unpainted), and hidden again. content-visibility keeps
// that work, so opening the section only has to paint what is on screen.
const warmQueue = new Set<HTMLElement>();
let warming = false;
const whenIdle = (cb: () => void) => {
    const ric = (window as any).requestIdleCallback as ((cb: () => void, o?: { timeout: number }) => number) | undefined;
    if (ric) ric(cb, { timeout: 1500 }); else window.setTimeout(cb, 300);
};

// Never while a finger is on the glass or a scroll is gliding: that work would land
// in the middle of the movement.
let busyUntil = 0;
if (typeof window !== 'undefined') {
    const quiet = (ms: number) => () => { busyUntil = Math.max(busyUntil, performance.now() + ms); };
    window.addEventListener('touchstart', quiet(700), { passive: true, capture: true });
    window.addEventListener('touchmove', quiet(700), { passive: true, capture: true });
    window.addEventListener('scroll', quiet(500), { passive: true, capture: true });
}
/** Runs `cb` once the app is idle and nobody is touching or scrolling it. */
const whenCalm = (cb: () => void) => {
    const wait = busyUntil - performance.now();
    if (wait > 0) window.setTimeout(() => whenCalm(cb), wait + 50);
    else whenIdle(() => { if (busyUntil > performance.now()) whenCalm(cb); else cb(); });
};

// Animations inside a hidden section keep ticking on the main thread (bulbs, flames, pulses, shop
// lights…) although nothing of it is on screen: a whole frame of work per tick on a phone. They are
// paused while the section is hidden and resumed the moment it comes back. This is done
// through the Web Animations API on purpose: a CSS rule such as [data-view-active=false] * would
// restyle every element of the section when it arrives.
const pausedIn = new WeakMap<HTMLElement, Animation[]>();
const pauseAnimations = (root: HTMLElement, loopsOnly = false) => {
    if (typeof root.getAnimations !== 'function' || root.dataset.viewActive !== 'false') return;
    const paused = (pausedIn.get(root) || []).filter(a => a.playState === 'paused');
    root.getAnimations({ subtree: true }).forEach(a => {
        if (a.playState !== 'running') return;
        // An entrance that nobody saw is simply over: paused, the section would open with its first
        // cards missing and fade them in then.
        const end = a.effect?.getComputedTiming().endTime;
        if (typeof end === 'number' && Number.isFinite(end)) {
            if (loopsOnly) return;
            try { a.finish(); } catch { /* removed */ }
            return;
        }
        a.pause();
        paused.push(a);
    });
    pausedIn.set(root, paused);
};
const resumeAnimations = (root: HTMLElement) => {
    pausedIn.get(root)?.forEach(a => { try { a.play(); } catch { /* finished or removed */ } });
    pausedIn.delete(root);
};

const pumpWarmup = () => {
    warming = false;
    const el = warmQueue.values().next().value as HTMLElement | undefined;
    if (el) warmQueue.delete(el);
    if (el && el.isConnected && el.dataset.viewActive === 'false') {
        pinHidden(el);
        // At its real height (sections with full-height layouts depend on it);
        // restored before anything is painted.
        el.style.contentVisibility = 'visible';
        el.style.height = '';
        void el.offsetHeight; // lay the section out now, while nothing else is happening
        // Being styled is what starts its CSS animations.
        if (hasArrived()) pauseAnimations(el);
        el.style.contentVisibility = 'hidden';
        el.style.height = '0px';
    }
    if (warmQueue.size) scheduleWarmup();
};
const scheduleWarmup = () => {
    if (warming) return;
    warming = true;
    // Behind the boot splash nothing is visible yet: warm everything right
    // away. After it, only in idle time.
    if (!hasArrived()) window.setTimeout(pumpWarmup, 0); else whenCalm(pumpWarmup);
};
const warmUp = (el: HTMLElement) => { warmQueue.add(el); scheduleWarmup(); };

// How long the content of a hidden section must stay unchanged before it is warmed again.
const REWARM_MS = 700;
const REWARM_GAP_MS = 3000; // and never more often than this

export const ViewContainer = React.memo(({ isActive, children, className = "", id, variant = 'default' }: ViewContainerProps) => {
    const zIndex = variant === 'plain' ? undefined : variant === 'minimal' ? 20 : 10;
    const [, catchUp] = useState(0);
    const shown = useRef<React.ReactNode>(children);
    if (isActive) shown.current = children;
    const el = useRef<HTMLDivElement>(null);

    // While hidden: warm at once, and again whenever its content changes (lazy parts mounting, data
    // arriving from the server, its own low-priority update after being left).
    useEffect(() => {
        const root = el.current;
        if (isActive || !root) return;
        warmUp(root);
        if (typeof MutationObserver === 'undefined') return;
        let timer = 0;
        let last = performance.now();
        const mo = new MutationObserver(() => {
            window.clearTimeout(timer);
            const wait = hasArrived() ? Math.max(REWARM_MS, last + REWARM_GAP_MS - performance.now()) : 60;
            timer = window.setTimeout(() => { last = performance.now(); warmUp(root); }, wait);
        });
        mo.observe(root, { childList: true, subtree: true });
        return () => { mo.disconnect(); window.clearTimeout(timer); warmQueue.delete(root); };
    }, [isActive]);

    useLayoutEffect(() => { if (isActive && el.current) resumeAnimations(el.current); }, [isActive]);
    useEffect(() => {
        const root = el.current;
        if (isActive || !root) return;
        let cancelled = false;
        // Its loops stop with the frame that hides it: unpainted, each one would tick on the main thread
        // for as long as the next section is arriving.
        const frame = requestAnimationFrame(() => pauseAnimations(root, true));
        // The rest after it settled, when the phone is idle (a section never shown only has animations once styled).
        const timer = window.setTimeout(() => whenCalm(() => { if (!cancelled) pauseAnimations(root); }), SETTLE_MS + 600);
        return () => { cancelled = true; cancelAnimationFrame(frame); window.clearTimeout(timer); };
    }, [isActive]);

    useEffect(() => {
        if (isActive || shown.current === children) return;
        // After the glide, and only once the phone is idle, so this render
        // never lands in the middle of the travel.
        let cancelled = false;
        const timer = window.setTimeout(() => {
            whenCalm(() => {
                if (cancelled) return;
                shown.current = children;
                startTransition(() => catchUp(n => n + 1));
            });
        }, SETTLE_MS);
        return () => { cancelled = true; window.clearTimeout(timer); };
    }, [isActive, children]);

    return (
        <div
            ref={el}
            id={id}
            className={`${className} w-full`}
            data-view-active={isActive ? 'true' : 'false'}
            style={isActive ? { display: 'block', zIndex } : { display: 'block', zIndex, ...HIDDEN }}
            aria-hidden={isActive ? undefined : true}
        >
            {shown.current}
        </div>
    );
});
