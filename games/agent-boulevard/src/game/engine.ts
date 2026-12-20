import { validateCatalog } from '../data/cards';
import { seedNumber, shuffle } from './random';
import {
  type Action,
  type CardCopy,
  type CardDefinition,
  countRecruited,
  definition,
  type GameState,
  type Offer,
  otherPlayer,
  PLAYER_IDS,
  type PlayerId,
  type Recruitment,
} from './types';

export const trackSpace = (position: number): number => ((position % 14) + 14) % 14;
export const distanceToTarget = (
  state: { players: Record<PlayerId, { position: number }> },
  id: PlayerId,
): number =>
  id === 'HUMAN'
    ? state.players.BOT.position - state.players.HUMAN.position
    : 14 - (state.players.BOT.position - state.players.HUMAN.position);

export function expandDeck(catalog: CardDefinition[]): CardCopy[] {
  return catalog.flatMap((card) =>
    Array.from({ length: card.quantity }, (_, index) => ({ uid: `${card.id}:${index}`, cardId: card.id })),
  );
}

function endDraw(state: GameState, reason: 'exhaustion' | 'no-legal-offer'): void {
  state.outcome = { winner: null, reason };
  state.phase = { kind: 'finished' };
}

function drawOne(state: GameState): CardCopy | undefined {
  if (!state.deck.length && state.discard.length) {
    const result = shuffle(state.discard, state.rng);
    state.deck = result.items;
    state.discard = [];
    state.rng = result.rng;
  }
  return state.deck.pop();
}

function refill(state: GameState, id: PlayerId): boolean {
  const hand = state.players[id].hand;
  while (hand.length < 4) {
    const card = drawOne(state);
    if (!card) {
      endDraw(state, 'exhaustion');
      return false;
    }
    hand.push(card);
  }
  return true;
}

function prepareOffer(state: GameState): void {
  const player = state.players[state.activePlayer];
  let attempts = 0;
  while (new Set(player.hand.map((card) => card.cardId)).size === 1) {
    const available = [...player.hand, ...state.deck, ...state.discard];
    if (new Set(available.map((card) => card.cardId)).size < 2) {
      endDraw(state, 'no-legal-offer');
      return;
    }
    state.discard.push(...player.hand);
    player.hand = [];
    if (!refill(state, state.activePlayer)) return;
    attempts++;
    if (attempts === 64 && new Set(player.hand.map((card) => card.cardId)).size === 1) {
      // An exceptionally unlucky redraw must not lock the UI. Preserve every copy,
      // but condition this final shuffle on a hand containing two different names.
      const result = shuffle([...player.hand, ...state.deck, ...state.discard], state.rng);
      const first = result.items.pop();
      if (!first) throw new Error('Redraw pool unexpectedly empty.');
      const differentIndex = result.items.findIndex((card) => card.cardId !== first.cardId);
      if (differentIndex < 0) throw new Error('Redraw pool lost its different-name card.');
      const [different] = result.items.splice(differentIndex, 1);
      player.hand = [first, different, ...result.items.splice(-2)];
      state.deck = result.items;
      state.discard = [];
      state.rng = result.rng;
    }
  }
}

export function createGame(
  catalog: CardDefinition[],
  seed: string,
  activePlayer: PlayerId = 'HUMAN',
): GameState {
  const checked = validateCatalog(catalog);
  if (checked.errors.length) throw new Error(checked.errors.join('\n'));
  const result = shuffle(expandDeck(catalog), seedNumber(seed));
  const state: GameState = {
    seed,
    rng: result.rng,
    turn: 1,
    deck: result.items,
    discard: [],
    players: {
      HUMAN: { position: 0, hand: [], recruited: [] },
      BOT: { position: 7, hand: [], recruited: [] },
    },
    activePlayer,
    phase: { kind: 'offer' },
    outcome: null,
    history: [],
  };
  for (const id of PLAYER_IDS) if (!refill(state, id)) return state;
  prepareOffer(state);
  return state;
}

export function recruit(
  state: GameState,
  catalog: CardDefinition[],
  id: PlayerId,
  card: CardCopy,
): Recruitment {
  const player = state.players[id];
  player.recruited.push(card);
  const count = countRecruited(player, card.cardId);
  const value = definition(catalog, card).values[Math.min(count - 1, 2)];
  if (typeof value === 'number') {
    const position = player.position + value;
    if (!Number.isSafeInteger(position)) throw new Error('Movement exceeds the safe integer range.');
    player.position = position;
  }
  return { player: id, card, count, value };
}

export function resolveOffer(
  state: GameState,
  catalog: CardDefinition[],
  offer: Offer,
  choice: 'up' | 'down',
): Recruitment[] {
  const drafter = otherPlayer(state.activePlayer);
  const offeringCard = choice === 'up' ? offer.down : offer.up;
  const draftingCard = offer[choice];
  const recruitments = [
    recruit(state, catalog, state.activePlayer, offeringCard),
    recruit(state, catalog, drafter, draftingCard),
  ];
  // Both effects apply before adjudication; conflicting special effects retain offerer priority.
  const special = recruitments.find((record) => record.value === 'WIN' || record.value === 'LOSE');
  if (special?.value === 'WIN') state.outcome = { winner: special.player, reason: 'WIN' };
  else if (special?.value === 'LOSE') state.outcome = { winner: otherPlayer(special.player), reason: 'LOSE' };
  else {
    for (const id of PLAYER_IDS) {
      if (distanceToTarget(state, id) <= 0) state.outcome = { winner: id, reason: 'catch' };
    }
  }
  if (state.outcome) state.phase = { kind: 'finished' };
  return recruitments;
}

export function transition(previous: GameState, catalog: CardDefinition[], action: Action): GameState {
  if (previous.outcome) throw new Error('The game has already ended.');
  const state = structuredClone(previous);
  if (action.type === 'offer') {
    if (state.phase.kind !== 'offer' || action.player !== state.activePlayer)
      throw new Error('Only the active player may offer during the offer phase.');
    const hand = state.players[action.player].hand;
    const up = hand.find((card) => card.uid === action.upUid);
    const down = hand.find((card) => card.uid === action.downUid);
    if (!up || !down) throw new Error('Both offered cards must belong to the active hand.');
    if (up.cardId === down.cardId) throw new Error('Offer two differently named cards.');
    state.players[action.player].hand = hand.filter((card) => card.uid !== up.uid && card.uid !== down.uid);
    state.phase = { kind: 'draft', offer: { up, down } };
    return state;
  }
  if (state.phase.kind !== 'draft' || action.player !== otherPlayer(state.activePlayer))
    throw new Error('Only the opponent may choose during the draft phase.');
  if (!['up', 'down'].includes(action.choice)) throw new Error('Choose the face-up or face-down card.');
  const offer = state.phase.offer;
  const recruitments = resolveOffer(state, catalog, offer, action.choice);
  state.history.push({
    turn: state.turn,
    activePlayer: state.activePlayer,
    offer,
    choice: action.choice,
    recruitments,
  });
  if (state.outcome) return state;
  for (const id of PLAYER_IDS) if (!refill(state, id)) return state;
  state.activePlayer = otherPlayer(state.activePlayer);
  state.turn++;
  state.phase = { kind: 'offer' };
  prepareOffer(state);
  return state;
}

export function liveCopies(state: GameState): CardCopy[] {
  return [
    ...state.deck,
    ...state.discard,
    ...PLAYER_IDS.flatMap((id) => [...state.players[id].hand, ...state.players[id].recruited]),
    ...(state.phase.kind === 'draft' ? [state.phase.offer.up, state.phase.offer.down] : []),
  ];
}
