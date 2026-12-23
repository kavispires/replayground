import clsx from 'clsx';
import { Pause, Play, Volume2, VolumeX, X } from 'lucide-react';
import { PortraitIcon } from '../art/Portrait';
import { ToppingIcon } from '../art/ToppingIcon';
import { FRENZY_THRESHOLD } from '../engine/constants';
import type { HudSnapshot } from '../engine/types';

const MODE_LABEL = { speed: 'Speed', memory: 'Memory', simon_says: 'Simon Says' } as const;

export const money = (value: number) => `$${Math.round(value).toLocaleString('en-US')}`;

function Star({ fill }: { fill: number }) {
  const id = `star-${Math.round(fill * 100)}`;
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <defs>
        <linearGradient id={id}>
          <stop offset={fill} stopColor="#FACC15" />
          <stop offset={fill} stopColor="#4B3B2A" />
        </linearGradient>
      </defs>
      <path
        d="M12 2 L14.9 8.6 L22 9.3 L16.6 14 L18.2 21 L12 17.3 L5.8 21 L7.4 14 L2 9.3 L9.1 8.6 Z"
        fill={`url(#${id})`}
        stroke="#7C5A16"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function StarMeter({ stars, size = 'md' }: { stars: number; size?: 'md' | 'lg' }) {
  const shown = Math.floor(stars * 2) / 2;
  return (
    <div className={clsx('flex', size === 'lg' && 'scale-150')} role="img" aria-label={`${shown} of 5 stars`}>
      {[0, 1, 2, 3, 4].map((i) => (
        <Star key={i} fill={Math.max(0, Math.min(1, shown - i))} />
      ))}
    </div>
  );
}

export function TopBar({
  hud,
  muted,
  onToggleMute,
  onTogglePause,
}: {
  hud: HudSnapshot;
  muted: boolean;
  onToggleMute: () => void;
  onTogglePause: () => void;
}) {
  const goalFraction = Math.min(1, hud.cash / Math.max(1, hud.cashGoal));
  const frenzy = hud.frenzyTimer > 0;
  return (
    <div className="absolute inset-x-0 top-0 flex h-[50px] items-center gap-4 bg-gradient-to-b from-[#5b2a17] to-[#3f1c10] px-3 text-amber-50 shadow-[0_2px_0_#2a120a]">
      <div className="w-[150px] leading-tight">
        <div className="truncate font-display text-[15px] font-black tracking-wide">{hud.cityName}</div>
        <div className="text-[11px] font-semibold text-amber-200/80">
          Day {hud.dayNumber}/3 · {MODE_LABEL[hud.mode]}
        </div>
      </div>
      <div className="flex items-center gap-2">
        <div className="relative h-[34px] w-[26px] overflow-hidden rounded-b-lg rounded-t-sm border-2 border-sky-200/80 bg-sky-100/20">
          <div
            className="absolute inset-x-0 bottom-0 bg-emerald-400"
            style={{ height: `${goalFraction * 100}%` }}
          />
        </div>
        <div className="leading-tight">
          <div className="font-mono text-[18px] font-black tabular-nums">{money(hud.cash)}</div>
          <div
            className={clsx(
              'text-[11px] font-semibold',
              goalFraction >= 1 ? 'text-emerald-300' : 'text-amber-200/80',
            )}
          >
            Goal {money(hud.cashGoal)}
          </div>
        </div>
      </div>
      <div className="rounded-lg bg-black/25 px-3 py-1 text-center leading-tight">
        <div className="font-mono text-[18px] font-black tabular-nums">{hud.ordersRemaining}</div>
        <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-200/80">to go</div>
      </div>
      <div
        className={clsx(
          'flex h-[38px] items-center gap-2 rounded-full px-3',
          frenzy ? 'animate-pulse bg-gradient-to-r from-amber-400 to-rose-500 text-white' : 'bg-black/25',
        )}
      >
        {frenzy ? (
          <span className="font-display text-[15px] font-black tracking-wide">
            FRENZY ×2 · {Math.ceil(hud.frenzyTimer)}s
          </span>
        ) : (
          <>
            {hud.comboToppingId ? (
              <ToppingIcon id={hud.comboToppingId} size={24} />
            ) : (
              <span className="text-[11px] font-bold text-amber-200/70">Combo</span>
            )}
            <div
              className="flex gap-1"
              role="img"
              aria-label={`Combo ${hud.comboCount} of ${FRENZY_THRESHOLD}`}
            >
              {Array.from({ length: FRENZY_THRESHOLD }, (_, i) => (
                <span
                  key={i}
                  className={clsx(
                    'h-3 w-3 rounded-full border border-amber-900/60',
                    i < hud.comboCount ? 'bg-amber-400' : 'bg-amber-50/15',
                  )}
                />
              ))}
            </div>
          </>
        )}
      </div>
      <div className="ml-auto">
        <StarMeter stars={hud.stars} />
      </div>
      <div className="flex gap-1">
        <button
          type="button"
          onClick={onToggleMute}
          className="grid h-9 w-9 place-items-center rounded-full hover:bg-white/10"
          aria-label={muted ? 'Unmute' : 'Mute'}
        >
          {muted ? <VolumeX size={20} /> : <Volume2 size={20} />}
        </button>
        <button
          type="button"
          onClick={onTogglePause}
          className="grid h-9 w-9 place-items-center rounded-full hover:bg-white/10"
          aria-label={hud.phase === 'paused' ? 'Resume' : 'Pause'}
        >
          {hud.phase === 'paused' ? <Play size={20} /> : <Pause size={20} />}
        </button>
      </div>
    </div>
  );
}

function waveLabel(hud: HudSnapshot): string | null {
  if (hud.mode === 'speed') return null;
  const wave = `Wave ${Math.min(hud.waveIndex + 1, hud.waveCount)}/${hud.waveCount}`;
  switch (hud.waveSubPhase) {
    case 'memorize':
      return `${wave} · Memorize ${Math.ceil(hud.waveTimer)}s`;
    case 'reveal':
      return `${wave} · Watch the order`;
    case 'recall':
      return hud.mode === 'simon_says'
        ? `${wave} · Next: #${hud.nextExpectedSequence + 1}`
        : `${wave} · Recall`;
    case 'between':
      return `${wave} cleared!`;
    default:
      return wave;
  }
}

export function BottomTray({
  hud,
  onCancel,
  onCoupon,
}: {
  hud: HudSnapshot;
  onCancel: () => void;
  onCoupon: (index: number) => void;
}) {
  const wave = waveLabel(hud);
  return (
    <div className="absolute inset-x-0 bottom-0 flex h-[40px] items-center gap-3 bg-gradient-to-t from-[#3f1c10] to-[#5b2a17] px-3 text-amber-50 shadow-[0_-2px_0_#2a120a]">
      <div
        className={clsx(
          'flex h-[32px] min-w-[190px] items-center gap-2 rounded-full pl-1 pr-1 text-[12px] font-bold',
          hud.heldCount > 0 ? 'bg-amber-50 text-[#3f1c10]' : 'bg-black/25 px-3 text-amber-200/70',
        )}
      >
        {hud.heldCount > 0 ? (
          <>
            <span className="grid h-[28px] w-[28px] place-items-center rounded-full bg-white">
              {hud.heldIsCriminal ? (
                <PortraitIcon archetype="thief" size={26} />
              ) : hud.heldIsHidden || !hud.heldToppingId ? (
                <span className="text-[16px] font-black text-indigo-500">?</span>
              ) : (
                <ToppingIcon id={hud.heldToppingId} size={24} />
              )}
            </span>
            <span>{hud.heldIsCriminal ? 'Suspect → Police' : 'Holding'}</span>
            <span
              className="flex gap-1"
              role="img"
              aria-label={`${hud.heldCount} of ${hud.heldMaxStack} held`}
            >
              {Array.from({ length: hud.heldMaxStack }, (_, i) => (
                <span
                  key={i}
                  className={clsx(
                    'h-2.5 w-2.5 rounded-full',
                    i < hud.heldCount ? 'bg-rose-500' : 'bg-stone-300',
                  )}
                />
              ))}
            </span>
            <button
              type="button"
              onClick={onCancel}
              className="ml-auto grid h-[26px] w-[26px] place-items-center rounded-full bg-stone-800 text-white hover:bg-stone-700"
              aria-label="Cancel held orders"
            >
              <X size={15} />
            </button>
          </>
        ) : (
          <span>Tap a customer to take an order</span>
        )}
      </div>
      {wave && <span className="rounded-full bg-indigo-500/80 px-3 py-1 text-[12px] font-bold">{wave}</span>}
      {hud.bankerTimer > 0 && (
        <span className="flex items-center gap-1 rounded-full bg-emerald-600/80 py-0.5 pl-0.5 pr-3 text-[12px] font-bold">
          <PortraitIcon archetype="banker" size={24} /> Auto-tips {Math.ceil(hud.bankerTimer)}s
        </span>
      )}
      {hud.monkTimer > 0 && hud.mode === 'speed' && (
        <span className="flex items-center gap-1 rounded-full bg-orange-600/80 py-0.5 pl-0.5 pr-3 text-[12px] font-bold">
          <PortraitIcon archetype="monk" size={24} /> Slow time {Math.ceil(hud.monkTimer)}s
        </span>
      )}
      {hud.calmNextWave && (
        <span className="flex items-center gap-1 rounded-full bg-orange-600/80 py-0.5 pl-0.5 pr-3 text-[12px] font-bold">
          <PortraitIcon archetype="monk" size={24} /> Longer next preview
        </span>
      )}
      {hud.mode !== 'simon_says' && (
        <div className="ml-auto flex items-center gap-1.5">
          <span className="text-[10px] font-bold uppercase tracking-wider text-amber-200/70">Coupons</span>
          {hud.coupons.map((coupon, i) => (
            <button
              type="button"
              key={i}
              disabled={!coupon.affordable || hud.phase !== 'playing'}
              onClick={() => onCoupon(i)}
              className="flex h-[30px] items-center gap-1 rounded-lg border border-amber-200/30 bg-amber-50/10 pl-0.5 pr-2 text-[11px] font-black tabular-nums enabled:hover:bg-amber-50/25 disabled:opacity-40"
              aria-label={`Coupon for kitchen ${i + 1}, ${money(coupon.cost)}`}
            >
              <ToppingIcon id={coupon.toppingId} size={24} />
              {money(coupon.cost)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
