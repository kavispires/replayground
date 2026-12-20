import { useState } from 'react';
import { CARDS, SEASONS, STARTER_PACKS } from '../data/seasons';
import { Dialog } from './Dialog';
import { ToonCard } from './ToonCard';

export function CardCatalog({ onClose }: { onClose: () => void }) {
  const [search, setSearch] = useState('');
  const [deck, setDeck] = useState('all');
  const cards = CARDS.filter(
    (card) =>
      (deck === 'all' ||
        deck ===
          (card.isStarter
            ? `pack-${card.starterPack}`
            : card.isButtonCard
              ? 'button'
              : card.isCameo
                ? 'cameo'
                : `season-${card.season}`)) &&
      card.name.toLowerCase().includes(search.trim().toLowerCase()),
  ).sort(
    (a, b) =>
      Number(b.isStarter) - Number(a.isStarter) ||
      (a.starterPack ?? a.season ?? 4) - (b.starterPack ?? b.season ?? 4) ||
      a.rank - b.rank,
  );

  return (
    <Dialog title="All cards" onClose={onClose}>
      <div className="catalog-controls">
        <label>
          Search cards
          <input
            type="search"
            placeholder="Search by name"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <label>
          Card deck
          <select aria-label="Card deck" value={deck} onChange={(event) => setDeck(event.target.value)}>
            <option value="all">All cards</option>
            {STARTER_PACKS.map((pack) => (
              <option key={pack.id} value={`pack-${pack.id}`}>
                {pack.name}
              </option>
            ))}
            {SEASONS.map((season) => (
              <option key={season.id} value={`season-${season.id}`}>
                Season {season.id}
              </option>
            ))}
            <option value="button">Button cards</option>
            <option value="cameo">Legendary Cameos</option>
          </select>
        </label>
      </div>
      <p className="catalog-count" role="status">
        {cards.length} of {CARDS.length} card types
      </p>
      <div className="catalog-grid">
        {cards.map((card) => (
          <article key={card.id} className="catalog-card">
            <ToonCard
              card={{ cardId: card.id, instanceId: `catalog-${card.id}`, faceUp: true, placedOrder: 0 }}
              reducedMotion
            />
            <div className="catalog-details">
              <h3>{card.name}</h3>
              <p className="catalog-meta">
                {card.isStarter
                  ? `Starting Pack ${card.starterPack}`
                  : card.isButtonCard
                    ? 'Button card'
                    : card.isCameo
                      ? `Season ${card.season} · Legendary Cameo`
                      : `Season ${card.season} · Toon`}
              </p>
              <p className="catalog-meta">
                Rank {card.rank} · {card.count} copies
                {card.isStarter && card.soloCount !== undefined && ` · ${card.soloCount} in solo`}
              </p>
              {card.soloExcluded && <p className="catalog-badge">Multiplayer only</p>}
              {card.specialEffectText && <p>{card.specialEffectText}</p>}
              {card.abilityText && <p>{card.abilityText}</p>}
            </div>
          </article>
        ))}
      </div>
      {!cards.length && <p>No cards match your filters.</p>}
    </Dialog>
  );
}
