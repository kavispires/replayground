/**
 * Main game board component for Got Five!
 * Displays the board layout with player racks, center pool, and game status.
 */

import clsx from 'clsx';
import type React from 'react';
import { useState } from 'react';
import { useGameStore } from '../../engine/store';
import type { Player, Tile } from '../../engine/types';
import { GamePhase, TurnStage } from '../../engine/types';
import { Button } from '../common/Button';
import { Card } from '../common/Card';
import { Tag } from '../common/Tag';
import { message } from '../common/toast';
import ActionModal from '../ui/ActionModal';
import CenterPool from '../ui/CenterPool';
import PlayerInfo from './PlayerInfo';
import Rack from './Rack';
import './GameTable.css';

interface GameTableProps {
  onGameEnd?: () => void;
  guessMode: boolean;
  onGuessModeChange: (active: boolean) => void;
}

const GameTable: React.FC<GameTableProps> = ({ onGameEnd, guessMode, onGuessModeChange }) => {
  const players = useGameStore((state) => state.players);
  const centerPool = useGameStore((state) => state.centerPool);
  const currentPlayerId = useGameStore((state) => state.currentPlayerId);
  const gamePhase = useGameStore((state) => state.gamePhase);
  const turnStage = useGameStore((state) => state.turnStage);
  const currentRound = useGameStore((state) => state.currentRound);
  const revealTile = useGameStore((state) => state.revealTile);
  const playBotTurn = useGameStore((state) => state.playBotTurn);

  const [actionModalOpen, setActionModalOpen] = useState(false);
  const [selectedTile, setSelectedTile] = useState<Tile | null>(null);
  const currentPlayer = players.find((player) => player.id === currentPlayerId);
  const isHumanTurn = Boolean(currentPlayer && !currentPlayer.isBot);

  const handleTileClick = (tile: Tile) => {
    if (!isHumanTurn) {
      message.info('Waiting for your turn...');
      return;
    }
    if (turnStage !== TurnStage.ACTION) {
      message.info('Reveal a tile before choosing a question.');
      return;
    }
    if (!centerPool.some((poolTile) => poolTile.id === tile.id)) {
      message.info('Choose a tile from the center pool.');
      return;
    }
    setSelectedTile(tile);
    setActionModalOpen(true);
  };

  const handleTurnButton = () => {
    if (isHumanTurn) revealTile();
    else playBotTurn();
  };

  const renderPlayer = (player: Player | undefined) => {
    if (!player) return null;

    return (
      <div>
        <PlayerInfo player={player} isCurrentPlayer={player.id === currentPlayerId} />
        <Rack
          player={player}
          isHuman={!player.isBot}
          revealHidden={!player.isBot && gamePhase === GamePhase.ROUND_END}
          onTileClick={handleTileClick}
        />
      </div>
    );
  };

  return (
    <div className="game-table">
      <Card className="game-board" bordered={false}>
        {/* Header: Game Status */}
        <div className="game-header mb-6 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="game-phase-label">Round {currentRound.roundNumber}</span>
            <Tag color={isHumanTurn ? 'green' : 'blue'}>
              {isHumanTurn
                ? turnStage === TurnStage.REVEAL
                  ? 'Your Turn · Reveal first'
                  : 'Your Turn · Choose a tile'
                : `${currentPlayer?.name}'s Turn`}
            </Tag>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isHumanTurn && (
              <Button
                size="large"
                variant={guessMode ? 'primary' : 'default'}
                onClick={() => onGuessModeChange(!guessMode)}
                disabled={gamePhase !== GamePhase.PLAYING || turnStage !== TurnStage.REVEAL}
              >
                {guessMode ? 'Cancel Final Guess' : 'Make Final Guess'}
              </Button>
            )}
            <Button
              variant="primary"
              size="large"
              onClick={handleTurnButton}
              disabled={
                gamePhase !== GamePhase.PLAYING ||
                (isHumanTurn && (turnStage !== TurnStage.REVEAL || guessMode))
              }
            >
              {isHumanTurn ? 'Reveal Tile' : `Run ${currentPlayer?.name}'s Turn`}
            </Button>
          </div>
        </div>

        {/* Main Board Layout: Center position with opponent racks around */}
        {/* Container queries keep the board readable when the sidebar squeezes it. */}
        <div className="@container">
          <div className="-mx-2 flex flex-wrap items-center justify-center gap-y-4">
            {/* Top Player (Bot 1) */}
            <div className={clsx(POSITION_CLASS, '@min-[480px]:w-1/2 @min-[720px]:w-1/3', 'top-position')}>
              {renderPlayer(players[0])}
            </div>

            {/* Center: Center Pool */}
            <div className={clsx(POSITION_CLASS, '@min-[720px]:w-1/3', 'center-position')}>
              <Card title="Center Pool" size="small">
                <CenterPool tiles={centerPool} onTileClick={handleTileClick} />
              </Card>
            </div>

            {/* Top-Right Player (Bot 2) */}
            <div
              className={clsx(POSITION_CLASS, '@min-[480px]:w-1/2 @min-[720px]:w-1/3', 'top-right-position')}
            >
              {renderPlayer(players[1])}
            </div>
          </div>

          {/* Bottom: Human Player and Bot 3 */}
          <div className="-mx-2 mt-8 flex flex-wrap items-center justify-center gap-y-4">
            {/* Bottom-Left: Human */}
            <div className={clsx(POSITION_CLASS, '@min-[480px]:w-1/2', 'bottom-left-position')}>
              {renderPlayer(players[2])}
            </div>

            {/* Bottom-Right: Bot 3 */}
            <div className={clsx(POSITION_CLASS, '@min-[480px]:w-1/2', 'bottom-right-position')}>
              {renderPlayer(players[3])}
            </div>
          </div>
        </div>
      </Card>

      {!isHumanTurn && turnStage === TurnStage.REVEAL && (
        <p className="ai-turn-hint">
          Press “Run {currentPlayer?.name}'s Turn” to let the bot guess or play one complete turn.
        </p>
      )}

      {currentRound.turns.length > 0 &&
        (() => {
          const lastTurn = currentRound.turns[currentRound.turns.length - 1];
          const actor = players.find((player) => player.id === lastTurn.action.playerId);
          if (!actor?.isBot) return null;
          return (
            <p className="ai-action-result">
              <strong>{actor.name}</strong> played <strong>{lastTurn.action.actionType.toUpperCase()}</strong>{' '}
              with tile <strong>{lastTurn.action.targetTile.number}</strong>
              {lastTurn.action.actionType === 'compare' &&
                ` against Slot ${(lastTurn.action.targetSlot ?? 0) + 1}`}
              {lastTurn.action.actionType === 'sort' &&
                ` — ${getSortResultText(lastTurn.answer.sortPosition)}`}
              .
            </p>
          );
        })()}

      {/* Action Modal for selecting action type */}
      {selectedTile && (
        <ActionModal open={actionModalOpen} onClose={() => setActionModalOpen(false)} tile={selectedTile} />
      )}

      {/* Game Phase Overlay for Round End */}
      {gamePhase === GamePhase.ROUND_END && currentRound.winner && (
        <Card className="round-end-overlay mt-6 text-center">
          <h2>Round End</h2>
          <p>
            <strong>{currentRound.winner.playerName}</strong> wins the round!
          </p>
          <Button variant="primary" size="large" onClick={onGameEnd}>
            Next Round
          </Button>
        </Card>
      )}
    </div>
  );
};

export default GameTable;

const POSITION_CLASS = 'board-position w-full';

function getSortResultText(position: number | undefined): string {
  if (position === undefined) return 'placement pending';
  if (position === 0) return 'before Slot 1';
  if (position === 5) return 'after Slot 5';
  return `between Slot ${position} and Slot ${position + 1}`;
}
