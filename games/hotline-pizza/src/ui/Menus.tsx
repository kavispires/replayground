import clsx from 'clsx';
import { ArrowLeft, Brain, Lock, Music, Sparkles, Star, Trophy, Zap } from 'lucide-react';
import { useState } from 'react';
import { PortraitIcon } from '../art/Portrait';
import { ToppingIcon } from '../art/ToppingIcon';
import { CITIES } from '../engine/cities';
import { DESIGNER_UNLOCK_TOPPINGS, MASTER_CHEF_BONUS } from '../engine/constants';
import { ARCHETYPES } from '../engine/customers';
import { generateDayDefinition } from '../engine/days';
import { levelStats, TOPPINGS, TOPPINGS_BY_ID, toppingName } from '../engine/toppings';
import type { CustomerArchetype, DayResult, GameMode } from '../engine/types';
import { CARD, PRIMARY, SECONDARY } from './buttons';
import { money, StarMeter } from './GameHud';

export const MODES: Array<{ id: GameMode; name: string; blurb: string; icon: typeof Zap }> = [
  { id: 'speed', name: 'Speed', blurb: 'Phones ring nonstop. Dispatch before customers hang up.', icon: Zap },
  {
    id: 'memory',
    name: 'Memory',
    blurb: 'Memorize a wave of orders, then send them from memory.',
    icon: Brain,
  },
  {
    id: 'simon_says',
    name: 'Simon Says',
    blurb: 'Watch customers call one by one, then repeat the sequence.',
    icon: Music,
  },
];

const CUSTOMER_ORDER: CustomerArchetype[] = [
  'regular_a',
  'regular_b',
  'movie_star',
  'banker',
  'monk',
  'gossip',
  'clown',
  'policeman',
  'crank_caller',
  'thief',
  'graffiti_artist',
];

function Logo() {
  return (
    <div className="flex flex-col items-center gap-2">
      <svg width="120" height="96" viewBox="-60 -48 120 96" aria-hidden="true" className="drop-shadow-xl">
        <g style={{ animation: 'wobble 2.4s ease-in-out infinite' }}>
          <path d="M-46 10 Q-50 -26 0 -30 Q50 -26 46 10 Z" fill="#E8553D" stroke="#7F1D1D" strokeWidth="3" />
          <path d="M-40 6 L-26 -14 L-12 6 Z M12 6 L26 -14 L40 6 Z" fill="#7F1D1D" opacity="0.4" />
          <rect
            x="-50"
            y="6"
            width="100"
            height="26"
            rx="12"
            fill="#B91C1C"
            stroke="#7F1D1D"
            strokeWidth="3"
          />
          <g transform="translate(0 -4)">
            <path
              d="M0 -16 L20 18 L-20 18 Z"
              fill="#F2C078"
              stroke="#B45309"
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
            <path d="M0 -10 L15 15 L-15 15 Z" fill="#FDE68A" />
            <circle cx="-4" cy="7" r="3.5" fill="#C93B2B" />
            <circle cx="6" cy="10" r="3" fill="#C93B2B" />
            <circle cx="1" cy="-1" r="2.6" fill="#C93B2B" />
          </g>
        </g>
        <path
          d="M-30 -36 Q-40 -44 -48 -36 M30 -36 Q40 -44 48 -36"
          stroke="#FDE047"
          strokeWidth="3"
          fill="none"
          strokeLinecap="round"
        />
      </svg>
      <h1 className="font-display text-6xl font-black italic leading-none tracking-tight text-cream drop-shadow-[0_4px_0_#9f2d1c] sm:text-7xl">
        Hotline <span className="text-tomato drop-shadow-[0_4px_0_#7f1d1d]">Pizza</span>
      </h1>
    </div>
  );
}

