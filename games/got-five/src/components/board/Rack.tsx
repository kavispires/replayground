/**
 * Rack component: displays a player's 5 tiles
 */

import type React from 'react';
import type { Player, Tile } from '../../engine/types';
import { Card } from '../common/Card';
import './Rack.css';

interface RackProps {
  player: Player;
  isHuman: boolean;
  revealHidden?: boolean;
  onTileClick: (tile: Tile) => void;
}

const Rack: React.FC<RackProps> = ({ player, isHuman, revealHidden = false, onTileClick }) => {
  const hideTile = isHuman && !revealHidden;

  return (
    <Card className="rack-card" size="small">
      <div className="rack-tiles">
        {player.rack.map((tile, index) => (
          <button
            key={index}
            type="button"
            className={`tile ${hideTile ? 'tile-hidden' : 'tile-visible'} tile-${tile.color}`}
            onClick={() => onTileClick(tile)}
            aria-label={
              hideTile
                ? `Your hidden tile in slot ${index + 1}`
                : `Tile ${tile.number}, ${tile.dotCount} dots`
            }
          >
            {!hideTile && (
              <div className="tile-content">
                <div className="tile-number">{tile.number}</div>
                <div className="tile-dots">
                  {Array.from({ length: tile.dotCount }).map((_, i) => (
                    <div key={i} className="dot" />
                  ))}
                </div>
              </div>
            )}
            {isHuman && <div className="tile-hidden-label">{index + 1}</div>}
          </button>
        ))}
      </div>
    </Card>
  );
};

export default Rack;
