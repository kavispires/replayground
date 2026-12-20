import {
  type CardCopy,
  type CardDefinition,
  type GameState,
  otherPlayer,
  type PlayerId,
  type PlayerState,
} from './types';

export interface Observation {
  catalog: CardDefinition[];
  viewer: PlayerId;
  activePlayer: PlayerId;
  phase: 'offer' | 'draft';
  turn: number;
  hand: CardCopy[];
  players: Record<PlayerId, Pick<PlayerState, 'position' | 'recruited'>>;
  discard: CardCopy[];
  faceUp: CardCopy | null;
}

export function observe(state: GameState, catalog: CardDefinition[], viewer: PlayerId): Observation {
  if (state.phase.kind === 'finished') throw new Error('There is no bot decision after game end.');
  if (
    (state.phase.kind === 'offer' && viewer !== state.activePlayer) ||
    (state.phase.kind === 'draft' && viewer !== otherPlayer(state.activePlayer))
  )
    throw new Error('This player has no decision in the current phase.');
  return structuredClone({
    catalog,
    viewer,
    activePlayer: state.activePlayer,
    phase: state.phase.kind,
    turn: state.turn,
    hand: state.players[viewer].hand,
    players: {
      HUMAN: { position: state.players.HUMAN.position, recruited: state.players.HUMAN.recruited },
      BOT: { position: state.players.BOT.position, recruited: state.players.BOT.recruited },
    },
    discard: state.discard,
    faceUp: state.phase.kind === 'draft' ? state.phase.offer.up : null,
  });
}

export function unseenCards(observation: Observation, includeOwnHand = false): CardDefinition[] {
  const known = [
    ...observation.players.HUMAN.recruited,
    ...observation.players.BOT.recruited,
    ...observation.discard,
    ...(includeOwnHand ? [] : observation.hand),
    ...(observation.faceUp ? [observation.faceUp] : []),
  ];
  return observation.catalog.flatMap((card) => {
    const left = card.quantity - known.filter((copy) => copy.cardId === card.id).length;
    if (left < 0) throw new Error(`Inconsistent public card count for ${card.name}.`);
    return Array.from({ length: left }, () => card);
  });
}
