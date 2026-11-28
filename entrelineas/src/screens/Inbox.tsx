import { motion } from 'framer-motion';
import { useEffect } from 'react';
import { LetterArt } from '../components/art';
import { Empty, Sheet, softSpring } from '../components/ui';
import { markInboxRead, useStore } from '../lib/store';
import { goTab, pushLayer } from '../lib/nav';
import { timeAgo } from '../lib/util';

const ICON: Record<string, string> = { room_start: '📖', gift: '🎁', loan: '📚', copy: '✨', nudge: '💌', room: '🏠', finished: '🎉', achievement: '🏆' };

export default function Inbox({ open, onClose }: { open: boolean; onClose: () => void }) {
  const items = useStore((s) => s.inbox);
  useEffect(() => { if (open) { const t = setTimeout(markInboxRead, 1400); return () => clearTimeout(t); } }, [open]);
  return (
    <Sheet open={open} onClose={onClose} title="Avisos">
      {items.length === 0 ? (
        <Empty art={<LetterArt />} title="Todo tranquilo por aquí" text="Cuando tu pareja empiece a leer, te regale un libro o desbloquees un trofeo, lo verás aquí." />
      ) : (
        <div className="stack" style={{ ['--gap' as any]: '10px' }}>
          {items.map((i, n) => (
            <motion.button key={i.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ ...softSpring, delay: Math.min(n, 8) * 0.03 }} className="card-flat row press"
              style={{ width: '100%', padding: 14, gap: 12, textAlign: 'left', alignItems: 'flex-start', outline: i.read ? 'none' : '2px solid var(--pink-soft)' }}
              onClick={() => { if (i.data?.room_id) { onClose(); goTab('rooms'); setTimeout(() => pushLayer({ type: 'room', id: i.data.room_id }), 250); } else if (i.data?.book_id) { onClose(); goTab('library'); } else if (i.kind === 'achievement') { onClose(); goTab('progress'); } }}>
              <span style={{ fontSize: 26, width: 42, height: 42, borderRadius: 21, background: 'var(--surface-3)', display: 'grid', placeItems: 'center', flex: 'none' }}>{ICON[i.kind] || '💗'}</span>
              <div className="grow"><div className="t-head" style={{ fontSize: 17 }}>{i.title}</div>{i.body && <div className="t-sub">{i.body}</div>}<div className="t-cap" style={{ marginTop: 3 }}>{timeAgo(i.created_at)}</div></div>
              {!i.read && <i style={{ width: 10, height: 10, borderRadius: 5, background: 'var(--pink)', marginTop: 6 }} />}
            </motion.button>
          ))}
        </div>
      )}
    </Sheet>
  );
}
