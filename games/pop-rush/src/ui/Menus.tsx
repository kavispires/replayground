import { BookOpen, Infinity as InfinityIcon, Play, RotateCcw, Trophy, Volume2, VolumeX } from 'lucide-react';
import { type ReactNode, useEffect, useRef } from 'react';
import { STAGES } from '../engine/stages';
import type { GameMode, HudSnapshot, PickupType } from '../engine/types';
import type { SaveData } from '../state/useSaveStore';
import { PickupIcon } from './GameHud';

const BUTTON =
  'inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-40';
export const PRIMARY = `${BUTTON} bg-pop text-white shadow-lg shadow-pop/30 hover:bg-pop-dark`;
export const SECONDARY = `${BUTTON} border border-white/20 bg-white/5 text-white hover:bg-white/15`;

function Logo() {
  return (
    <h1 className="relative font-display text-6xl font-black tracking-tight italic sm:text-7xl">
      <span className="bg-[linear-gradient(100deg,#ff4d8d,#ffd166_45%,#4cc9f0)] bg-clip-text text-transparent drop-shadow-[0_4px_24px_rgba(255,77,141,0.45)]">
        POP RUSH
      </span>
    </h1>
  );
}

const FLOATERS = [
  { left: '6%', size: 64, color: '#ff4d6d', delay: '0s', duration: '7s' },
  { left: '18%', size: 28, color: '#4cc9f0', delay: '1.2s', duration: '5.5s' },
  { left: '78%', size: 80, color: '#5ee07a', delay: '0.6s', duration: '8s' },
  { left: '90%', size: 36, color: '#ffd166', delay: '2s', duration: '6s' },
  { left: '64%', size: 22, color: '#ff4d6d', delay: '3s', duration: '5s' },
];

