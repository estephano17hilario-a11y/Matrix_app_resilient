import { useEffect, useRef } from 'react';

type Handler = () => boolean;
const stack: Handler[] = [];

/**
 * Android's back button, for layers that open inside a creator: whatever opened last answers first.
 * `onBack` returns true when it used the press (closed itself, went one block back).
 */
export const useModalBack = (isOpen: boolean, onBack: Handler) => {
    const latest = useRef(onBack);
    latest.current = onBack;
    useEffect(() => {
        if (!isOpen) return;
        const handler: Handler = () => latest.current();
        stack.push(handler);
        return () => { stack.splice(stack.indexOf(handler), 1); };
    }, [isOpen]);
};

let usedAt = 0;

/** True when an open layer took care of the press. One press reaches every listener of the native
 *  button, so for the next moment the answer stays the same: it must not close two layers. */
export const runModalBack = (): boolean => {
    const now = performance.now();
    if (usedAt && now - usedAt < 60) return true;
    for (let i = stack.length - 1; i >= 0; i--) if (stack[i]()) { usedAt = now; return true; }
    return false;
};
