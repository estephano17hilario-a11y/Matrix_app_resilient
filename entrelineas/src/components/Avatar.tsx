import { memo } from 'react';
import type { AvatarKind, Tone } from '../lib/api';
import { TONE } from '../lib/util';

const Eyes = ({ y = 56, dx = 12, r = 3.6 }) => (
  <g className="av-eyes" style={{ transformOrigin: `50px ${y}px`, animation: 'blink 5s infinite' }}>
    <circle cx={50 - dx} cy={y} r={r} fill="#2a2347" /><circle cx={50 + dx} cy={y} r={r} fill="#2a2347" />
    <circle cx={50 - dx + 1.2} cy={y - 1.3} r={r * 0.33} fill="#fff" /><circle cx={50 + dx + 1.2} cy={y - 1.3} r={r * 0.33} fill="#fff" />
  </g>
);
const Blush = ({ y = 66, dx = 20 }) => (
  <g fill="#ff7da8" opacity=".5"><ellipse cx={50 - dx} cy={y} rx="5.2" ry="3.2" /><ellipse cx={50 + dx} cy={y} rx="5.2" ry="3.2" /></g>
);
const Smile = ({ y = 66 }) => <path d={`M44.5 ${y} q2.7 3.4 5.5 0 q2.8 3.4 5.5 0`} fill="none" stroke="#2a2347" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />;

