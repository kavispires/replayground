import type { CustomerArchetype } from '../engine/types';

const SKINS = ['#F6D2B8', '#E8B48F', '#C98E66', '#9C6644', '#F2C9A0'];
const HAIRS = ['#3B2A20', '#7A4A2A', '#D9A441', '#1E1E24', '#B5523B', '#8C8C99'];
const SHIRTS = ['#4C8BF5', '#3FAE6B', '#F59E0B', '#A855F7', '#14B8A6', '#EF4444'];
const LINE = 'rgba(30,20,20,0.55)';

function Eyes({ y = -1, closed = false }: { y?: number; closed?: boolean }) {
  if (closed) {
    return (
      <path
        d={`M-6 ${y} q2 2 4 0 M2 ${y} q2 2 4 0`}
        stroke="#2B1D1D"
        strokeWidth="1.4"
        fill="none"
        strokeLinecap="round"
      />
    );
  }
  return (
    <g fill="#2B1D1D">
      <circle cx="-4" cy={y} r="1.5" />
      <circle cx="4" cy={y} r="1.5" />
    </g>
  );
}

function Smile({ y = 5, wide = false }: { y?: number; wide?: boolean }) {
  return (
    <path
      d={wide ? `M-5 ${y} Q0 ${y + 5} 5 ${y}` : `M-3 ${y} Q0 ${y + 3} 3 ${y}`}
      stroke="#7A2E2E"
      strokeWidth="1.5"
      fill="none"
      strokeLinecap="round"
    />
  );
}

function Body({ color }: { color: string }) {
  return <path d="M-14 20 Q-14 9 0 9 Q14 9 14 20 Z" fill={color} stroke={LINE} strokeWidth="1" />;
}

function Head({ skin }: { skin: string }) {
  return <circle cy="-2" r="10" fill={skin} stroke={LINE} strokeWidth="1" />;
}