function Floaters() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
      {FLOATERS.map((f) => (
        <span
          key={f.left}
          className="absolute bottom-10 rounded-full opacity-60 motion-safe:animate-[bob_var(--d)_ease-in-out_infinite]"
          style={
            {
              left: f.left,
              width: f.size,
              height: f.size,
              background: `radial-gradient(circle at 32% 30%, #ffffffdd, ${f.color} 38%, #00000066)`,
              animationDelay: f.delay,
              '--d': f.duration,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}

interface TitleProps {
  save: SaveData;
  onStart: (mode: GameMode, stageIndex: number) => void;
  onHowTo: () => void;
  onToggleMute: () => void;
}

export function TitleScreen({ save, onStart, onHowTo, onToggleMute }: TitleProps) {
  const playRef = useRef<HTMLButtonElement>(null);
  useEffect(() => playRef.current?.focus(), []);
  return (
    <main className="relative flex min-h-dvh flex-col items-center justify-center gap-8 px-4 pt-10 pb-20">
      <Floaters />
      <div className="relative flex flex-col items-center gap-2 text-center">
        <Logo />
        <p className="max-w-md text-white/70">
          Harpoon the bouncing balloons. Every pop splits them smaller — clear the screen before they get you.
        </p>
      </div>

      <div className="relative grid w-full max-w-3xl gap-4 md:grid-cols-2">
        <section className="flex flex-col gap-4 rounded-2xl border border-white/10 bg-night-soft/80 p-5 shadow-xl backdrop-blur">
          <header className="flex items-center justify-between">
            <h2 className="text-xl font-bold">Tour</h2>
            <span className="flex items-center gap-1 font-mono text-xs text-sun">
              <Trophy className="size-3.5" aria-hidden="true" />{' '}
              {save.highScores.tour.toLocaleString('en-US')}
            </span>
          </header>
          <p className="text-sm text-white/70">
            Ten handcrafted stages with a 99-second clock, blocks, ladders and prizes.
          </p>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-xs tracking-widest text-white/50 uppercase">Start from stage</legend>
            <div className="grid grid-cols-5 gap-1.5">
              {STAGES.map((stage, index) => (
                <button
                  key={stage.id}
                  type="button"
                  disabled={index > save.furthestStage}
                  onClick={() => onStart('tour', index)}
                  title={index > save.furthestStage ? 'Reach this stage to unlock it' : stage.name}
                  className="rounded-lg border border-white/15 bg-white/5 py-1.5 font-mono text-sm font-bold hover:bg-white/15 disabled:cursor-not-allowed disabled:opacity-30"
                >
                  {stage.code}
                </button>
              ))}
            </div>
          </fieldset>
          <button ref={playRef} type="button" className={PRIMARY} onClick={() => onStart('tour', 0)}>
            <Play className="size-4" aria-hidden="true" /> Play Tour
          </button>
        </section>

        <section className="flex flex-col gap-4 rounded-2xl border border-white/10 bg-night-soft/80 p-5 shadow-xl backdrop-blur">
          <header className="flex items-center justify-between">
            <h2 className="text-xl font-bold">Panic</h2>
            <span className="flex items-center gap-1 font-mono text-xs text-sun">
              <Trophy className="size-3.5" aria-hidden="true" />{' '}
              {save.highScores.panic.toLocaleString('en-US')}
            </span>
          </header>
          <p className="flex-1 text-sm text-white/70">
            Endless balloons rain from the sky. Fill the rainbow gauge to level up — how long can you last?
          </p>
          <p className="text-xs text-white/50">
            Best level: <span className="font-mono text-white">{save.bestPanicLevel || '—'}</span>
          </p>
          <button type="button" className={PRIMARY} onClick={() => onStart('panic', 0)}>
            <InfinityIcon className="size-4" aria-hidden="true" /> Play Panic
          </button>
        </section>
      </div>

      <div className="relative flex flex-wrap items-center justify-center gap-3">
        <button type="button" className={SECONDARY} onClick={onHowTo}>
          <BookOpen className="size-4" aria-hidden="true" /> How to play
        </button>
        <button type="button" className={SECONDARY} onClick={onToggleMute} aria-pressed={save.muted}>
          {save.muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
          {save.muted ? 'Sound off' : 'Sound on'}
        </button>
      </div>
      <p className="relative text-center text-xs text-white/40">
        ← → move · ↑ ↓ ladders · Space fire · P pause
      </p>
    </main>
  );
}

function Panel({ children, interactive = true }: { children: ReactNode; interactive?: boolean }) {
  return (
    <div
      className={`absolute inset-0 flex items-center justify-center p-3 ${interactive ? '' : 'pointer-events-none'}`}
    >
      <div className="flex max-h-full max-w-sm flex-col items-center gap-2 overflow-auto rounded-2xl border border-white/15 bg-night/85 px-5 py-4 text-center shadow-2xl backdrop-blur-md sm:gap-3 sm:px-7 sm:py-5">
        {children}
      </div>
    </div>
  );
}

interface OverlayProps {
  hud: HudSnapshot;
  stageHint: string;
  stageBonus: number;
  newRecord: boolean;
  onResume: () => void;
  onRetry: () => void;
  onMenu: () => void;
}

/** Message shown over the arena for every phase except normal play. */
export function PhaseOverlay({
  hud,
  stageHint,
  stageBonus,
  newRecord,
  onResume,
  onRetry,
  onMenu,
}: OverlayProps) {
  const primaryRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (hud.phase === 'paused' || hud.phase === 'game_over' || hud.phase === 'victory')
      primaryRef.current?.focus();
  }, [hud.phase]);

  switch (hud.phase) {
    case 'ready':
      return (
        <Panel interactive={false}>
          {hud.mode === 'tour' ? (
            <>
              <p className="text-xs tracking-[0.3em] text-white/60 uppercase">Stage {hud.stageCode}</p>
              <p className="font-display text-2xl font-black italic sm:text-3xl">{hud.stageName}</p>
              <p className="hidden text-sm text-white/70 sm:block">{stageHint}</p>
            </>
          ) : (
            <p className="font-display text-2xl font-black italic sm:text-3xl">Panic mode</p>
          )}
          <p className="font-display text-xl font-black tracking-widest text-sun italic">READY!</p>
        </Panel>
      );
    case 'paused':
      return (
        <Panel>
          <p className="font-display text-2xl font-black italic">Paused</p>
          <div className="flex flex-wrap justify-center gap-2">
            <button ref={primaryRef} type="button" className={PRIMARY} onClick={onResume}>
              <Play className="size-4" aria-hidden="true" /> Resume
            </button>
            <button type="button" className={SECONDARY} onClick={onRetry}>
              <RotateCcw className="size-4" aria-hidden="true" /> Restart
            </button>
            <button type="button" className={SECONDARY} onClick={onMenu}>
              Menu
            </button>
          </div>
        </Panel>
      );
    case 'stage_clear':
      return (
        <Panel interactive={false}>
          <p className="font-display text-2xl font-black text-mint italic sm:text-3xl">Stage clear!</p>
          <p className="font-mono text-sm">Bonus +{stageBonus.toLocaleString('en-US')}</p>
          <p className="text-xs text-white/50">Fire to continue</p>
        </Panel>
      );
    case 'game_over':
    case 'victory':
      return (
        <Panel>
          <p className="font-display text-3xl font-black italic">
            {hud.phase === 'victory' ? (
              <span className="text-sun">Tour complete!</span>
            ) : (
              <span className="text-pop">Game over</span>
            )}
          </p>
          <p className="font-mono text-lg">{hud.score.toLocaleString('en-US')} pts</p>
          {hud.mode === 'panic' && <p className="text-sm text-white/70">Reached level {hud.panicLevel}</p>}
          {newRecord && (
            <p className="rounded-full bg-sun px-3 py-1 text-xs font-black tracking-widest text-night uppercase">
              New high score
            </p>
          )}
          <div className="flex flex-wrap justify-center gap-2">
            <button ref={primaryRef} type="button" className={PRIMARY} onClick={onRetry}>
              <RotateCcw className="size-4" aria-hidden="true" />
              {hud.phase === 'game_over' && hud.mode === 'tour'
                ? `Continue from ${hud.stageCode}`
                : 'Play again'}
            </button>
            <button type="button" className={SECONDARY} onClick={onMenu}>
              Menu
            </button>
          </div>
        </Panel>
      );
    default:
      return null;
  }
}

const PICKUP_HELP: [PickupType | 'single', string, string][] = [
  ['single', 'Harpoon', 'One rope at a time. The whole rope pops balloons, not just the tip.'],
  ['double', 'Double harpoon', 'Two ropes on screen at once.'],
  ['grapple', 'Power wire', 'Sticks to the ceiling or a block for 3.5 s as a trap.'],
  ['machine_gun', 'Machine gun', 'Hold fire for rapid bullets. Bullets can’t break glass.'],
  ['shield', 'Shield', 'Absorbs one hit.'],
  ['hourglass', 'Hourglass', 'Balloons move at half speed for 8 s.'],
  ['clock', 'Clock', 'Freezes every balloon for 5 s.'],
  ['dynamite', 'Dynamite', 'Shatters everything down to the smallest balloons.'],
  ['fruit', 'Fruit', 'Bonus points, worth more each time in a stage.'],
  ['extra_life', '1-Up', 'An extra life.'],
];

export function HowToPlay({ onClose }: { onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="howto-title"
        className="flex max-h-[90dvh] w-full max-w-2xl flex-col gap-4 overflow-auto rounded-2xl border border-white/10 bg-night-soft p-5 shadow-2xl sm:p-6"
      >
        <h2 id="howto-title" className="font-display text-2xl font-black italic">
          How to play
        </h2>
        <div className="grid gap-4 text-sm text-white/80 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <h3 className="font-semibold text-white">Controls</h3>
            <p>
              <b>← →</b> or <b>A D</b> move · <b>↑ ↓</b> or <b>W S</b> climb ladders · <b>Space</b>, <b>Z</b>{' '}
              or <b>J</b> fire · <b>P</b> or <b>Esc</b> pause. On touch screens, use the pad and the Fire
              button.
            </p>
            <h3 className="font-semibold text-white">Balloons</h3>
            <p>
              Each pop splits a balloon into two smaller ones until the tiniest vanish. Hexagons ignore
              gravity and ricochet in straight lines. Gold balloons are special: a clock freezes everything, a
              star pops the whole screen.
            </p>
            <h3 className="font-semibold text-white">Scoring</h3>
            <p>
              Pop the same size in a row for ×2, ×4 and ×8 combos. Clearing a Tour stage adds 100 points per
              second left, plus a bonus if you didn’t lose a life. Extra lives at 50,000, 150,000 and every
              200,000.
            </p>
            <h3 className="font-semibold text-white">Panic</h3>
            <p>
              Balloons never stop. Pops fill the rainbow gauge; each full gauge is a new level with faster,
              heavier waves. The arena glows red when it gets crowded.
            </p>
          </div>
          <div className="flex flex-col gap-2">
            <h3 className="font-semibold text-white">Weapons & prizes</h3>
            <ul className="flex flex-col gap-1.5">
              {PICKUP_HELP.map(([type, name, text]) => (
                <li key={type} className="flex items-start gap-2">
                  <span className="mt-0.5 rounded-md bg-black/40 p-0.5">
                    <PickupIcon type={type} size={18} />
                  </span>
                  <span>
                    <b className="text-white">{name}.</b> {text}
                  </span>
                </li>
              ))}
            </ul>
            <p className="text-xs text-white/50">Glass blocks break when harpooned and may hide prizes.</p>
          </div>
        </div>
        <button ref={closeRef} type="button" className={`${PRIMARY} self-end`} onClick={onClose}>
          Got it
        </button>
      </div>
    </div>
  );
}
