import { AnimatePresence, motion, useDragControls, useReducedMotion } from 'framer-motion';
import { Check, Lock, X } from 'lucide-react';
import { ReactNode, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Book, coverUrl } from '../lib/api';
import { dismissToast, useStore } from '../lib/store';
import { TONE, cx } from '../lib/util';
import { haptic } from '../lib/fx';

export const spring = { type: 'spring', stiffness: 420, damping: 34, mass: 0.9 } as const;
export const softSpring = { type: 'spring', stiffness: 260, damping: 26, mass: 1 } as const;

// ───────── portada de libro
export function BookCover({ book, width = 140, progress, status, className, style, tilt = true }: {
  book: Pick<Book, 'id' | 'title' | 'author' | 'has_cover' | 'color'> & { pages?: number };
  width?: number | string; progress?: number; status?: 'finished' | 'lent' | 'borrowed'; className?: string; style?: React.CSSProperties; tilt?: boolean;
}) {
  const t = TONE[book.color] || TONE.rosa;
  const [imgOk, setImgOk] = useState(true);
  return (
    <div className={cx('bk', tilt && 'bk-tilt', className)} style={{ width, aspectRatio: '2 / 3', ...style }}>
      <div className="bk-face" style={{ background: `linear-gradient(155deg, ${t.main}, ${t.deep})` }}>
        {book.has_cover && imgOk ? (
          <img src={coverUrl(book.id)} alt="" draggable={false} loading="lazy" onError={() => setImgOk(false)} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
        ) : (
          <div className="bk-art">
            <svg viewBox="0 0 100 60" width="46%" style={{ opacity: 0.9 }}><path d="M50 52C26 36 14 26 14 15a12 12 0 0 1 22-6.5A12 12 0 0 1 50 16a12 12 0 0 1 14-7.5A12 12 0 0 1 86 15c0 11-12 21-36 37Z" fill="rgba(255,255,255,.92)" /></svg>
            <b className="clamp2">{book.title}</b>
            {book.author && <small className="ellip">{book.author}</small>}
          </div>
        )}
        <i className="bk-spine" />
        {progress !== undefined && progress > 0 && progress < 1 && <i className="bk-prog"><u style={{ width: `${Math.round(progress * 100)}%` }} /></i>}
        {status === 'finished' && <span className="bk-badge" style={{ background: 'var(--mint)' }}><Check size={14} strokeWidth={3.4} /></span>}
        {(status === 'lent' || status === 'borrowed') && (
          <span className="bk-lock"><Lock size={22} strokeWidth={2.4} /></span>
        )}
      </div>
    </div>
  );
}

// ───────── hoja inferior
export function Sheet({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  const controls = useDragControls();
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    const prev = document.activeElement as HTMLElement | null;
    setTimeout(() => ref.current?.focus(), 30);
    return () => { window.removeEventListener('keydown', k); prev?.focus?.(); };
  }, [open, onClose]);
  return createPortal(
    <AnimatePresence>
      {open && (
        <>
          <motion.div key="scrim" className="scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }} onClick={onClose} />
          <div key="layer" className="sheet-layer">
            <motion.div
              ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={title ? id : undefined} className="sheet"
              drag="y" dragControls={controls} dragListener={false} dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0.03, bottom: 0.7 }}
              onDragEnd={(_, i) => { if (i.offset.y > 120 || i.velocity.y > 700) onClose(); }}
              initial={{ y: '105%' }} animate={{ y: 0 }} exit={{ y: '105%' }} transition={{ type: 'spring', stiffness: 380, damping: 38, mass: 0.9 }}
            >
              <div className="sheet-grab" onPointerDown={(e) => controls.start(e)} style={{ touchAction: 'none', cursor: 'grab' }} />
              {title && <div className="row" style={{ padding: '4px 20px 10px' }} onPointerDown={(e) => controls.start(e)}><h2 id={id} className="t-title grow">{title}</h2><button className="icon-btn flat" aria-label="Cerrar" onClick={onClose}><X size={22} /></button></div>}
              <div className="sheet-body">{children}</div>
              {footer && <div style={{ padding: '10px 20px calc(var(--sab) + 18px)', borderTop: '1px solid var(--line)' }}>{footer}</div>}
            </motion.div>
          </div>
        </>
      )}
    </AnimatePresence>,
    document.body
  );
}

