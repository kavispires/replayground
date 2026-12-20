import { ArrowRight, Circle, Pause, Play, SkipForward, Star } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { definition } from '../data/seasons';
import { forcedHireTarget } from '../engine/marketManager';
import type { GameState } from '../engine/types';

const names = {
  SETUP: 'Set the stage',
  FLIP: 'Flip your cast',
  POST_FLIP_TRIGGERS: 'Resolve cast effects',
  CHECK_FAME: 'Count the fame',
  BUTTON: 'Use your Button?',
  MARKET: 'Build your cast',
  POST_MARKET_DISMISS: 'Final cast effects',
  CLEANUP: 'Prepare the next round',
  GAME_OVER: 'That’s a wrap',
};
interface Props {
  state: GameState;
  busy: boolean;
  paused: boolean;
  speed: number;
  onPause: () => void;
  onSpeed: (speed: number) => void;
  onStep: () => void;
  onEnd: () => void;
}
export function PhaseBanner({ state, busy, paused, speed, onPause, onSpeed, onStep, onEnd }: Props) {
  const fame = state.phase === 'MARKET' ? state.spendingFame : state.currentFame;
  const forcedHire = forcedHireTarget(state);
  return (
    <section className="phase-banner" aria-label="Phase controls">
      <div className="phase-name">
        <span className="eyebrow">ROUND {String(state.round).padStart(2, '0')}</span>
        <AnimatePresence mode="wait">
          <motion.h2
            key={state.phase}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
          >
            {state.marketResumePhase ? 'Bonus market action' : names[state.phase]}
          </motion.h2>
        </AnimatePresence>
      </div>
      <div className="fame-meter">
        <Star size={24} fill="currentColor" />
        <motion.b key={fame} initial={{ scale: 1.2 }} animate={{ scale: 1 }}>
          {fame}
        </motion.b>
        <span>{state.phase === 'MARKET' ? 'fame to spend' : '/ 30 fame'}</span>
        <div className="meter-track">
          <motion.div animate={{ width: `${Math.max(0, Math.min(100, (state.currentFame / 30) * 100))}%` }} />
        </div>
      </div>
      {state.phase === 'MARKET' && (
        <div className="actions-counter">
          <b>{state.actionsRemaining}</b>
          <span>actions left</span>
        </div>
      )}
      {state.hireDiscount > 0 && <span className="hire-discount">Next Hire: -{state.hireDiscount} fame</span>}
      {state.dismissDiscount > 0 && (
        <span className="hire-discount">Next Dismiss: -{state.dismissDiscount} fame</span>
      )}
      {state.spotlightDie !== null && (
        <motion.span layout className="button-status" aria-label="Spotlight dice">
          <motion.span
            key={`${state.spotlightDie}:${state.spotlightOverride}`}
            style={{ display: 'inline-block' }}
            initial={{ opacity: 0, scale: 0.8, rotate: -12 }}
            animate={{ opacity: 1, scale: 1, rotate: 0 }}
          >
            Spotlight: {state.spotlightDie}
            {state.spotlightOverride !== null ? ` → ${state.spotlightOverride}` : ''}
          </motion.span>
        </motion.span>
      )}
      {(state.royalties > 0 || state.earnedRoyalties > 0) && (
        <motion.span className="button-status" layout aria-label="Royalty wallet">
          <motion.span
            key={`${state.royalties}:${state.earnedRoyalties}`}
            style={{ display: 'inline-block' }}
            initial={{ opacity: 0.5, y: 5, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
          >
            Royalties: {state.royalties} spendable · {state.earnedRoyalties} locked until next round
          </motion.span>
        </motion.span>
      )}
      {forcedHire && <span className="mandatory-hire">{definition(forcedHire).name} must be hired</span>}
      {state.config.buttonCardId && (
        <motion.span
          className={`button-status ${state.buttonFaceUp ? 'face-up' : ''}`}
          animate={{ scale: state.buttonFaceUp ? 1.06 : 1 }}
        >
          <motion.span style={{ display: 'inline-flex' }} animate={{ rotateY: state.buttonFaceUp ? 0 : 180 }}>
            <Circle size={15} fill={state.buttonFaceUp ? 'currentColor' : 'none'} />
          </motion.span>
          Button: {state.buttonFaceUp ? 'face up' : 'face down'}
        </motion.span>
      )}
      <div className="playback">
        <button
          type="button"
          className="icon-button"
          aria-label={paused ? 'Resume automatic actions' : 'Pause automatic actions'}
          onClick={onPause}
        >
          {paused ? <Play size={16} /> : <Pause size={16} />}
        </button>
        <button
          type="button"
          className="icon-button"
          aria-label="Advance one step"
          onClick={onStep}
          disabled={!paused || !!state.choice || state.phase === 'GAME_OVER'}
        >
          <SkipForward size={16} />
        </button>
        <label className="speed-label">
          <span>Speed</span>
          <select aria-label="Speed" value={speed} onChange={(e) => onSpeed(Number(e.target.value))}>
            <option value={950}>Relaxed</option>
            <option value={650}>Natural</option>
            <option value={320}>Quick</option>
            <option value={0}>Instant</option>
          </select>
        </label>
      </div>
      {state.phase === 'MARKET' && (
        <button type="button" className="primary end-market" onClick={onEnd} disabled={busy}>
          End market <ArrowRight size={16} />
        </button>
      )}
    </section>
  );
}
