import { AnimatePresence } from 'motion/react';
import type { CardInstance, GameState } from '../engine/types';
import { ToonCard } from './ToonCard';

export function DeckAndDiscard({
  state,
  onInspect,
  reducedMotion,
}: {
  state: GameState;
  onInspect: (title: string, cards: CardInstance[]) => void;
  reducedMotion: boolean;
}) {
  const piles = [
    { title: 'Your deck', cards: state.playerDeck, hidden: true },
    { title: 'Toon deck', cards: state.toonDeck, hidden: true },
    { title: 'Dismissed', cards: state.dismissedPile, hidden: false },
    { title: 'Toon discards', cards: state.toonDiscardPile, hidden: false },
  ];
  return (
    <aside className="piles" aria-label="Decks and discards">
      {piles.map((pile) => {
        const top = pile.hidden ? pile.cards[0] : pile.cards.at(-1);
        return (
          <section className="pile" key={pile.title}>
            <div className="pile-card-space">
              <AnimatePresence mode="popLayout">
                {top ? (
                  pile.cards.map((card, index) => (
                    <div
                      key={card.instanceId}
                      className="pile-layer"
                      style={{ zIndex: pile.hidden ? pile.cards.length - index : index + 1 }}
                      inert={card !== top}
                    >
                      <ToonCard
                        card={card}
                        concealed={pile.hidden || card !== top}
                        reducedMotion={reducedMotion}
                        onClick={
                          pile.hidden || card !== top ? undefined : () => onInspect(pile.title, pile.cards)
                        }
                      />
                    </div>
                  ))
                ) : (
                  <div className="empty-card">EMPTY</div>
                )}
              </AnimatePresence>
              <span className="pile-count" title={`${pile.title}: ${pile.cards.length} cards`}>
                {pile.cards.length}
              </span>
            </div>
            <h3>{pile.title}</h3>
            {!pile.hidden && (
              <button type="button" className="text-button" onClick={() => onInspect(pile.title, pile.cards)}>
                View cards
              </button>
            )}
          </section>
        );
      })}
    </aside>
  );
}