export function TitleScreen({
  ownedCount,
  unlockedCity,
  designerReady,
  onMode,
  onHowTo,
  onDesigner,
  onReset,
}: {
  ownedCount: number;
  unlockedCity: number;
  designerReady: boolean;
  onMode: (mode: GameMode) => void;
  onHowTo: () => void;
  onDesigner: () => void;
  onReset: () => void;
}) {
  const [confirmReset, setConfirmReset] = useState(false);
  return (
    <main className="mx-auto flex min-h-dvh max-w-4xl flex-col items-center gap-8 px-4 pb-20 pt-10">
      <Logo />
      <p className="max-w-xl text-center text-lg text-cream/80">
        You run the busiest pizza hotline in twelve towns. Take calls, stack matching orders, send them to the
        right kitchen, grab the tips, and hand the crooks to the police.
      </p>
      <div className="grid w-full gap-4 sm:grid-cols-3">
        {MODES.map((mode) => (
          <button
            key={mode.id}
            type="button"
            onClick={() => onMode(mode.id)}
            className={clsx(
              CARD,
              'group flex flex-col items-start gap-2 p-5 text-left transition hover:-translate-y-1 hover:border-tomato/70',
            )}
          >
            <span className="grid h-11 w-11 place-items-center rounded-xl bg-tomato text-white shadow-[0_3px_0_#9f2d1c]">
              <mode.icon size={22} />
            </span>
            <span className="font-display text-2xl font-black">{mode.name}</span>
            <span className="text-sm text-cream/70">{mode.blurb}</span>
            <span className="mt-auto pt-2 text-sm font-bold text-crust group-hover:underline">Play →</span>
          </button>
        ))}
      </div>
      <div className="flex flex-wrap justify-center gap-3">
        <button type="button" className={SECONDARY} onClick={onHowTo}>
          How to play
        </button>
        <button type="button" className={SECONDARY} onClick={onDesigner} disabled={!designerReady}>
          {designerReady ? <Sparkles size={16} /> : <Lock size={16} />} Design your own pizza
        </button>
      </div>
      {!designerReady && (
        <p className="-mt-5 text-sm text-cream/50">
          Own {DESIGNER_UNLOCK_TOPPINGS} toppings to unlock the pizza designer.
        </p>
      )}
      <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-cream/60">
        <span>
          Towns open: <b className="text-cream">{unlockedCity + 1}/12</b>
        </span>
        <span>
          Toppings: <b className="text-cream">{ownedCount}/26</b>
        </span>
        {confirmReset ? (
          <span className="flex items-center gap-2">
            Erase all progress?
            <button type="button" className="font-bold text-tomato underline" onClick={onReset}>
              Yes, reset
            </button>
            <button type="button" className="underline" onClick={() => setConfirmReset(false)}>
              Keep
            </button>
          </span>
        ) : (
          <button type="button" className="underline hover:text-cream" onClick={() => setConfirmReset(true)}>
            Reset progress
          </button>
        )}
      </div>
    </main>
  );
}

export function ModeTabs({ mode, onMode }: { mode: GameMode; onMode: (mode: GameMode) => void }) {
  return (
    <div className="flex rounded-full bg-black/30 p-1">
      {MODES.map((m) => (
        <button
          key={m.id}
          type="button"
          onClick={() => onMode(m.id)}
          className={clsx(
            'flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-bold transition',
            m.id === mode ? 'bg-tomato text-white' : 'text-cream/70 hover:text-cream',
          )}
        >
          <m.icon size={15} /> {m.name}
        </button>
      ))}
    </div>
  );
}

const THEME_BG: Record<string, string> = {
  suburb: 'from-emerald-500/40 to-lime-700/30',
  metro: 'from-slate-400/40 to-sky-700/30',
  beach: 'from-amber-300/40 to-cyan-600/30',
  arctic: 'from-sky-200/40 to-indigo-500/30',
  moon: 'from-slate-300/40 to-slate-700/30',
  mars: 'from-orange-500/40 to-red-800/30',
};

