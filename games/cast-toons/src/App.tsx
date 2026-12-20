import { Clapperboard, RotateCcw, Star, Trophy } from 'lucide-react';
import { AnimatePresence, LayoutGroup, MotionConfig, motion, useReducedMotion } from 'motion/react';
import { useState } from 'react';
import { DeckAndDiscard } from './components/DeckAndDiscard';
import { Dialog } from './components/Dialog';
import { MarketRow } from './components/MarketRow';
import { PhaseBanner } from './components/PhaseBanner';
import { PlayerGrid } from './components/PlayerGrid';
import { SetupModal } from './components/SetupModal';
import { ToonCard } from './components/ToonCard';
import { definition } from './data/seasons';
import { buttonPowers, buttonRules } from './engine/buttonManager';
import { gridCards } from './engine/helpers';
import { forcedHireTarget } from './engine/marketManager';
import type { CardInstance } from './engine/types';
import { useGameStore } from './store/useGameStore';

export default function App() {
  const [selected, setSelected] = useState<string[]>([]);
  const [inspect, setInspect] = useState<{ title: string; cards: CardInstance[] } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [reviewingStudio, setReviewingStudio] = useState(false);
  const { state, dispatch, speed, setSpeed, paused, setPaused } = useGameStore(!!inspect || confirmReset);
  const reducedMotion = !!useReducedMotion() || speed === 0;
  const busy =
    !!state.choice || state.triggers.length > 0 || !!state.resumeAfterRefill || !!forcedHireTarget(state);
  function inspectCard(card: CardInstance) {
    setInspect({ title: definition(card).name, cards: [card] });
  }
  function onCard(id: string) {
    if (state.choice?.candidates.includes(id)) {
      setSelected((previous) =>
        state.choice?.kind === 'refresh' || (state.choice?.maxTargets ?? 1) > 1
          ? previous.includes(id)
            ? previous.filter((item) => item !== id)
            : previous.length < (state.choice?.maxTargets ?? Infinity)
              ? [...previous, id]
              : previous
          : [id],
      );
      return;
    }
    const card = [...gridCards(state), ...state.market.filter((c): c is CardInstance => c !== null)].find(
      (c) => c.instanceId === id,
    );
    if (card) inspectCard(card);
  }
  function reset() {
    dispatch({ type: 'RESET' });
    setConfirmReset(false);
    setSelected([]);
    setInspect(null);
    setReviewingStudio(false);
    setPaused(false);
  }
  const choiceCards = state.choice
    ? [
        ...gridCards(state),
        ...state.playerDeck,
        ...state.dismissedPile,
        ...state.market.filter((c): c is CardInstance => c !== null),
      ].filter((c) => state.choice?.candidates.includes(c.instanceId))
    : [];
  const selectedValid = selected.filter((id) => state.choice?.candidates.includes(id));
  return (
    <MotionConfig
      reducedMotion={reducedMotion ? 'always' : 'user'}
      transition={reducedMotion ? { duration: 0 } : { type: 'spring', stiffness: 220, damping: 24 }}
    >
      <div className="app-shell">
        <header className="app-header">
          <a
            className="brand"
            href="./"
            onClick={(event) => {
              event.preventDefault();
              if (state.phase !== 'SETUP') setConfirmReset(true);
            }}
          >
            <Clapperboard size={25} />
            <span>
              CAST <span>TOONS</span>
              <small>SOLO STUDIO</small>
            </span>
          </a>
          <span className="header-tag">THE NEXT BIG THING STARTS SMALL</span>
          {state.phase === 'GAME_OVER' && reviewingStudio && (
            <button type="button" className="text-button" onClick={() => setReviewingStudio(false)}>
              Show results
            </button>
          )}
          {state.phase !== 'SETUP' && (
            <button type="button" className="text-button" onClick={() => setConfirmReset(true)}>
              <RotateCcw size={14} /> New production
            </button>
          )}
        </header>
        {state.phase === 'SETUP' ? (
          <SetupModal
            error={state.error}
            onStart={(config) => {
              setPaused(false);
              dispatch({ type: 'START', config });
            }}
          />
        ) : (
          <LayoutGroup id="game">
            <main className="game-page">
              <PhaseBanner
                state={state}
                busy={busy}
                paused={paused}
                speed={speed}
                onPause={() => setPaused(!paused)}
                onSpeed={setSpeed}
                onStep={() => dispatch({ type: 'STEP' })}
                onEnd={() => dispatch({ type: 'END_MARKET' })}
              />
              {state.error && (
                <div className="error" role="alert">
                  {state.error}
                  <button type="button" className="text-button" onClick={() => dispatch({ type: 'STEP' })}>
                    Retry step
                  </button>
                </div>
              )}
              <MarketRow
                state={state}
                busy={busy}
                selected={selectedValid}
                onCard={onCard}
                onHire={(id) => dispatch({ type: 'HIRE', id })}
                reducedMotion={reducedMotion}
              />
              {state.phase === 'BUTTON' && !state.buttonEffect && (
                <section className="phase-banner button-controls" aria-label="Button powers">
                  <p>
                    {buttonRules(state).mustRefreshMarket
                      ? 'Tasmania Devil requires a market refresh.'
                      : 'Activate your Button, or keep it ready for a later turn.'}{' '}
                    Fame is counted again after activation.
                  </p>
                  {buttonPowers(state).map((power) => (
                    <button
                      type="button"
                      className="secondary"
                      key={power}
                      onClick={() => dispatch({ type: 'USE_BUTTON', power })}
                    >
                      {power === 'market'
                        ? 'Refresh market'
                        : power === 'recast'
                          ? 'Recast studio'
                          : power === 'royalties'
                            ? 'Gain royalties and set Spotlight'
                            : 'Refresh and recast'}
                    </button>
                  ))}
                  {!buttonRules(state).mustRefreshMarket && (
                    <button
                      type="button"
                      className="primary"
                      onClick={() => dispatch({ type: 'SKIP_BUTTON' })}
                    >
                      Continue to market
                    </button>
                  )}
                </section>
              )}
              <div className="studio-layout">
                <PlayerGrid
                  state={state}
                  busy={busy}
                  selected={selectedValid}
                  onCard={onCard}
                  onPeek={inspectCard}
                  onDismiss={(id) => dispatch({ type: 'DISMISS', id })}
                  reducedMotion={reducedMotion}
                />
                <DeckAndDiscard
                  state={state}
                  reducedMotion={reducedMotion}
                  onInspect={(title, cards) => setInspect({ title, cards })}
                />
              </div>
              <div className="activity-strip" aria-live="polite">
                <span className="activity-dot" />
                <AnimatePresence mode="wait">
                  <motion.span
                    key={`${state.log.length}-${state.log.at(-1)}`}
                    initial={{ opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                  >
                    {state.log.at(-1)}
                  </motion.span>
                </AnimatePresence>
              </div>
              <details className="activity-history">
                <summary>Production notes · rules</summary>
                <p>
                  Fill the six core slots, score face-up cards, then spend fame on up to two actions.
                  Dismissals must leave at least three cards. Abilities are free and do not consume actions.
                  After the market: resolve mandatory effects, refill, discard{' '}
                  {state.config.soloRules === 'cheap-market'
                    ? 'the first two cards'
                    : state.config.soloRules === 'expensive-market'
                      ? 'the two most expensive cards'
                      : 'the first and last cards'}
                  , then refill again. A failed refill ends the game. Reach 30 fame at the fame check to win.
                </p>
                <ol>
                  {state.log.map((message, index) => (
                    <li key={index}>{message}</li>
                  ))}
                </ol>
              </details>
            </main>
          </LayoutGroup>
        )}
        <footer className="app-footer">
          <span>A little luck. A clever cast.</span>
          <span>Cast Toons · Solo adaptation</span>
        </footer>
        {state.choice && !inspect && (
          <Dialog title={state.choice.title}>
            <p className="dialog-description">
              {state.choice.kind === 'option'
                ? 'Choose an option to continue.'
                : state.choice.kind === 'refresh'
                  ? 'Choose any number of cards. Each selected card leaves the market, then the market refills.'
                  : 'Choose a highlighted card. This ability costs no fame or market action.'}
            </p>
            {state.choice.options && (
              <div className="dialog-actions option-actions">
                {state.choice.options.map((option) => (
                  <button
                    type="button"
                    className="secondary"
                    key={option.id}
                    onClick={() => {
                      dispatch({ type: 'CHOOSE', ids: [option.id] });
                      setSelected([]);
                    }}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            )}
            <div className="choice-cards">
              {choiceCards.map((card) => (
                <div className="choice-item" key={card.instanceId}>
                  <ToonCard
                    card={card}
                    eligible
                    selected={selectedValid.includes(card.instanceId)}
                    onClick={() => onCard(card.instanceId)}
                    onPeek={() => inspectCard(card)}
                    reducedMotion={reducedMotion}
                  />
                </div>
              ))}
            </div>
            {!state.choice.options && (
              <div className="dialog-actions">
                {state.choice.optional && (
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => {
                      dispatch({ type: 'CHOOSE', ids: [] });
                      setSelected([]);
                    }}
                  >
                    Skip effect
                  </button>
                )}
                <button
                  type="button"
                  className="primary"
                  disabled={!selectedValid.length && !state.choice.optional}
                  onClick={() => {
                    dispatch({ type: 'CHOOSE', ids: selectedValid });
                    setSelected([]);
                  }}
                >
                  Confirm {selectedValid.length ? `(${selectedValid.length})` : ''}
                </button>
              </div>
            )}
          </Dialog>
        )}
        {inspect && (
          <Dialog title={inspect.title} onClose={() => setInspect(null)}>
            {inspect.cards.some((card) => !card.faceUp) && (
              <p className="dialog-description">
                Peeking does not wake this card, change its score, or activate its abilities.
              </p>
            )}
            {!inspect.cards.length ? (
              <p>No cards in this pile.</p>
            ) : (
              <div className="inspect-cards">
                {inspect.cards.map((card) => (
                  <div key={card.instanceId} className="inspect-item">
                    <ToonCard card={{ ...card, faceUp: true }} reducedMotion />
                    <div>
                      <h3>{definition(card).name}</h3>
                      <p>
                        {definition(card).isStarter ? `Starting Pack ${definition(card).starterPack} · ` : ''}
                        Rank {definition(card).rank} · Base fame {definition(card).baseFame}
                      </p>
                      <p>{definition(card).specialEffectText}</p>
                      <p>{definition(card).abilityText}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Dialog>
        )}
        {confirmReset && (
          <Dialog title="Start a new production?" onClose={() => setConfirmReset(false)}>
            <p>Your current run will be discarded.</p>
            <div className="dialog-actions">
              <button type="button" className="secondary" onClick={() => setConfirmReset(false)}>
                Keep playing
              </button>
              <button type="button" className="primary" onClick={reset}>
                New game
              </button>
            </div>
          </Dialog>
        )}
        {state.phase === 'GAME_OVER' && !confirmReset && !inspect && !reviewingStudio && (
          <Dialog
            title={state.result === 'victory' ? 'Your cast is a hit!' : 'That’s a wrap'}
            onClose={() => setReviewingStudio(true)}
          >
            <div className="game-over">
              <motion.div initial={{ scale: 0.5, rotate: -15 }} animate={{ scale: 1, rotate: 0 }}>
                {state.result === 'victory' ? <Trophy size={60} /> : <Clapperboard size={60} />}
              </motion.div>
              <h3>
                {state.result === 'victory' ? 'A star-studded success.' : 'The casting call has closed.'}
              </h3>
              <p>
                {state.result === 'victory'
                  ? 'Your studio reached the fame target.'
                  : 'There weren’t enough toons left to refill the market.'}
              </p>
              <span>
                <Star size={17} /> {state.currentFame} fame · {state.round} rounds ·{' '}
                {gridCards(state).length + state.playerDeck.length} cast members
              </span>
              <button type="button" className="secondary" onClick={() => setReviewingStudio(true)}>
                Review studio
              </button>
              <button type="button" className="primary" onClick={reset}>
                Make another production
              </button>
            </div>
          </Dialog>
        )}
      </div>
    </MotionConfig>
  );
}
