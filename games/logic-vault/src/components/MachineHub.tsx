import { VERIFIER_LABELS } from '../engine/generator';
import type { QuestionRecord, VerifierLabel } from '../engine/types';

interface Props {
  active: readonly VerifierLabel[];
  answers: readonly QuestionRecord[];
  slotsLeft: number;
  slotsTotal: number;
}

/** The hexagonal "machine": one segment per verifier, lit with this round's answers. */
export function MachineHub({ active, answers, slotsLeft, slotsTotal }: Props) {
  const center = 100;
  const radius = 88;
  const corner = (index: number) => {
    const angle = (Math.PI / 3) * index - Math.PI / 2 - Math.PI / 6;
    return [center + radius * Math.cos(angle), center + radius * Math.sin(angle)] as const;
  };
  return (
    <figure className="flex flex-col items-center gap-2" aria-label="Machine status for this round">
      <svg viewBox="0 0 200 200" className="size-40 drop-shadow-lg sm:size-44" role="img">
        <title>Verifier answers this round</title>
        <polygon
          points={VERIFIER_LABELS.map((_, i) => corner(i).join(',')).join(' ')}
          fill="#dfe3e6"
          stroke="#b9c0c6"
          strokeWidth="6"
        />
        {VERIFIER_LABELS.map((label, index) => {
          const [x1, y1] = corner(index);
          const [x2, y2] = corner(index + 1);
          const answer = answers.find((a) => a.verifier === label);
          const enabled = active.includes(label);
          const fill = !enabled ? '#3a4656' : answer ? (answer.passed ? '#43a047' : '#e65100') : '#1d2a3a';
          const tx = (center * 1.0 + (x1 + x2) * 0.9) / 2.8;
          const ty = (center * 1.0 + (y1 + y2) * 0.9) / 2.8;
          return (
            <g key={label}>
              <polygon
                points={`${center},${center} ${x1},${y1} ${x2},${y2}`}
                fill={fill}
                stroke="#dfe3e6"
                strokeWidth="3"
              />
              <text
                x={tx}
                y={ty}
                textAnchor="middle"
                dominantBaseline="central"
                className="font-mono"
                fontSize="18"
                fontWeight="700"
                fill={enabled ? (answer ? '#fff' : '#ff8a3d') : '#6b7787'}
              >
                {answer ? (answer.passed ? '✓' : '✗') : label}
              </text>
            </g>
          );
        })}
        <circle cx={center} cy={center} r="24" fill="#4caf50" stroke="#dfe3e6" strokeWidth="3" />
        <text
          x={center}
          y={center}
          textAnchor="middle"
          dominantBaseline="central"
          fontSize="18"
          fontWeight="800"
          fill="#fff"
        >
          {slotsLeft}/{slotsTotal}
        </text>
      </svg>
      <figcaption className="text-xs font-medium tracking-wide text-white/80">
        {slotsLeft} question{slotsLeft === 1 ? '' : 's'} left this round
      </figcaption>
    </figure>
  );
}