function Animal({ kind }: { kind: AvatarKind }) {
  switch (kind) {
    case 'gato': return (<g>
      <path d="M22 44 L24 14 L45 30 Z" fill="#ffc98f" /><path d="M78 44 L76 14 L55 30 Z" fill="#ffc98f" />
      <path d="M27 36 L28 21 L39 30 Z" fill="#ff9fb8" /><path d="M73 36 L72 21 L61 30 Z" fill="#ff9fb8" />
      <ellipse cx="50" cy="59" rx="31" ry="27" fill="#ffd9a8" />
      <path d="M40 34 q2 6 0 10 M50 32 q0 7 0 11 M60 34 q-2 6 0 10" stroke="#f0a95e" strokeWidth="3" strokeLinecap="round" fill="none" />
      <Eyes /><ellipse cx="50" cy="63" rx="2.6" ry="2" fill="#ff7da8" /><Smile y={66.5} /><Blush />
      <g stroke="#b88a5a" strokeWidth="1.5" strokeLinecap="round"><path d="M18 62 l-9 -2 M18 67 l-9 2 M82 62 l9 -2 M82 67 l9 2" /></g></g>);
    case 'conejo': return (<g>
      <ellipse cx="35" cy="26" rx="9" ry="22" fill="#fff" transform="rotate(-8 35 26)" /><ellipse cx="65" cy="26" rx="9" ry="22" fill="#fff" transform="rotate(8 65 26)" />
      <ellipse cx="35" cy="27" rx="4.4" ry="16" fill="#ffb3cc" transform="rotate(-8 35 27)" /><ellipse cx="65" cy="27" rx="4.4" ry="16" fill="#ffb3cc" transform="rotate(8 65 27)" />
      <ellipse cx="50" cy="60" rx="30" ry="26" fill="#fff" /><Eyes y={58} /><ellipse cx="50" cy="64" rx="2.6" ry="2" fill="#ff7da8" /><Smile y={67} /><Blush y={67} />
      <rect x="47.4" y="68.8" width="5.2" height="5" rx="1.6" fill="#fff" stroke="#e5dff7" strokeWidth="1" /></g>);
    case 'oso': return (<g>
      <circle cx="27" cy="33" r="11" fill="#c98f5b" /><circle cx="73" cy="33" r="11" fill="#c98f5b" /><circle cx="27" cy="33" r="5.6" fill="#e7b88a" /><circle cx="73" cy="33" r="5.6" fill="#e7b88a" />
      <ellipse cx="50" cy="59" rx="31" ry="27" fill="#c98f5b" /><ellipse cx="50" cy="68" rx="14" ry="10.5" fill="#f1d3b3" />
      <Eyes y={54} /><ellipse cx="50" cy="63.5" rx="4.4" ry="3.2" fill="#4a3426" /><path d="M50 66.5 v3 M45.5 70.5 q4.5 3.4 9 0" stroke="#4a3426" strokeWidth="1.8" fill="none" strokeLinecap="round" /><Blush y={62} dx={24} /></g>);
    case 'rana': return (<g>
      <ellipse cx="50" cy="62" rx="33" ry="25" fill="#7fd99a" />
      <circle cx="31" cy="38" r="13" fill="#7fd99a" /><circle cx="69" cy="38" r="13" fill="#7fd99a" />
      <circle cx="31" cy="38" r="8.4" fill="#fff" /><circle cx="69" cy="38" r="8.4" fill="#fff" />
      <circle cx="32.5" cy="39" r="4.6" fill="#2a2347" /><circle cx="67.5" cy="39" r="4.6" fill="#2a2347" /><circle cx="34" cy="37.2" r="1.5" fill="#fff" /><circle cx="69" cy="37.2" r="1.5" fill="#fff" />
      <path d="M33 66 q17 14 34 0" fill="none" stroke="#2a2347" strokeWidth="2.2" strokeLinecap="round" /><Blush y={64} dx={25} />
      <circle cx="46" cy="55" r="1.2" fill="#3da35d" /><circle cx="54" cy="55" r="1.2" fill="#3da35d" /></g>);
    case 'panda': return (<g>
      <circle cx="26" cy="32" r="11" fill="#2a2347" /><circle cx="74" cy="32" r="11" fill="#2a2347" />
      <ellipse cx="50" cy="59" rx="31" ry="27" fill="#fff" />
      <ellipse cx="36" cy="55" rx="8.5" ry="10.5" fill="#2a2347" transform="rotate(18 36 55)" /><ellipse cx="64" cy="55" rx="8.5" ry="10.5" fill="#2a2347" transform="rotate(-18 64 55)" />
      <circle cx="37" cy="54" r="3.3" fill="#fff" /><circle cx="63" cy="54" r="3.3" fill="#fff" /><circle cx="37.6" cy="54.2" r="1.7" fill="#2a2347" /><circle cx="62.4" cy="54.2" r="1.7" fill="#2a2347" />
      <ellipse cx="50" cy="64" rx="4" ry="3" fill="#2a2347" /><path d="M44.5 69 q5.5 4 11 0" stroke="#2a2347" strokeWidth="1.9" fill="none" strokeLinecap="round" /><Blush y={68} dx={25} /></g>);
    case 'zorro': return (<g>
      <path d="M20 46 L22 12 L45 30 Z" fill="#ff9a5c" /><path d="M80 46 L78 12 L55 30 Z" fill="#ff9a5c" />
      <path d="M26 36 L26.6 19 L38 29 Z" fill="#3a2a40" /><path d="M74 36 L73.4 19 L62 29 Z" fill="#3a2a40" />
      <ellipse cx="50" cy="59" rx="32" ry="27" fill="#ff9a5c" />
      <path d="M18 62 Q30 52 50 70 Q70 52 82 62 Q74 84 50 85 Q26 84 18 62Z" fill="#fff" />
      <Eyes y={55} dx={13} /><ellipse cx="50" cy="69.5" rx="3.6" ry="2.7" fill="#2a2347" /><Blush y={64} dx={25} /></g>);
    case 'pollito': return (<g>
      <path d="M44 33 q-2 -9 -6 -11 M50 32 q0 -10 0 -13 M56 33 q2 -9 6 -11" stroke="#ffd23d" strokeWidth="4" strokeLinecap="round" fill="none" />
      <circle cx="50" cy="58" r="30" fill="#ffe066" /><Eyes y={53} dx={13} />
      <path d="M43.5 60 Q50 55.5 56.5 60 Q50 68.5 43.5 60Z" fill="#ff9a3d" /><Blush y={63} dx={24} /></g>);
    case 'koala': return (<g>
      <circle cx="22" cy="40" r="15" fill="#bdb7d1" /><circle cx="78" cy="40" r="15" fill="#bdb7d1" /><circle cx="22" cy="40" r="8" fill="#f3effa" /><circle cx="78" cy="40" r="8" fill="#f3effa" />
      <ellipse cx="50" cy="58" rx="30" ry="27" fill="#bdb7d1" /><Eyes y={52} dx={13} /><ellipse cx="50" cy="62" rx="7.2" ry="9.4" fill="#4a4458" /><ellipse cx="48" cy="58.5" rx="2" ry="1.4" fill="#fff" opacity=".55" />
      <Blush y={64} dx={24} /></g>);
  }
}

export const Avatar = memo(function Avatar({ kind, tone, size = 44, online, ring, className }: { kind: AvatarKind; tone: Tone; size?: number; online?: boolean | null; ring?: boolean; className?: string }) {
  const t = TONE[tone] || TONE.rosa;
  return (
    <span className={className} style={{ position: 'relative', display: 'inline-block', width: size, height: size, flex: 'none' }} role="img" aria-label={`Avatar ${kind}`}>
      <svg viewBox="0 0 100 100" width={size} height={size} style={{ display: 'block', borderRadius: '50%', overflow: 'hidden', boxShadow: ring ? `0 0 0 3px var(--bg), 0 0 0 5.5px ${t.main}` : undefined }}>
        <circle cx="50" cy="50" r="50" fill={t.soft} />
        <circle cx="50" cy="50" r="50" fill={t.main} opacity=".28" />
        <Animal kind={kind} />
      </svg>
      {online !== undefined && online !== null && <i className={`ring-dot${online ? ' on' : ''}`} style={{ width: size * 0.28, height: size * 0.28 }} />}
    </span>
  );
});