export function CityMap({
  mode,
  unlockedCity,
  bestScores,
  onMode,
  onCity,
  onBack,
}: {
  mode: GameMode;
  unlockedCity: number;
  bestScores: Record<string, number>;
  onMode: (mode: GameMode) => void;
  onCity: (index: number) => void;
  onBack: () => void;
}) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-6xl flex-col gap-6 px-4 pb-20 pt-6">
      <header className="flex flex-wrap items-center gap-4">
        <button type="button" className={SECONDARY} onClick={onBack}>
          <ArrowLeft size={16} /> Title
        </button>
        <h2 className="font-display text-4xl font-black italic">Pick a town</h2>
        <div className="ml-auto">
          <ModeTabs mode={mode} onMode={onMode} />
        </div>
      </header>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {CITIES.map((city) => {
          const locked = city.index > unlockedCity;
          const best = bestScores[city.id];
          const fresh = city.newArchetypes.filter((a) => a !== 'policeman');
          return (
            <button
              key={city.id}
              type="button"
              disabled={locked}
              onClick={() => onCity(city.index)}
              className={clsx(
                CARD,
                'relative flex flex-col gap-2 overflow-hidden bg-gradient-to-br p-4 text-left transition',
                THEME_BG[city.theme],
                locked
                  ? 'cursor-not-allowed opacity-45 grayscale'
                  : 'hover:-translate-y-1 hover:border-crust/60',
              )}
            >
              <div className="flex items-center gap-2">
                <span className="grid h-8 w-8 place-items-center rounded-full bg-black/40 font-mono text-sm font-black">
                  {city.index + 1}
                </span>
                <span className="font-display text-xl font-black leading-tight">{city.name}</span>
                {locked && <Lock size={18} className="ml-auto" />}
              </div>
              <div className="text-xs font-semibold text-cream/75">
                {city.kitchenSlots.length} kitchens · {city.customerSlots.length} houses ·{' '}
                {city.policeSlot ? 'police station' : 'no police'}
              </div>
              <div className="flex min-h-[34px] items-center gap-1">
                {fresh.map((a) => (
                  <span key={a} title={ARCHETYPES[a].name} className="rounded-full bg-cream/90">
                    <PortraitIcon archetype={a} size={30} />
                  </span>
                ))}
                {fresh.length === 0 && <span className="text-xs text-cream/60">Full roster</span>}
              </div>
              <div className="flex items-center gap-1 text-sm font-bold text-crust">
                <Trophy size={14} /> {best ? money(best) : '—'}
              </div>
            </button>
          );
        })}
      </div>
    </main>
  );
}

