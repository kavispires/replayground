export type CardValue = number | 'WIN' | 'LOSE';
export interface CardDefinition {
  id: string;
  name: string;
  values: [CardValue, CardValue, CardValue];
  quantity: number;
  imageId: string;
  color: string;
}
export interface CardCopy {
  uid: string;
  cardId: string;
}
export type PlayerId = 'HUMAN' | 'BOT';
export type Difficulty = 'Easy' | 'Medium' | 'Hard';
export const PLAYER_IDS: PlayerId[] = ['HUMAN', 'BOT'];
export const DIFFICULTIES: Difficulty[] = ['Easy', 'Medium', 'Hard'];
export const otherPlayer = (id: PlayerId): PlayerId => (id === 'HUMAN' ? 'BOT' : 'HUMAN');

export interface PlayerState {
  position: number;
  hand: CardCopy[];
  recruited: CardCopy[];
}
export type Outcome =
  | { winner: PlayerId; reason: 'catch' | 'WIN' | 'LOSE' }
  | { winner: null; reason: 'exhaustion' | 'no-legal-offer' };
export interface Offer {
  up: CardCopy;
  down: CardCopy;
}
export type Phase = { kind: 'offer' } | { kind: 'draft'; offer: Offer } | { kind: 'finished' };
export interface Recruitment {
  player: PlayerId;
  card: CardCopy;
  value: CardValue;
  count: number;
}
export interface TurnRecord {
  turn: number;
  activePlayer: PlayerId;
  offer: Offer;
  choice: 'up' | 'down';
  recruitments: Recruitment[];
}
export interface GameState {
  seed: string;
  rng: number;
  turn: number;
  deck: CardCopy[];
  discard: CardCopy[];
  players: Record<PlayerId, PlayerState>;
  activePlayer: PlayerId;
  phase: Phase;
  outcome: Outcome | null;
  history: TurnRecord[];
}
export type Action =
  | { type: 'offer'; player: PlayerId; upUid: string; downUid: string }
  | { type: 'draft'; player: PlayerId; choice: 'up' | 'down' };

export function definition(catalog: CardDefinition[], card: CardCopy): CardDefinition {
  const found = catalog.find((entry) => entry.id === card.cardId);
  if (!found) throw new Error(`Unknown card definition: ${card.cardId}`);
  return found;
}

export function countRecruited(player: PlayerState, cardId: string): number {
  return player.recruited.filter((card) => card.cardId === cardId).length;
}
