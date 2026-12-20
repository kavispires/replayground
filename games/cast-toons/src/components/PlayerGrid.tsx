import { Clapperboard } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { definition } from '../data/seasons';
import { faceUpCards, gridCards, marketDismissible } from '../engine/helpers';
import { dismissCost } from '../engine/marketManager';
import { availableMoney } from '../engine/roundMechanics';
import type { CardInstance, GameState } from '../engine/types';
import { Dialog } from './Dialog';
import { ToonCard } from './ToonCard';

interface Props {
  state: GameState;
  busy: boolean;
  selected: string[];
  onCard: (id: string) => void;
  onPeek: (card: CardInstance) => void;
  onDismiss: (id: string) => void;
  reducedMotion: boolean;
}
export function PlayerGrid({ state, busy, selected, onCard, onPeek, onDismiss, reducedMotion }: Props) {
  const [dismissStack, setDismissStack] = useState<string[] | null>(null);
  const occupiedRows = state.grid.filter((cell) => cell.stack.length).map((cell) => cell.row);
  const firstRow = Math.min(0, ...occupiedRows);
  const lastRow = Math.max(1, ...occupiedRows);
  const rows = Array.from({ length: lastRow - firstRow + 1 }, (_, index) => firstRow + index);
  const scored = faceUpCards(state)
    .slice(0, state.scoreCursor)
    .map((c) => c.instanceId);
  const totalCards = gridCards(state).length + state.playerDeck.length;
  const canDismiss = (card: CardInstance) =>
    !busy &&
    state.actionsRemaining > 0 &&
    totalCards >= 4 &&
    marketDismissible(card) &&
    availableMoney(state) >= dismissCost(state, card);
  const dismissOptions = gridCards(state).filter((card) => dismissStack?.includes(card.instanceId));
  function dismiss(card: CardInstance) {
    setDismissStack(null);
    onDismiss(card.instanceId);
  }
  return (
    <section className="player-section" aria-label="Player grid">
      <div className="section-title">
        <h2>
          <Clapperboard size={18} /> Your studio
        </h2>
        <span>
          {gridCards(state).length} on stage · {totalCards} in your cast
        </span>
      </div>
      <div className="player-grid">
        <AnimatePresence initial={false}>
          {rows.map((row) => (
            <motion.div
              key={row}
              className="grid-row"
              data-row={row}
              layout
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
            >
              <span className="row-label">
                {row === 0 ? 'UPPER ROW' : row === 1 ? 'LOWER ROW' : row < 0 ? 'SKY ROW' : 'BONUS ROW BELOW'}
              </span>
              {[0, 1, 2].map((col) => {
                const cell = state.grid.find((cell) => cell.row === row && cell.col === col);
                const stack = cell?.stack ?? [];
                return (
                  <div
                    key={col}
                    className="grid-cell"
                    style={{
                      minHeight: `calc(var(--card-height) + ${Math.max(0, stack.length - 1) * 33}px + 32px)`,
                    }}
                  >
                    <span className="slot-marker">
                      {row === 0 ? col + 1 : row === 1 ? col + 4 : '✦'}
                      {stack.some((card) => state.roundStartIds.includes(card.instanceId)) && ' · HELD'}
                    </span>
                    <AnimatePresence mode="popLayout">
                      {stack.map((card, index) => {
                        const eligible = !!state.choice?.candidates.includes(card.instanceId);
                        return (
                          <motion.div
                            key={card.instanceId}
                            className="stack-layer"
                            layout
                            style={{ top: index * 33, zIndex: index + 1 }}
                            whileHover={{ zIndex: 100 }}
                            whileFocus={{ zIndex: 100 }}
                          >
                            <ToonCard
                              card={card}
                              selected={selected.includes(card.instanceId)}
                              eligible={eligible}
                              score={state.fameByCard[card.instanceId]}
                              showScore={
                                (state.phase === 'CHECK_FAME' || state.phase === 'BUTTON') &&
                                scored.includes(card.instanceId)
                              }
                              onClick={() => onCard(card.instanceId)}
                              onPeek={() => onPeek(card)}
                              reducedMotion={reducedMotion}
                              stackLabel={index < stack.length - 1}
                            />
                          </motion.div>
                        );
                      })}
                    </AnimatePresence>
                    {state.phase === 'MARKET' && stack.some((card) => card.faceUp) && (
                      <button
                        type="button"
                        className="dismiss-button"
                        style={{
                          top: `calc(var(--card-height) + ${Math.max(0, stack.length - 1) * 33}px)`,
                        }}
                        disabled={!stack.some(canDismiss)}
                        onClick={() =>
                          stack.length > 1
                            ? setDismissStack(stack.map((card) => card.instanceId))
                            : dismiss(stack[0])
                        }
                      >
                        {stack.length > 1
                          ? 'Dismiss from stack'
                          : `Dismiss · ${dismissCost(state, stack[0])} fame`}
                      </button>
                    )}
                  </div>
                );
              })}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
      {dismissStack && state.phase === 'MARKET' && !busy && (
        <Dialog title="Dismiss from stack" onClose={() => setDismissStack(null)}>
          <p className="dialog-description">
            Choose one face-up card to dismiss. Only that card's cost is paid.
          </p>
          <div className="choice-cards">
            {dismissOptions.map((card) => (
              <div className="choice-item stack-dismiss-option" key={card.instanceId}>
                <ToonCard
                  card={{ ...card, instanceId: `dismiss-choice-${card.instanceId}` }}
                  eligible={canDismiss(card)}
                  onClick={canDismiss(card) ? () => dismiss(card) : undefined}
                  onPeek={() => {
                    setDismissStack(null);
                    onPeek(card);
                  }}
                  reducedMotion={reducedMotion}
                />
                <button
                  type="button"
                  className="dismiss-button"
                  aria-label={
                    card.faceUp
                      ? `Dismiss ${definition(card).name} for ${dismissCost(state, card)} fame`
                      : 'Cannot dismiss a face-down card'
                  }
                  disabled={!canDismiss(card)}
                  onClick={() => dismiss(card)}
                >
                  {card.faceUp ? `Dismiss · ${dismissCost(state, card)} fame` : 'Face-down card'}
                </button>
              </div>
            ))}
          </div>
          <div className="dialog-actions">
            <button type="button" className="secondary" onClick={() => setDismissStack(null)}>
              Cancel
            </button>
          </div>
        </Dialog>
      )}
    </section>
  );
}
