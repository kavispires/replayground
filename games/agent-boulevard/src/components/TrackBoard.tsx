import { motion } from 'motion/react';
import { distanceToTarget, trackSpace } from '../game/engine';
import type { GameState } from '../game/types';

const spaces = Array.from({ length: 14 }, (_, index) => index);

export function TrackBoard({ state }: { state: GameState | null }) {
  const humanPosition = trackSpace(state?.players.HUMAN.position ?? 0);
  const botPosition = trackSpace(state?.players.BOT.position ?? 7);
  return (
    <section className="track-board" aria-label="Fourteen-space pursuit track">
      <div className="track-board__center">
        <span className="eyebrow">THE NEIGHBORHOOD</span>
        <strong>Stay one step ahead.</strong>
        <span>14 spaces. Two agents. One pursuit.</span>
      </div>
      <div className="track-board__spaces">
        {spaces.map((space) => {
          const angle = (space / 14) * Math.PI * 2 - Math.PI / 2;
          return (
            <div
              key={`space-${space}`}
              className="track-space"
              role="img"
              style={{ left: `${50 + Math.cos(angle) * 42}%`, top: `${50 + Math.sin(angle) * 41}%` }}
              aria-label={`Space ${space + 1}${humanPosition === space ? ', You' : ''}${botPosition === space ? ', Bot' : ''}`}
            >
              <span className="track-space__number">{space + 1}</span>
              {humanPosition === space && (
                <motion.span layoutId="human-pawn" className="pawn pawn--human">
                  Y
                </motion.span>
              )}
              {botPosition === space && (
                <motion.span layoutId="bot-pawn" className="pawn pawn--bot">
                  B
                </motion.span>
              )}
            </div>
          );
        })}
      </div>
      <div className="track-board__distances">
        <span>
          <i className="dot dot--human" /> You: {state ? Math.max(0, distanceToTarget(state, 'HUMAN')) : 7} to
          catch
        </span>
        <span>
          <i className="dot dot--bot" /> Bot: {state ? Math.max(0, distanceToTarget(state, 'BOT')) : 7} to
          catch
        </span>
      </div>
    </section>
  );
}
