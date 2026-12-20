import { ShoppingBag, Star } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { hireCost } from '../engine/marketManager';
import { availableMoney } from '../engine/roundMechanics';
import type { GameState } from '../engine/types';
import { ToonCard } from './ToonCard';

interface Props {
  state: GameState;
  busy: boolean;
  selected: string[];
  onCard: (id: string) => void;
  onHire: (id: string) => void;
  reducedMotion: boolean;
}
export function MarketRow({ state, busy, selected, onCard, onHire, reducedMotion }: Props) {
  return (
    <section
      className={`market-section ${state.config.seasons.includes(3) ? 'market-season-3' : ''}`}
      aria-label="Market"
    >
      <div className="section-title">
        <h2>
          <ShoppingBag size={18} /> The casting call
        </h2>
        <span>Rank-sorted · new ties go right</span>
      </div>
      <div className={`market-row slots-${state.prices.length}`}>
        {state.prices.map((price, index) => {
          const card = state.market[index];
          const cost = hireCost(state, index);
          const eligible = !!card && !!state.choice?.candidates.includes(card.instanceId);
          return (
            <div className="market-slot" key={`price-${index}`}>
              <span className="price-tag">
                <Star size={12} fill="currentColor" />
                {cost !== price && <del>{price}</del>}
                {cost}
                <small>FAME</small>
                {!!card && !!state.marketRoyalties[card.instanceId] && (
                  <small>+{state.marketRoyalties[card.instanceId]} ROYALTIES</small>
                )}
              </span>
              <div className="market-card-space">
                <AnimatePresence mode="popLayout">
                  {card ? (
                    <ToonCard
                      key={card.instanceId}
                      card={card}
                      eligible={eligible}
                      selected={selected.includes(card.instanceId)}
                      onClick={() => onCard(card.instanceId)}
                      reducedMotion={reducedMotion}
                    />
                  ) : (
                    <motion.div
                      key="empty"
                      className="empty-card"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                    >
                      CASTING
                      <br />
                      <span>✦</span>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
              <button
                type="button"
                className="hire-button"
                disabled={
                  !card ||
                  busy ||
                  state.phase !== 'MARKET' ||
                  state.actionsRemaining < 1 ||
                  availableMoney(state) < cost
                }
                onClick={() => card && onHire(card.instanceId)}
              >
                Hire toon
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}
