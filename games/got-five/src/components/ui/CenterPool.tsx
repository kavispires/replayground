/**
 * CenterPool component: displays face-up tiles in the center
 */

import type React from 'react';
import { useGameStore } from '../../engine/store';
import type { Tile } from '../../engine/types';
import { Empty } from '../common/Empty';
import './CenterPool.css';

interface CenterPoolProps {
  tiles: Tile[];
  onTileClick: (tile: Tile) => void;
}

const CenterPool: React.FC<CenterPoolProps> = ({ tiles, onTileClick }) => {
  const deckLength = useGameStore((state) => state.deck.length);

  if (tiles.length === 0) {
    return <Empty description="No tiles revealed yet" className="py-5" />;
  }

  return (
    <div className="center-pool">
      <div className="pool-grid">
        {tiles.map((tile, index) => (
          <button
            key={`${tile.id}-${index}`}
            type="button"
            className={`pool-tile pool-tile-${tile.color}`}
            onClick={() => onTileClick(tile)}
            aria-label={`Tile ${tile.number}, ${tile.dotCount} dots`}
          >
            <div className="pool-tile-content">
              <div className="pool-tile-number">{tile.number}</div>
              <div className="pool-tile-dots" aria-hidden="true">
                {Array.from({ length: tile.dotCount }).map((_, i) => (
                  <div key={i} className="pool-dot" />
                ))}
              </div>
            </div>
          </button>
        ))}
      </div>
      <div className="deck-remaining mt-3 text-center">
        <small>Deck: {deckLength} remaining</small>
      </div>
    </div>
  );
};

export default CenterPool;
