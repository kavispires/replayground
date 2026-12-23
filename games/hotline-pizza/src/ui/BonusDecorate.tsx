import clsx from 'clsx';
import { type PointerEvent as ReactPointerEvent, useEffect, useMemo, useRef, useState } from 'react';
import { Crust } from '../art/Crust';
import { ToppingGlyph } from '../art/ToppingIcon';
import { sound } from '../audio/soundEngine';
import {
  type BonusPizza,
  buildBonusRound,
  type PizzaScore,
  type PlacedTopping,
  remainingCounts,
  roundAccuracy,
  scorePizza,
  timeBonus,
} from '../engine/bonusEngine';
import { BONUS_CRUST_RADIUS, BONUS_ROUND_SECONDS } from '../engine/constants';
import { toppingName } from '../engine/toppings';
import { PRIMARY } from './buttons';
import { ScaledStage, svgPoint } from './ScaledStage';

const YOURS = { x: 240, y: 300 };
const TARGET = { x: 720, y: 300 };

interface Placed extends PlacedTopping {
  id: number;
}

export function BonusDecorate({
  cityIndex,
  owned,
  onDone,
}: {
  cityIndex: number;
  owned: readonly string[];
  onDone: (score: number) => void;
}) {
  const [seed] = useState(() => `bonus:${Date.now()}`);
  const pizzas: BonusPizza[] = useMemo(
    () => buildBonusRound(cityIndex, owned, seed),
    [cityIndex, owned, seed],
  );
  const [phase, setPhase] = useState<'intro' | 'playing' | 'done'>('intro');
  const [index, setIndex] = useState(0);
  const [placed, setPlaced] = useState<Placed[]>([]);
  const [selected, setSelected] = useState(pizzas[0].toppings[0]);
  const [timeLeft, setTimeLeft] = useState(BONUS_ROUND_SECONDS);
  const [scores, setScores] = useState<PizzaScore[]>([]);
  const [feedback, setFeedback] = useState<PizzaScore | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const nextId = useRef(1);
  const pizza = pizzas[Math.min(index, pizzas.length - 1)];

  useEffect(() => {
    if (phase !== 'playing') return;
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      setTimeLeft((t) => Math.max(0, t - dt));
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [phase]);

  useEffect(() => {
    if (phase === 'playing' && timeLeft <= 0) {
      // Time's up: the pizza in progress is scored as-is; unstarted pizzas simply score nothing.
      setScores((s) => (placed.length > 0 ? [...s, scorePizza(pizza.targets, placed)] : s));
      setPhase('done');
    }
  }, [phase, timeLeft, placed, pizza]);

  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => setFeedback(null), 900);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  const serve = () => {
    const score = scorePizza(pizza.targets, placed);
    sound.click();
    const nextScores = [...scores, score];
    setScores(nextScores);
    setFeedback(score);
    setPlaced([]);
    if (index + 1 >= pizzas.length) {
      setPhase('done');
      return;
    }
    setIndex(index + 1);
    setSelected(pizzas[index + 1].toppings[0]);
  };

  const placeAt = (event: ReactPointerEvent) => {
    if (phase !== 'playing' || !svgRef.current || event.button !== 0) return;
    const p = svgPoint(svgRef.current, event.clientX, event.clientY);
    const x = p.x - YOURS.x;
    const y = p.y - YOURS.y;
    if (Math.hypot(x, y) > BONUS_CRUST_RADIUS * 0.86) return;
    sound.unlock();
    sound.stamp();
    setPlaced((list) => [...list, { id: nextId.current++, toppingId: selected, x, y }]);
  };

  const removeStamp = (key: string | number) => (event: ReactPointerEvent) => {
    event.stopPropagation();
    setPlaced((list) => list.filter((p) => p.id !== key));
  };

  const remaining = remainingCounts(pizza.targets, placed);
  const finishedAll = scores.length === pizzas.length;
  const accuracy = scores.reduce((sum, s) => sum + s.points, 0);
  const bonus = timeBonus(timeLeft, finishedAll, roundAccuracy(scores));

  return (
    <ScaledStage>
      <div className="absolute inset-0 select-none bg-[repeating-conic-gradient(#d94b3a_0_25%,#f7efe6_0_50%)] bg-[length:80px_80px]">
        <svg
          ref={svgRef}
          width="960"
          height="600"
          viewBox="0 0 960 600"
          className="absolute inset-0 touch-none"
          onContextMenu={(e) => e.preventDefault()}
          role="application"
          aria-label="Pizza decorating board"
        >
          <text
            x={YOURS.x}
            y="96"
            textAnchor="middle"
            fontSize="28"
            fontWeight="900"
            fill="#2a120a"
            fontStyle="italic"
          >
            Your pizza
          </text>
          <text
            x={TARGET.x}
            y="96"
            textAnchor="middle"
            fontSize="28"
            fontWeight="900"
            fill="#2a120a"
            fontStyle="italic"
          >
            Target pizza
          </text>
          <g
            transform={`translate(${YOURS.x} ${YOURS.y})`}
            onPointerDown={placeAt}
            className="cursor-crosshair"
          >
            <Crust
              radius={BONUS_CRUST_RADIUS}
              stamps={placed.map((p) => ({ key: p.id, ...p }))}
              onStampPress={removeStamp}
            />
          </g>
          <g transform={`translate(${TARGET.x} ${TARGET.y})`} pointerEvents="none">
            <Crust radius={BONUS_CRUST_RADIUS} stamps={pizza.targets.map((t, i) => ({ key: i, ...t }))} />
          </g>
          <g transform="translate(480 150)">
            <rect x="-62" y="-46" width="124" height="104" rx="14" fill="#2a120a" opacity="0.88" />
            <text y="-24" textAnchor="middle" fontSize="13" fontWeight="800" fill="#f2c078">
              TIME
            </text>
            <text
              y="6"
              textAnchor="middle"
              fontSize="30"
              fontWeight="900"
              fill={timeLeft < 10 ? '#f87171' : '#fff7ed'}
            >
              0:{String(Math.ceil(timeLeft)).padStart(2, '0')}
            </text>
            <text y="30" textAnchor="middle" fontSize="13" fontWeight="800" fill="#f2c078">
              PIZZAS LEFT
            </text>
            <text y="50" textAnchor="middle" fontSize="20" fontWeight="900" fill="#fff7ed">
              {pizzas.length - scores.length}
            </text>
          </g>
          {feedback && (
            <g transform="translate(480 300)" pointerEvents="none">
              <rect
                x="-70"
                y="-40"
                width="140"
                height="80"
                rx="14"
                fill="#fff7ed"
                stroke="#2a120a"
                strokeWidth="3"
              />
              <text y="-12" textAnchor="middle" fontSize="22" fontWeight="900" fill="#e8553d">
                +{feedback.points}
              </text>
              <text y="12" textAnchor="middle" fontSize="12" fontWeight="700" fill="#2a120a">
                {feedback.perfect} perfect · {feedback.partial} close
              </text>
              <text y="28" textAnchor="middle" fontSize="12" fontWeight="700" fill="#2a120a">
                {feedback.missed} missed · {feedback.extra} extra
              </text>
            </g>
          )}
        </svg>

        <div className="absolute bottom-4 left-6 flex gap-2">
          {pizza.toppings.map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => setSelected(id)}
              className={clsx(
                'flex h-[72px] w-[72px] flex-col items-center justify-center rounded-xl border-4 bg-cream text-wood shadow-lg',
                selected === id ? 'border-tomato' : 'border-wood/30',
              )}
              aria-label={`Use ${toppingName(id, 1)}`}
            >
              <svg width="40" height="40" viewBox="-16 -16 32 32" aria-hidden="true">
                <ToppingGlyph id={id} />
              </svg>
              <span className="text-sm font-black tabular-nums">{Math.max(0, remaining[id] ?? 0)}</span>
            </button>
          ))}
        </div>
        <div className="absolute bottom-6 left-1/2 -translate-x-1/2">
          <button type="button" className={PRIMARY} onClick={serve} disabled={phase !== 'playing'}>
            Serve pizza
          </button>
        </div>
        <div className="absolute bottom-6 right-6 rounded-xl border-4 border-wood bg-crust px-5 py-2 font-display text-xl font-black italic text-wood shadow-lg">
          “{pizza.name}”
        </div>

        {phase === 'intro' && (
          <div className="absolute inset-0 grid place-items-center bg-black/60">
            <div className="max-w-md rounded-2xl bg-wood p-8 text-center text-cream">
              <h2 className="font-display text-4xl font-black italic">Bonus round!</h2>
              <p className="mt-3 text-cream/80">
                Copy {pizzas.length} pizzas in {BONUS_ROUND_SECONDS} seconds. Pick a topping, tap your crust
                to place it, and tap a topping on your pizza to remove it. Closer is better, and leftover
                seconds score bonus points when your pizzas are accurate.
              </p>
              <button type="button" className={clsx(PRIMARY, 'mt-6')} onClick={() => setPhase('playing')}>
                Start decorating
              </button>
            </div>
          </div>
        )}
        {phase === 'done' && (
          <div className="absolute inset-0 grid place-items-center bg-black/60">
            <div className="w-[420px] rounded-2xl bg-wood p-8 text-cream">
              <h2 className="text-center font-display text-4xl font-black italic">
                {finishedAll ? 'All pizzas served!' : "Time's up!"}
              </h2>
              <div className="mt-4 space-y-1">
                {pizzas.map((p, i) => (
                  <div key={p.presetId} className="flex justify-between">
                    <span className="text-cream/80">{p.name}</span>
                    <span className="font-mono">{scores[i] ? scores[i].points : '—'}</span>
                  </div>
                ))}
                <div className="flex justify-between">
                  <span className="text-cream/80">
                    Time bonus{finishedAll ? ` (${Math.round(roundAccuracy(scores) * 100)}% accuracy)` : ''}
                  </span>
                  <span className="font-mono">{bonus}</span>
                </div>
                <div className="flex justify-between border-t border-cream/20 pt-2 text-xl font-black">
                  <span>Bonus score</span>
                  <span className="font-mono">{(accuracy + bonus).toLocaleString('en-US')}</span>
                </div>
              </div>
              <div className="mt-6 flex justify-center">
                <button type="button" className={PRIMARY} onClick={() => onDone(accuracy + bonus)}>
                  Continue
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </ScaledStage>
  );
}