// ───────── toasts
export function Toasts() {
  const toasts = useStore((s) => s.toasts);
  return (
    <div className="toast-wrap" aria-live="polite">
      <AnimatePresence initial={false}>
        {toasts.map((t) => (
          <motion.div
            key={t.id} layout className="toast" role="status" onClick={() => { t.onTap?.(); dismissToast(t.id); }} style={{ cursor: t.onTap ? 'pointer' : 'default' }}
            initial={{ y: -80, opacity: 0, scale: 0.85 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: -60, opacity: 0, scale: 0.9, transition: { duration: 0.22 } }}
            transition={{ type: 'spring', stiffness: 460, damping: 30 }}
            drag="y" dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0.6, bottom: 0 }} onDragEnd={(_, i) => i.offset.y < -24 && dismissToast(t.id)}
          >
            <span className="ti" style={{ fontSize: 20 }}>{t.icon || '💗'}</span>
            <div className="grow"><b>{t.title}</b>{t.body && <small>{t.body}</small>}</div>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

// ───────── controles
export function Segmented<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[] }) {
  const idx = Math.max(0, options.findIndex((o) => o.value === value));
  return (
    <div className="seg" role="group">
      <motion.i className="seg-thumb" initial={false} animate={{ left: `calc(4px + ${idx} * (100% - 8px) / ${options.length})`, width: `calc((100% - 8px) / ${options.length})` }} transition={spring} />
      {options.map((o) => <button key={o.value} aria-pressed={o.value === value} onClick={() => { if (o.value !== value) { haptic('select'); onChange(o.value); } }}>{o.label}</button>)}
    </div>
  );
}

export function Field({ label, error, ...p }: { label: string; error?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <label className="field" htmlFor={id}>
      <span>{label}</span>
      <input id={id} className={cx('input', error && 'err')} aria-invalid={!!error} {...p} />
      {error && <div className="field-err" role="alert">{error}</div>}
    </label>
  );
}

export function Spinner({ size = 22 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" style={{ animation: 'spin 0.8s linear infinite' }}><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeOpacity=".25" strokeWidth="3" /><path d="M21 12a9 9 0 0 0-9-9" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /></svg>;
}

export function Empty({ art, title, text, action }: { art: ReactNode; title: string; text: string; action?: ReactNode }) {
  return (
    <div style={{ textAlign: 'center', padding: '28px 12px', display: 'grid', justifyItems: 'center', gap: 10 }}>
      <div style={{ animation: 'bob 4.5s ease-in-out infinite' }}>{art}</div>
      <h3 className="t-title" style={{ marginTop: 6 }}>{title}</h3>
      <p className="muted" style={{ maxWidth: 320, fontWeight: 600 }}>{text}</p>
      {action && <div style={{ marginTop: 10 }}>{action}</div>}
    </div>
  );
}

// consejos de primer uso (tutorial contextual); cada uno se cierra y no vuelve
export function Tip({ id, icon, title, children }: { id: string; icon: ReactNode; title: string; children: ReactNode }) {
  const key = `el.tip.${id}`;
  const [open, setOpen] = useState(() => !localStorage.getItem(key));
  const reduce = useReducedMotion();
  return (
    <AnimatePresence>
      {open && (
        <motion.div initial={reduce ? false : { opacity: 0, y: 10, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, height: 0, marginBottom: 0, scale: 0.96 }} transition={softSpring}
          className="row" style={{ background: 'var(--butter-soft)', borderRadius: 24, padding: '14px 14px 14px 16px', marginBottom: 16, alignItems: 'flex-start', gap: 12 }}>
          <span style={{ fontSize: 26, lineHeight: 1 }}>{icon}</span>
          <div className="grow"><b className="display" style={{ fontSize: 17, display: 'block', color: 'color-mix(in oklab, var(--butter) 30%, var(--ink))' }}>{title}</b><span style={{ fontWeight: 600, fontSize: 14.5, color: 'var(--ink-2)' }}>{children}</span></div>
          <button className="icon-btn flat" style={{ width: 36, height: 36 }} aria-label="Entendido" onClick={() => { localStorage.setItem(key, '1'); setOpen(false); }}><X size={18} /></button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
export const resetTips = () => Object.keys(localStorage).filter((k) => k.startsWith('el.tip.')).forEach((k) => localStorage.removeItem(k));

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button role="switch" aria-checked={on} aria-label={label} onClick={() => { haptic('select'); onChange(!on); }}
      style={{ width: 54, height: 32, borderRadius: 16, padding: 3, flex: 'none', background: on ? 'var(--mint)' : 'var(--surface-3)', transition: 'background .25s', display: 'flex', justifyContent: on ? 'flex-end' : 'flex-start' }}>
      <motion.i layout transition={spring} style={{ width: 26, height: 26, borderRadius: 13, background: '#fff', boxShadow: '0 2px 5px rgba(40,20,90,.28)' }} />
    </button>
  );
}
