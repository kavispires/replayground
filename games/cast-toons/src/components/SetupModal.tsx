import { ArrowRight, Clapperboard, Layers3, SlidersHorizontal, Star } from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';
import { BUTTON_CARDS, CAMEO_CARDS, CARDS, SEASONS, STARTER_PACKS } from '../data/seasons';
import { DEFAULT_CONFIG, poolDetails } from '../engine/deckBuilder';
import type { Difficulty, SetupConfig, SoloRules } from '../engine/types';
import { CardCatalog } from './CardCatalog';

export function SetupModal({
  onStart,
  error,
}: {
  onStart: (config: SetupConfig) => void;
  error: string | null;
}) {
  const [config, setConfig] = useState(DEFAULT_CONFIG);
  const [showCatalog, setShowCatalog] = useState(false);
  const details = poolDetails(config);
  const starters = CARDS.filter(
    (c) => c.starterPack === config.starterPack && c.isStarter && !c.soloExcluded,
  );
  function toggleSeason(id: number) {
    const enabled = config.seasons.includes(id);
    setConfig({
      ...config,
      buttonCardId:
        enabled && BUTTON_CARDS.some((card) => card.id === config.buttonCardId && card.requiredSeason === id)
          ? null
          : config.buttonCardId,
      seasons: enabled ? config.seasons.filter((season) => season !== id) : [...config.seasons, id],
      cameoCardIds: enabled
        ? config.cameoCardIds.filter(
            (cardId) => !CAMEO_CARDS.some((card) => card.id === cardId && card.season === id),
          )
        : config.cameoCardIds,
      selectedCardIds: enabled
        ? config.selectedCardIds.filter((cardId) => !CARDS.some((c) => c.id === cardId && c.season === id))
        : [
            ...config.selectedCardIds,
            ...CARDS.filter((c) => c.season === id && !c.isStarter && !c.isCameo && !c.soloExcluded).map(
              (c) => c.id,
            ),
          ],
    });
  }
  const valid = details.count >= details.required && config.seasons.length > 0;
  return (
    <motion.main className="setup-page" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
      <div className="setup-intro">
        <span className="eyebrow">
          <Clapperboard size={16} /> A ONE-PLAYER DOUBLE FEATURE
        </span>
        <h1>
          A small cast.
          <br />A <em>big</em> break.
        </h1>
        <p>
          Flip your toons, build your cast, and make a hit. Reach <strong>30 fame</strong> before the market
          runs dry.
        </p>
        <div className="intro-art" aria-hidden="true">
          <span>🐊</span>
          <span>🐇</span>
          <span>🦍</span>
          <span className="intro-star">✦</span>
        </div>
        <div className="rule-teaser">
          <span>
            <b>01</b> Flip your cast
          </span>
          <span>
            <b>02</b> Count the fame
          </span>
          <span>
            <b>03</b> Hire & dismiss
          </span>
        </div>
        <button type="button" className="secondary catalog-button" onClick={() => setShowCatalog(true)}>
          <Layers3 size={16} /> Browse all cards
        </button>
      </div>
      <section className="setup-panel" aria-label="Game setup">
        <div className="section-heading">
          <span className="eyebrow">YOUR NEXT PRODUCTION</span>
          <h2>Set the stage</h2>
        </div>
        <fieldset>
          <legend>Starting card pack</legend>
          <div className="starter-pack-options">
            {STARTER_PACKS.map((pack) => (
              <button
                type="button"
                key={pack.id}
                className={config.starterPack === pack.id ? 'option active' : 'option'}
                onClick={() => setConfig({ ...config, starterPack: pack.id })}
                aria-pressed={config.starterPack === pack.id}
                aria-label={pack.name}
              >
                <strong>Pack {pack.id}</strong>
              </button>
            ))}
          </div>
          <p className="starter-summary">
            {starters.map((c) => `${c.soloCount ?? c.count}× ${c.name}`).join(' · ')}
          </p>
        </fieldset>
        <fieldset>
          <legend>
            <Layers3 size={15} /> Toon deck mixer
          </legend>
          <div className="mixer-options season-options">
            {SEASONS.map((season) => (
              <label
                key={season.id}
                className={`mixer-chip ${config.seasons.includes(season.id) ? 'active' : ''}`}
              >
                <input
                  type="checkbox"
                  aria-label={`Season ${season.id}`}
                  checked={config.seasons.includes(season.id)}
                  onChange={() => toggleSeason(season.id)}
                />
                S{season.id}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend>Button card</legend>
          <label className="button-card-selection">
            <span>Choose one rank-26 card type</span>
            <select
              aria-label="Button card"
              value={config.buttonCardId ?? ''}
              onChange={(event) => setConfig({ ...config, buttonCardId: event.target.value || null })}
            >
              <option value="">No Button</option>
              <option value="random">Random</option>
              {BUTTON_CARDS.filter(
                (card) => !card.requiredSeason || config.seasons.includes(card.requiredSeason),
              ).map((card) => (
                <option key={card.id} value={card.id}>
                  {card.name}
                </option>
              ))}
            </select>
          </label>
          <p className="button-description">
            {config.buttonCardId
              ? 'Adds both copies to the toon deck. Your Button starts face up. Activate it after scoring to refresh the market or recast.'
              : 'Optional for any season. Choose one Button card type to enable Button play.'}
          </p>
        </fieldset>
        <fieldset>
          <legend>Legendary Cameos</legend>
          <div className="mixer-options">
            {CAMEO_CARDS.filter((card) => card.season && config.seasons.includes(card.season)).map((card) => (
              <label className="mixer-chip" key={card.id}>
                <input
                  type="checkbox"
                  checked={config.cameoCardIds.includes(card.id)}
                  onChange={(event) =>
                    setConfig({
                      ...config,
                      cameoCardIds: event.target.checked
                        ? [...config.cameoCardIds, card.id]
                        : config.cameoCardIds.filter((id) => id !== card.id),
                    })
                  }
                />
                {card.name} Cameo
              </label>
            ))}
          </div>
          <p className="button-description">
            Optional matching rank-27 cards. Use once, then return to the box, or save for a later round.
          </p>
        </fieldset>
        <fieldset>
          <legend>Solo Rules</legend>
          <label className="button-card-selection">
            <span>End-of-round market discards</span>
            <select
              aria-label="Solo Rules"
              value={config.soloRules}
              onChange={(event) => setConfig({ ...config, soloRules: event.target.value as SoloRules })}
            >
              <option value="default">Default</option>
              <option value="cheap-market">Cheap Market</option>
              <option value="expensive-market">Expensive Market</option>
            </select>
          </label>
          <p className="button-description">
            Replenish the market, then discard{' '}
            {config.soloRules === 'cheap-market'
              ? 'the first two cards'
              : config.soloRules === 'expensive-market'
                ? 'the two most expensive cards'
                : 'the first and last cards'}
            . Replenish again afterward.
          </p>
        </fieldset>
        <fieldset>
          <legend>Difficulty</legend>
          <div className="difficulty-options">
            {(['easy', 'normal', 'hard'] satisfies Difficulty[]).map((level) => (
              <button
                type="button"
                key={level}
                onClick={() => setConfig({ ...config, difficulty: level })}
                className={`difficulty ${config.difficulty === level ? 'active' : ''}`}
                aria-pressed={config.difficulty === level}
              >
                {level}
              </button>
            ))}
          </div>
        </fieldset>
        <details className="granular">
          <summary>
            <SlidersHorizontal size={14} /> Customize individual card sets <span>{details.count} cards</span>
          </summary>
          <div className="card-selector">
            {CARDS.filter(
              (c) =>
                c.season !== undefined &&
                config.seasons.includes(c.season) &&
                !c.isStarter &&
                !c.isCameo &&
                !c.soloExcluded,
            ).map((card) => (
              <label key={card.id}>
                <input
                  type="checkbox"
                  checked={config.selectedCardIds.includes(card.id)}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      selectedCardIds: e.target.checked
                        ? [...config.selectedCardIds, card.id]
                        : config.selectedCardIds.filter((id) => id !== card.id),
                    })
                  }
                />
                <span>{card.name}</span>
                <small>
                  {card.count}× · Rank {card.rank}
                </small>
              </label>
            ))}
          </div>
        </details>
        <div className="setup-stats">
          <span>
            <b>{details.prices.length}</b> market slots
          </span>
          <span>
            <b>{details.discard}</b> setup discards
          </span>
          <span>
            <b>{Math.max(0, details.count - details.discard - details.prices.length)}</b> deck remaining
          </span>
        </div>
        <p className="setup-mode">
          {details.combined
            ? `Combined mode: keep 31 / 28 / 25 cards ${details.keepAfterMarket ? 'after' : 'before'} dealing the market.`
            : 'Single-season solo rules. Multiplayer-only cards are excluded.'}
        </p>
        {!valid && (
          <p className="error" role="alert">
            Select at least {details.required} market cards and one season.
          </p>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button
          type="button"
          className="primary start-button"
          disabled={!valid}
          onClick={() => onStart({ ...config, seed: crypto.getRandomValues(new Uint32Array(1))[0] })}
        >
          Let’s make a hit <ArrowRight size={18} />
        </button>
        <span className="setup-footnote">
          <Star size={12} /> No opponents. Just you and the next big thing.
        </span>
      </section>
      {showCatalog && <CardCatalog onClose={() => setShowCatalog(false)} />}
    </motion.main>
  );
}