/** Customer portrait drawn in a 40×40 box centered on the origin. */
export function Portrait({ archetype, variant = 0 }: { archetype: CustomerArchetype; variant?: number }) {
  const skin = SKINS[variant % SKINS.length];
  const hair = HAIRS[(variant * 7) % HAIRS.length];
  const shirt = SHIRTS[(variant * 3) % SHIRTS.length];
  switch (archetype) {
    case 'regular_a':
      return (
        <g>
          <Body color={shirt} />
          <Head skin={skin} />
          <path d="M-10 -4 Q-10 -13 0 -13 Q10 -13 10 -4 Q6 -9 0 -9 Q-6 -9 -10 -4 Z" fill={hair} />
          <Eyes />
          <Smile />
        </g>
      );
    case 'regular_b':
      return (
        <g>
          <Body color={shirt} />
          <Head skin={skin} />
          <path d="M-11 -2 Q-12 -14 0 -14 Q12 -14 11 -2 L9 -6 Q0 -12 -9 -6 Z" fill={hair} />
          <path d="M-8 2 Q0 12 8 2 Q8 8 0 10 Q-8 8 -8 2 Z" fill={hair} opacity="0.9" />
          <Eyes />
          <Smile y={3} wide />
        </g>
      );
    case 'movie_star':
      return (
        <g>
          <Body color="#E11D48" />
          <path d="M-12 6 Q-14 -14 0 -14 Q14 -14 12 6 Q8 -2 0 -4 Q-8 -2 -12 6 Z" fill="#F7D774" />
          <Head skin={skin} />
          <path d="M-10 -5 Q0 -15 10 -5 Q4 -10 -10 -5 Z" fill="#F7D774" />
          <rect x="-9" y="-4" width="7" height="4.5" rx="2" fill="#1E1E24" />
          <rect x="2" y="-4" width="7" height="4.5" rx="2" fill="#1E1E24" />
          <path d="M-2 -2 L2 -2" stroke="#1E1E24" strokeWidth="1.2" />
          <Smile y={4} wide />
          <path
            d="M12 -15 L13.5 -11.5 L17 -11 L14.3 -8.7 L15 -5 L12 -7 L9 -5 L9.7 -8.7 L7 -11 L10.5 -11.5 Z"
            fill="#FDE047"
            stroke="#CA8A04"
            strokeWidth="0.6"
          />
        </g>
      );
    case 'banker':
      return (
        <g>
          <Body color="#1F2937" />
          <path d="M-3 9 L0 16 L3 9 Z" fill="#B91C1C" />
          <Head skin={skin} />
          <rect x="-8" y="-22" width="16" height="12" rx="1.5" fill="#111827" />
          <rect x="-12" y="-11" width="24" height="3" rx="1.5" fill="#111827" />
          <rect x="-8" y="-14" width="16" height="2.5" fill="#B45309" />
          <Eyes />
          <circle cx="4" cy="-1" r="3.2" fill="none" stroke="#CA8A04" strokeWidth="1" />
          <path d="M-6 3 Q-3 1 0 3 Q3 1 6 3 Q3 5 0 4 Q-3 5 -6 3 Z" fill="#6B4F3A" />
        </g>
      );
    case 'monk':
      return (
        <g>
          <Body color="#EA7A1A" />
          <path d="M-14 20 L-4 9 L4 9 L-6 20 Z" fill="#C2410C" />
          <Head skin={skin} />
          <ellipse cx="-4" cy="-9" rx="3" ry="1.4" fill="#fff" opacity="0.35" />
          <Eyes closed />
          <Smile y={4} />
          <circle cy="9" r="1.2" fill="#7C2D12" />
        </g>
      );
    case 'gossip':
      return (
        <g>
          <Body color="#DB2777" />
          {[
            [-10, -8],
            [-6, -12],
            [0, -13],
            [6, -12],
            [10, -8],
            [-11, -2],
            [11, -2],
          ].map(([x, y]) => (
            <circle key={`${x}${y}`} cx={x} cy={y} r="4.5" fill="#F472B6" />
          ))}
          <Head skin={skin} />
          <Eyes />
          <ellipse cy="5" rx="3" ry="2" fill="#BE185D" />
          <rect x="10" y="-6" width="5" height="10" rx="1.5" fill="#334155" transform="rotate(15 12 -1)" />
        </g>
      );
    case 'clown':
      return (
        <g>
          <Body color="#7C3AED" />
          <circle cx="-8" cy="12" r="2" fill="#FDE047" />
          <circle cx="8" cy="12" r="2" fill="#22D3EE" />
          <circle cx="-11" cy="-6" r="5" fill="#F97316" />
          <circle cx="11" cy="-6" r="5" fill="#22C55E" />
          <circle cy="-2" r="10" fill="#FFFFFF" stroke={LINE} strokeWidth="1" />
          <path d="M-6 -6 L-2 -2 M-2 -6 L-6 -2" stroke="#2563EB" strokeWidth="0.8" />
          <Eyes />
          <circle cy="2" r="3" fill="#EF4444" />
          <path d="M-6 5 Q0 11 6 5" stroke="#DC2626" strokeWidth="2" fill="none" strokeLinecap="round" />
          <path d="M-3 -12 L0 -20 L3 -12 Z" fill="#FDE047" />
        </g>
      );
    case 'crank_caller':
      return (
        <g>
          <Body color="#4C1D95" />
          <Head skin="#C7A3E0" />
          <path d="M-10 -6 L-12 -15 L-5 -10 Z M10 -6 L12 -15 L5 -10 Z" fill="#6D28D9" />
          <path d="M-7 -4 L-2 -2 M7 -4 L2 -2" stroke="#2B1D1D" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="-4" cy="0" r="1.3" fill="#2B1D1D" />
          <circle cx="4" cy="0" r="1.3" fill="#2B1D1D" />
          <path d="M-6 4 Q0 10 6 4 Z" fill="#fff" stroke="#2B1D1D" strokeWidth="1" />
          <rect x="-16" y="-6" width="5" height="11" rx="1.5" fill="#F43F5E" transform="rotate(-15 -13 0)" />
        </g>
      );
    case 'thief':
      return (
        <g>
          <Body color="#111827" />
          <path d="M-12 12 L12 12" stroke="#F9FAFB" strokeWidth="2" strokeDasharray="4 3" />
          <Head skin={skin} />
          <path d="M-11 -4 Q-11 -15 0 -15 Q11 -15 11 -4 Z" fill="#111827" />
          <path d="M-10 -9 L10 -9" stroke="#EF4444" strokeWidth="2" />
          <rect x="-11" y="-4" width="22" height="6" rx="3" fill="#111827" />
          <circle cx="-4" cy="-1" r="1.6" fill="#F9FAFB" />
          <circle cx="4" cy="-1" r="1.6" fill="#F9FAFB" />
          <path d="M-3 5 Q0 3 3 5" stroke="#7A2E2E" strokeWidth="1.4" fill="none" strokeLinecap="round" />
        </g>
      );
    case 'graffiti_artist':
      return (
        <g>
          <Body color="#16A34A" />
          <path d="M-12 4 Q-13 -15 0 -15 Q13 -15 12 4 L9 4 Q9 -9 0 -9 Q-9 -9 -9 4 Z" fill="#15803D" />
          <Head skin={skin} />
          <path d="M-9 -6 Q0 -12 9 -6 Q9 -11 0 -12 Q-9 -11 -9 -6 Z" fill="#15803D" />
          <Eyes />
          <path d="M-4 5 Q0 7 5 3" stroke="#7A2E2E" strokeWidth="1.5" fill="none" strokeLinecap="round" />
          <rect x="11" y="-3" width="5" height="11" rx="1.5" fill="#F59E0B" />
          <rect x="12" y="-6" width="3" height="3" fill="#64748B" />
          <circle cx="17" cy="-8" r="1.2" fill="#EC4899" />
          <circle cx="19" cy="-5" r="1" fill="#22D3EE" />
        </g>
      );
    case 'policeman':
      return (
        <g>
          <Body color="#1D4ED8" />
          <circle cx="-5" cy="14" r="2" fill="#FDE047" />
          <Head skin={skin} />
          <path d="M-11 -7 Q-11 -16 0 -16 Q11 -16 11 -7 Z" fill="#1E3A8A" />
          <rect x="-12" y="-8" width="24" height="3" rx="1.5" fill="#111827" />
          <path d="M0 -14 L2 -11 L0 -9 L-2 -11 Z" fill="#FDE047" />
          <Eyes y={0} />
          <path d="M-5 4 Q0 2 5 4" stroke="#3B2A20" strokeWidth="2" fill="none" strokeLinecap="round" />
        </g>
      );
  }
}

export function PortraitIcon({
  archetype,
  size = 40,
  className,
}: {
  archetype: CustomerArchetype;
  size?: number;
  className?: string;
}) {
  return (
    <svg width={size} height={size} viewBox="-20 -20 40 40" className={className} aria-hidden="true">
      <Portrait archetype={archetype} variant={1} />
    </svg>
  );
}
