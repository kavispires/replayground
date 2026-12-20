import { Heart, Pause, Shield, Snowflake, Timer, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useRef } from 'react';
import type { HudSnapshot, PickupType, WeaponType } from '../engine/types';
import { drawPickupIcon } from '../renderer/sprites';

const WEAPON_NAMES: Record<WeaponType, string> = {
  single: 'Harpoon',
  double: 'Double',
  grapple: 'Power Wire',
  machine_gun: 'Machine Gun',
};

/** Draws a pickup's vector icon into a tiny canvas so the HUD matches the in-game badges. */
export function PickupIcon({ type, size = 20 }: { type: PickupType | 'single'; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);
    if (type === 'single') {
      ctx.strokeStyle = '#7df9ff';
      ctx.fillStyle = '#7df9ff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(size / 2, size * 0.85);
      ctx.lineTo(size / 2, size * 0.3);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(size / 2, size * 0.12);
      ctx.lineTo(size * 0.33, size * 0.38);
      ctx.lineTo(size * 0.67, size * 0.38);
      ctx.fill();
      return;
    }
    drawPickupIcon(ctx, type, size / 2, size / 2, size / 10);
  }, [type, size]);
  return (
    <span aria-hidden="true" className="inline-flex">
      <canvas ref={ref} style={{ width: size, height: size }} />
    </span>
  );
}

interface Props {
  hud: HudSnapshot;
  highScore: number;
  muted: boolean;
  onToggleMute: () => void;
  onPause: () => void;
}

export function GameHud({ hud, highScore, muted, onToggleMute, onPause }: Props) {
  const best = Math.max(highScore, hud.score);
  return (
    <div className="@container">
      <section
        aria-label="Game status"
        className={`flex w-full flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border px-3 py-1.5 backdrop-blur-md transition-colors @xl:gap-x-4 @xl:px-4 @xl:py-2 ${
          hud.inDanger ? 'border-pop/70 bg-pop/15' : 'border-white/10 bg-white/5'
        }`}
      >
        <div className="flex min-w-16 flex-col leading-tight @xl:min-w-24">
          <span className="text-[10px] tracking-widest text-white/50 uppercase">Score</span>
          <span className="font-mono text-lg font-bold tabular-nums">
            {hud.score.toLocaleString('en-US')}
          </span>
        </div>
        <div className="hidden min-w-20 flex-col leading-tight @2xl:flex">
          <span className="text-[10px] tracking-widest text-white/50 uppercase">Best</span>
          <span className="font-mono text-sm tabular-nums text-sun">{best.toLocaleString('en-US')}</span>
        </div>
        <div className="flex items-center gap-1" role="img" aria-label={`${hud.lives} lives`}>
          {Array.from({ length: Math.min(hud.lives, 5) }, (_, i) => (
            <Heart key={i} className="size-4 fill-pop text-pop" aria-hidden="true" />
          ))}
          {hud.lives > 5 && <span className="font-mono text-xs">+{hud.lives - 5}</span>}
        </div>
        <div className="flex items-center gap-1.5" title={WEAPON_NAMES[hud.weapon]}>
          <PickupIcon type={hud.weapon} />
          <span className="hidden text-xs font-semibold @lg:inline">{WEAPON_NAMES[hud.weapon]}</span>
          {hud.hasShield && <Shield className="size-4 text-mint" aria-label="Shield" />}
        </div>
        {hud.comboMultiplier > 1 && (
          <span className="rounded-full bg-sun px-2 py-0.5 font-mono text-xs font-black text-night">
            ×{hud.comboMultiplier}
          </span>
        )}
        {hud.freezeTimer > 0 && (
          <span className="flex items-center gap-1 text-xs text-sky">
            <Snowflake className="size-3.5" aria-hidden="true" /> {hud.freezeTimer}s
          </span>
        )}
        {hud.slowTimer > 0 && (
          <span className="flex items-center gap-1 text-xs text-violet-300">
            <Timer className="size-3.5" aria-hidden="true" /> slow {hud.slowTimer}s
          </span>
        )}

        <div className="ml-auto flex items-center gap-3">
          {hud.mode === 'tour' ? (
            <>
              <div className="hidden flex-col text-right leading-tight @xl:flex">
                <span className="text-[10px] tracking-widest text-white/50 uppercase">
                  Stage {hud.stageCode}
                </span>
                <span className="text-xs font-semibold">{hud.stageName}</span>
              </div>
              <div
                className={`min-w-12 rounded-lg px-2 py-1 text-center font-mono text-xl font-black tabular-nums ${
                  hud.timeRemaining <= 15 ? 'bg-pop text-white' : 'bg-black/30'
                }`}
                role="timer"
                aria-label={`${hud.timeRemaining} seconds left`}
              >
                {hud.timeRemaining}
              </div>
            </>
          ) : (
            <div className="flex min-w-24 flex-col gap-1 @xl:min-w-36">
              <div className="flex justify-between text-[10px] tracking-widest text-white/60 uppercase">
                <span>Level {hud.panicLevel}</span>
                {hud.inDanger && <span className="font-bold text-pop">Danger!</span>}
              </div>
              <div
                className="h-2.5 overflow-hidden rounded-full bg-black/40"
                role="progressbar"
                aria-label="Rainbow gauge"
                aria-valuenow={Math.round(hud.panicGauge * 100)}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div
                  className="h-full rounded-full bg-[linear-gradient(90deg,#ff4d6d,#ffd166,#5ee07a,#4cc9f0,#c4b5fd)] transition-[width] duration-300"
                  style={{ width: `${Math.max(3, hud.panicGauge * 100)}%` }}
                />
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={onToggleMute}
            className="rounded-lg p-1.5 text-white/80 hover:bg-white/10"
            aria-label={muted ? 'Unmute' : 'Mute'}
          >
            {muted ? <VolumeX className="size-5" /> : <Volume2 className="size-5" />}
          </button>
          <button
            type="button"
            onClick={onPause}
            disabled={hud.phase !== 'playing'}
            className="rounded-lg p-1.5 text-white/80 hover:bg-white/10 disabled:opacity-40"
            aria-label="Pause"
          >
            <Pause className="size-5" />
          </button>
        </div>
      </section>
    </div>
  );
}