export function KitchenSetup({
  mode,
  cityIndex,
  dayNumber,
  assignment,
  options,
  levels,
  customNames,
  designerReady,
  onAssign,
  onStart,
  onBack,
  onDesigner,
}: {
  mode: GameMode;
  cityIndex: number;
  dayNumber: 1 | 2 | 3;
  assignment: string[];
  options: string[];
  levels: Record<string, number>;
  customNames: Record<string, string>;
  designerReady: boolean;
  onAssign: (slot: number, toppingId: string) => void;
  onStart: () => void;
  onBack: () => void;
  onDesigner: () => void;
}) {
  const [selected, setSelected] = useState(0);
  const city = CITIES[cityIndex];
  const day = generateDayDefinition(city, dayNumber, mode);
  const ready = assignment.length === city.kitchenSlots.length;
  const fresh = dayNumber === 1 ? city.newArchetypes : [];
  return (
    <main className="mx-auto flex min-h-dvh max-w-5xl flex-col gap-5 px-4 pb-20 pt-6">
      <header className="flex flex-wrap items-center gap-4">
        <button type="button" className={SECONDARY} onClick={onBack}>
          <ArrowLeft size={16} /> Towns
        </button>
        <div>
          <div className="text-sm font-bold uppercase tracking-[0.2em] text-crust">
            {MODES.find((m) => m.id === mode)?.name} · Day {dayNumber} of 3
          </div>
          <h2 className="font-display text-4xl font-black italic leading-none">{city.name}</h2>
        </div>
        <div className="ml-auto flex gap-6 text-center">
          <div>
            <div className="font-mono text-2xl font-black">{day.totalOrders}</div>
            <div className="text-xs uppercase tracking-wider text-cream/60">orders</div>
          </div>
          <div>
            <div className="font-mono text-2xl font-black">{money(day.cashGoal)}</div>
            <div className="text-xs uppercase tracking-wider text-cream/60">goal</div>
          </div>
        </div>
      </header>

      {fresh.length > 0 && (
        <section className={clsx(CARD, 'p-4')}>
          <h3 className="mb-3 font-display text-xl font-black">New in town</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            {fresh.map((a) => (
              <div key={a} className="flex items-center gap-3">
                <span className="rounded-full bg-cream/90">
                  <PortraitIcon archetype={a} size={44} />
                </span>
                <div>
                  <div className="font-bold">{ARCHETYPES[a].name}</div>
                  <div className="text-sm text-cream/70">{ARCHETYPES[a].description}</div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className={clsx(CARD, 'p-4')}>
        <h3 className="font-display text-xl font-black">Your kitchens</h3>
        <p className="mb-3 text-sm text-cream/70">
          Each kitchen bakes one topping, and customers only order what your kitchens make. Pick a kitchen,
          then a topping.
        </p>
        <div className="flex flex-wrap gap-3">
          {assignment.map((id, slot) => {
            const level = levels[id] ?? 1;
            return (
              <button
                key={slot}
                type="button"
                onClick={() => setSelected(slot)}
                className={clsx(
                  'flex w-[136px] flex-col items-center gap-1 rounded-xl border-2 bg-cream p-3 text-wood transition',
                  slot === selected
                    ? 'border-tomato ring-4 ring-tomato/30'
                    : 'border-transparent opacity-90 hover:opacity-100',
                )}
              >
                <span className="text-xs font-black uppercase tracking-wider text-tomato">
                  Kitchen {slot + 1}
                </span>
                <ToppingIcon id={id} size={46} />
                <span className="text-center text-sm font-bold leading-tight">
                  {toppingName(id, level, customNames)}
                </span>
                <span className="text-xs font-semibold text-wood/70">
                  Lv {level} · {money(levelStats(level).baseValue)} · stack {levelStats(level).maxStack}
                </span>
              </button>
            );
          })}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {options.map((id) => {
            const used = assignment.indexOf(id);
            return (
              <button
                key={id}
                type="button"
                onClick={() => onAssign(selected, id)}
                title={toppingName(id, levels[id], customNames)}
                className={clsx(
                  'relative grid h-14 w-14 place-items-center rounded-xl border-2 transition',
                  used === selected
                    ? 'border-tomato bg-cream'
                    : used >= 0
                      ? 'border-crust/60 bg-cream/70'
                      : 'border-transparent bg-cream/15 hover:bg-cream/30',
                )}
              >
                <ToppingIcon id={id} size={38} />
                {used >= 0 && (
                  <span className="absolute -right-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full bg-tomato text-[11px] font-black text-white">
                    {used + 1}
                  </span>
                )}
                <span className="absolute bottom-0.5 right-1 text-[9px] font-black text-wood/80">
                  {levels[id] && levels[id] > 1 ? `L${levels[id]}` : ''}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-center gap-3">
        <button type="button" className={PRIMARY} disabled={!ready} onClick={onStart}>
          Open for business
        </button>
        {designerReady && (
          <button type="button" className={SECONDARY} onClick={onDesigner}>
            <Sparkles size={16} /> Design a pizza
          </button>
        )}
      </div>
    </main>
  );
}

function Row({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div
      className={clsx(
        'flex justify-between gap-6 py-1.5',
        strong ? 'border-t border-cream/20 pt-3 text-xl font-black' : 'text-cream/85',
      )}
    >
      <span>{label}</span>
      <span className="font-mono tabular-nums">{value}</span>
    </div>
  );
}

export function DailyReport({
  result,
  customNames,
  onNext,
}: {
  result: DayResult;
  customNames: Record<string, string>;
  onNext: () => void;
}) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col items-center justify-center gap-5 px-4 pb-20 pt-6">
      <div className={clsx(CARD, 'w-full p-6')}>
        <div className="text-center">
          <div className="text-sm font-bold uppercase tracking-[0.2em] text-crust">
            {CITIES[result.cityIndex].name}
          </div>
          <h2 className="font-display text-4xl font-black italic">Day {result.dayNumber} report</h2>
          <div className="mt-3 flex justify-center">
            <StarMeter stars={result.stars} size="lg" />
          </div>
          {result.perfect && (
            <div className="mx-auto mt-4 w-fit rounded-full bg-gradient-to-r from-amber-300 to-orange-500 px-4 py-1 text-sm font-black text-wood">
              <Star size={14} className="mr-1 inline" /> Perfect day!
            </div>
          )}
        </div>
        <div className="mt-5">
          <Row label="Orders delivered" value={`${result.delivered}/${result.totalOrders}`} />
          <Row label="Accuracy" value={`${Math.round(result.accuracy * 100)}%`} />
          {result.criminalsReported > 0 && (
            <Row label="Crooks reported" value={String(result.criminalsReported)} />
          )}
          <Row label="Cash earned" value={money(result.cash)} />
          {result.blimpCash > 0 && <Row label="…including blimp bags" value={money(result.blimpCash)} />}
          <Row
            label={
              result.salesBonus > 0
                ? 'Sales bonus (goal met!)'
                : `Sales bonus (goal ${money(result.cashGoal)})`
            }
            value={money(result.salesBonus)}
          />
          <Row label="Satisfaction bonus" value={money(result.satisfactionBonus)} />
          <Row label="Total sales" value={money(result.total)} strong />
        </div>
        {result.levelUps.length > 0 && (
          <div className="mt-4 rounded-xl bg-black/25 p-3">
            <div className="mb-2 text-sm font-bold text-crust">Leveled up</div>
            <div className="flex flex-wrap gap-3">
              {[...new Set(result.levelUps)].map((id) => (
                <span key={id} className="flex items-center gap-1.5 text-sm font-semibold">
                  <ToppingIcon id={id} size={26} /> {toppingName(id, result.toppingLevels[id], customNames)}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
      <button type="button" className={PRIMARY} onClick={onNext}>
        {result.dayNumber < 3 ? `Start day ${result.dayNumber + 1}` : 'Bonus round'}
      </button>
    </main>
  );
}

export function DayFailed({
  result,
  onRetry,
  onTowns,
}: {
  result: DayResult;
  onRetry: () => void;
  onTowns: () => void;
}) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col items-center justify-center gap-5 px-4 pb-20 pt-6">
      <div className={clsx(CARD, 'w-full p-6 text-center')}>
        <h2 className="font-display text-4xl font-black italic text-tomato">Out of stars</h2>
        <p className="mt-2 text-cream/75">
          Too many wrong kitchens and hang-ups. Topping levels you earned are kept, so give it another shot!
        </p>
        <div className="mt-4 text-left">
          <Row label="Orders delivered" value={`${result.delivered}/${result.totalOrders}`} />
          <Row label="Wrong kitchens" value={String(result.wrong + result.outOfOrder)} />
          <Row label="Hang-ups" value={String(result.hangups)} />
        </div>
      </div>
      <div className="flex gap-3">
        <button type="button" className={PRIMARY} onClick={onRetry}>
          Retry day {result.dayNumber}
        </button>
        <button type="button" className={SECONDARY} onClick={onTowns}>
          Towns
        </button>
      </div>
    </main>
  );
}

export function UnlockScreen({
  cityIndex,
  dayTotals,
  bonusScore,
  masterChef,
  cityTotal,
  isRecord,
  options,
  onPick,
}: {
  cityIndex: number;
  dayTotals: number[];
  bonusScore: number;
  masterChef: boolean;
  cityTotal: number;
  isRecord: boolean;
  options: string[];
  onPick: (id: string | null) => void;
}) {
  const [choice, setChoice] = useState<string | null>(null);
  return (
    <main className="mx-auto flex min-h-dvh max-w-3xl flex-col items-center gap-5 px-4 pb-20 pt-8">
      <div className="text-center">
        <div className="text-sm font-bold uppercase tracking-[0.2em] text-crust">Town cleared</div>
        <h2 className="font-display text-5xl font-black italic">{CITIES[cityIndex].name}</h2>
      </div>
      <div className={clsx(CARD, 'w-full max-w-md p-5')}>
        {dayTotals.map((total, i) => (
          <Row key={i} label={`Day ${i + 1}`} value={money(total)} />
        ))}
        <Row label="Bonus round" value={bonusScore.toLocaleString('en-US')} />
        {masterChef && <Row label="Master Chef bonus" value={money(MASTER_CHEF_BONUS)} />}
        <Row label="Town total" value={cityTotal.toLocaleString('en-US')} strong />
        {isRecord && (
          <div className="mt-2 text-center text-sm font-black text-crust">New best for this town!</div>
        )}
      </div>
      {options.length > 0 ? (
        <>
          <h3 className="font-display text-2xl font-black">Pick a new topping</h3>
          <div className="grid w-full gap-4 sm:grid-cols-3">
            {options.map((id) => {
              const topping = TOPPINGS_BY_ID[id];
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setChoice(id)}
                  className={clsx(
                    'flex flex-col items-center gap-2 rounded-2xl border-4 bg-cream p-4 text-wood transition',
                    choice === id
                      ? 'border-tomato ring-4 ring-tomato/30'
                      : 'border-transparent hover:-translate-y-1',
                  )}
                >
                  <ToppingIcon id={id} size={64} />
                  <span className="font-display text-xl font-black">{topping.tiers[0].name}</span>
                  <span className="text-center text-sm text-wood/70">{topping.funFact}</span>
                </button>
              );
            })}
          </div>
          <button type="button" className={PRIMARY} disabled={!choice} onClick={() => onPick(choice)}>
            Add to my menu
          </button>
        </>
      ) : (
        <>
          <p className="max-w-md text-center text-cream/80">
            You already own all {TOPPINGS.length} toppings, so you earned the Master Chef bonus instead.
          </p>
          <button type="button" className={PRIMARY} onClick={() => onPick(null)}>
            Back to towns
          </button>
        </>
      )}
    </main>
  );
}

export function HowToPlay({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/70 p-4 backdrop-blur-sm">
      <div className={clsx(CARD, 'max-h-[92dvh] w-full max-w-3xl overflow-y-auto bg-wood p-6')}>
        <h2 className="font-display text-4xl font-black italic">How to play</h2>
        <div className="mt-4 grid gap-6 sm:grid-cols-2">
          <div className="space-y-4 text-sm text-cream/85">
            <section>
              <h3 className="mb-1 font-bold text-crust">Taking orders</h3>
              <p>
                Tap a customer to take their order, then tap the kitchen that bakes that topping (or press its
                number key). You can also drag an order directly onto the kitchen. The delivery car drops a
                tip when it reaches the house. Tap it before it fades.
              </p>
            </section>
            <section>
              <h3 className="mb-1 font-bold text-crust">Stacking & Pizza Frenzy</h3>
              <p>
                Deliver 5 of the same topping in a row to trigger a Pizza Frenzy: ×2 cash for 10 seconds and
                the topping levels up. Higher levels pay more and let you carry up to 4 matching orders in one
                trip.
              </p>
            </section>
            <section>
              <h3 className="mb-1 font-bold text-crust">Stars</h3>
              <p>
                Wrong kitchens and hang-ups cost stars. Fast deliveries and Frenzies earn them back. Run out
                and the day fails. Each half star left pays $250 at the end of the day.
              </p>
            </section>
            <section>
              <h3 className="mb-1 font-bold text-crust">Coupons</h3>
              <p>
                Spend cash to switch everyone waiting to one kitchen's topping. Great for combos. Each use
                costs $100 more. Not available in Simon Says.
              </p>
            </section>
            <section>
              <h3 className="mb-1 font-bold text-crust">Modes</h3>
              <p>
                <b>Speed</b>: customers keep calling and lose patience. A perfect day brings the money blimp.{' '}
                <b>Memory</b>: memorize a wave, then orders flip to “?”. <b>Simon Says</b>: watch the calls in
                order, then send them in that exact order.
              </p>
            </section>
            <section>
              <h3 className="mb-1 font-bold text-crust">Keys</h3>
              <p>
                <b>1–6</b> kitchens · <b>P</b> police · <b>Esc</b> or right-click cancels · <b>Space</b> pause
                · <b>M</b> mute
              </p>
            </section>
          </div>
          <div>
            <h3 className="mb-2 text-sm font-bold text-crust">Customers</h3>
            <ul className="space-y-2">
              {CUSTOMER_ORDER.map((a) => (
                <li key={a} className="flex items-center gap-3 text-sm">
                  <span
                    className={clsx(
                      'shrink-0 rounded-full',
                      ARCHETYPES[a].isCriminal ? 'bg-rose-200' : 'bg-cream/90',
                    )}
                  >
                    <PortraitIcon archetype={a} size={36} />
                  </span>
                  <span>
                    <b>{ARCHETYPES[a].name}.</b>{' '}
                    <span className="text-cream/75">{ARCHETYPES[a].description}</span>
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-cream/60">
              Crooks have a dashed red speech bubble. Send them to the police station for a $500 reward, and a
              police car will pick them up.
            </p>
          </div>
        </div>
        <div className="sticky -bottom-6 -mx-6 -mb-6 mt-6 flex justify-end bg-wood/95 px-6 py-4">
          <button type="button" className={PRIMARY} onClick={onClose}>
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}
