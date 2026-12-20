/** Reverse-chronological, persisted record of every completed turn and final guess. */

import type React from 'react';
import type { Guess, Player, Round, Turn } from '../../engine/types';
import { Card } from '../common/Card';
import { Empty } from '../common/Empty';
import { Tag } from '../common/Tag';
import './GameLog.css';

interface GameLogProps {
  rounds: Round[];
  currentRound: Round;
}

type LogEvent =
  { kind: 'turn'; timestamp: number; turn: Turn } | { kind: 'guess'; timestamp: number; guess: Guess };

const GameLog: React.FC<GameLogProps> = ({ rounds, currentRound }) => {
  const allRounds = [...rounds];
  if (!allRounds.some((round) => round.id === currentRound.id)) {
    allRounds.push(currentRound);
  }

  const hasEvents = allRounds.some((round) => round.turns.length > 0 || round.guesses.length > 0);

  return (
    <Card title="Game Log" className="game-log" headClassName="game-log-head" size="small">
      {!hasEvents ? (
        <Empty description="No turns played yet" />
      ) : (
        <div className="game-log-rounds">
          {allRounds
            .slice()
            .reverse()
            .map((round) => (
              <RoundLog key={round.id} round={round} />
            ))}
        </div>
      )}
    </Card>
  );
};

const RoundLog: React.FC<{ round: Round }> = ({ round }) => {
  const events: LogEvent[] = [
    ...round.turns.map((turn) => ({
      kind: 'turn' as const,
      timestamp: turn.answer.timestamp,
      turn,
    })),
    ...round.guesses.map((guess) => ({
      kind: 'guess' as const,
      timestamp: guess.timestamp,
      guess,
    })),
  ].sort((left, right) => right.timestamp - left.timestamp);

  if (events.length === 0) return null;

  return (
    <section className="game-log-round">
      <div className="game-log-round-title">
        <strong>Round {round.roundNumber}</strong>
        {round.winner && <Tag color="gold">{round.winner.playerName} won</Tag>}
      </div>
      <ol className="game-log-events">
        {events.map((event, index) => (
          <li key={`${event.kind}-${event.timestamp}-${index}`}>
            {event.kind === 'turn' ? (
              <TurnLog turn={event.turn} players={round.players} />
            ) : (
              <GuessLog guess={event.guess} players={round.players} />
            )}
          </li>
        ))}
      </ol>
    </section>
  );
};

const TurnLog: React.FC<{ turn: Turn; players: Player[] }> = ({ turn, players }) => {
  const playerName = getPlayerName(players, turn.action.playerId);
  const availableTiles = turn.centerPoolAfterReveal?.map((tile) => tile.number).join(', ');
  const actionResult =
    turn.action.actionType === 'sort'
      ? describeSort(turn.answer.sortPosition)
      : `compared with Slot ${(turn.action.targetSlot ?? 0) + 1}: ${
          turn.answer.sameDotCount ? 'same dots' : 'different dots'
        }`;

  return (
    <div className="game-log-entry">
      <div className="game-log-entry-heading">
        <Tag color={turn.action.actionType === 'sort' ? 'blue' : 'green'}>Turn {turn.turnNumber}</Tag>
        <strong>{playerName}</strong>
      </div>
      <div>
        Drew <strong>{turn.revealedTile ? `tile ${turn.revealedTile.number}` : 'a tile'}</strong>
        {' → '}Available: <strong>{availableTiles || 'not recorded'}</strong>
        {' → '}
        {turn.action.actionType.toUpperCase()} with tile <strong>{turn.action.targetTile.number}</strong> —{' '}
        {actionResult}.
      </div>
    </div>
  );
};

const GuessLog: React.FC<{ guess: Guess; players: Player[] }> = ({ guess, players }) => (
  <div className="game-log-entry">
    <div className="game-log-entry-heading">
      <Tag color={guess.isCorrect ? 'success' : 'error'}>Final Guess</Tag>
      <strong>{getPlayerName(players, guess.playerId)}</strong>
    </div>
    <div>
      Guessed <strong>{guess.guessedTiles.map((tile) => tile.number).join(', ')}</strong>
      {' — '}
      {guess.isCorrect ? 'correct' : 'incorrect'}.
    </div>
  </div>
);

function getPlayerName(players: Player[], playerId: string): string {
  return players.find((player) => player.id === playerId)?.name ?? playerId;
}

function describeSort(position: number | undefined): string {
  if (position === undefined) return 'placement not recorded';
  if (position === 0) return 'before Slot 1';
  if (position === 5) return 'after Slot 5';
  return `between Slot ${position} and Slot ${position + 1}`;
}

export default GameLog;
