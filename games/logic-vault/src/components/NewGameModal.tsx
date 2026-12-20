import { CalendarDays, Dices } from 'lucide-react';
import { useState } from 'react';
import type { Difficulty, GameMode, Handicap } from '../engine/types';
import type { NewGameOptions } from '../state/useGameStore';
import { Button } from './Button';
import { Modal } from './Modal';

interface Props {
  open: boolean;
  dailyDone: boolean;
  onClose: () => void;
  onStart: (options: NewGameOptions) => void;
}

const DIFFICULTIES: { value: Difficulty; label: string; hint: string }[] = [
  { value: 'easy', label: 'Easy', hint: '4 verifiers, gentle cards' },
  { value: 'standard', label: 'Standard', hint: '4–5 verifiers, classic cards' },
  { value: 'hard', label: 'Hard', hint: '4–6 verifiers, overlapping cards' },
];
const MODES: { value: GameMode; label: string; hint: string }[] = [
  { value: 'classic', label: 'Classic', hint: 'One card per verifier' },
  { value: 'extreme', label: 'Extreme', hint: 'Two cards per verifier, one rule' },
  { value: 'nightmare', label: 'Nightmare', hint: "You don't know which card is whose" },
];
const HANDICAPS: { value: Handicap; label: string }[] = [
  { value: 0, label: 'None' },
  { value: 1, label: '−1 question in round 1' },
  { value: 2, label: '−2 questions in round 1' },
];

function Choice<T extends string | number>({
  legend,
  options,
  value,
  onChange,
}: {
  legend: string;
  options: { value: T; label: string; hint?: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-1 text-sm font-semibold">{legend}</legend>
      <div className="grid gap-1.5 sm:grid-cols-3">
        {options.map((option) => (
          <label
            key={option.value}
            className={`flex cursor-pointer flex-col rounded-lg border p-2 text-sm transition ${value === option.value ? 'border-brand bg-brand/10' : 'border-navy/15 bg-white hover:border-navy/40'}`}
          >
            <input
              type="radio"
              className="sr-only"
              checked={value === option.value}
              onChange={() => onChange(option.value)}
            />
            <span className="font-semibold">{option.label}</span>
            {option.hint && <span className="text-xs text-navy/60">{option.hint}</span>}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function NewGameModal({ open, dailyDone, onClose, onStart }: Props) {
  const [difficulty, setDifficulty] = useState<Difficulty>('standard');
  const [mode, setMode] = useState<GameMode>('classic');
  const [handicap, setHandicap] = useState<Handicap>(0);
  const [seed, setSeed] = useState('');
  return (
    <Modal open={open} wide title="New game" onClose={onClose}>
      <div className="flex flex-col gap-5">
        <button
          type="button"
          onClick={() => onStart({ difficulty: 'standard', mode: 'classic', handicap: 0, daily: true })}
          className="flex items-center gap-3 rounded-xl bg-navy p-4 text-left text-white shadow transition hover:bg-navy-soft"
        >
          <CalendarDays className="size-8 shrink-0 text-led" aria-hidden="true" />
          <span>
            <span className="block font-semibold">Today's Daily Challenge</span>
            <span className="text-sm text-white/70">
              Standard · Classic · same puzzle for everyone today{dailyDone ? ' · already played' : ''}
            </span>
          </span>
        </button>
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            onStart({ difficulty, mode, handicap, seed });
          }}
        >
          <Choice legend="Difficulty" options={DIFFICULTIES} value={difficulty} onChange={setDifficulty} />
          <Choice legend="Mode" options={MODES} value={mode} onChange={setMode} />
          <Choice legend="Handicap" options={HANDICAPS} value={handicap} onChange={setHandicap} />
          <label className="flex flex-col gap-1 text-sm font-semibold">
            Seed (optional)
            <input
              value={seed}
              onChange={(event) => setSeed(event.target.value)}
              placeholder="Leave empty for a random puzzle"
              className="rounded-lg border border-navy/15 bg-white p-2 font-mono font-normal outline-none focus:border-brand"
            />
          </label>
          <div className="flex justify-end gap-2">
            <Button onClick={onClose}>Cancel</Button>
            <Button type="submit" variant="primary">
              <Dices className="size-4" aria-hidden="true" /> Start
            </Button>
          </div>
        </form>
      </div>
    </Modal>
  );
}
