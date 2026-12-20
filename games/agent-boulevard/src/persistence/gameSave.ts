import { catalogFingerprint } from '../data/cards';
import { distanceToTarget, expandDeck, liveCopies, resolveOffer } from '../game/engine';
import {
  type CardCopy,
  type CardDefinition,
  DIFFICULTIES,
  type Difficulty,
  type GameState,
  otherPlayer,
  PLAYER_IDS,
} from '../game/types';

// Keep the storage key stable so old saves report incompatibility instead of disappearing.
// Retain the original key so saved missions still load after the rename.
export const SAVE_KEY = 'agent-avenue:game:v1';
export interface SavedGame {
  version: 2;
  fingerprint: string;
  difficulty: Difficulty;
  state: GameState;
}

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}
function copies(value: unknown): value is CardCopy[] {
  return (
    Array.isArray(value) &&
    value.every(
      (card: unknown) => object(card) && typeof card.uid === 'string' && typeof card.cardId === 'string',
    )
  );
}
const playerId = (value: unknown) => value === 'HUMAN' || value === 'BOT';
const integer = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value);

function stateShape(value: unknown): value is GameState {
  const invalid = () => false;
  if (
    !object(value) ||
    typeof value.seed !== 'string' ||
    !integer(value.rng) ||
    Number(value.rng) < 0 ||
    Number(value.rng) > 4294967295 ||
    !integer(value.turn) ||
    Number(value.turn) < 1 ||
    !playerId(value.activePlayer) ||
    !copies(value.deck) ||
    !copies(value.discard) ||
    !object(value.players) ||
    !object(value.phase)
  )
    return invalid();
  for (const id of PLAYER_IDS) {
    const player = value.players[id];
    if (
      !object(player) ||
      !integer(player.position) ||
      !copies(player.hand) ||
      player.hand.length > 4 ||
      !copies(player.recruited)
    )
      return invalid();
  }
  if (value.phase.kind === 'draft') {
    const offer = value.phase.offer;
    if (!object(offer) || !copies([offer.up, offer.down])) return invalid();
    if (!object(offer.up) || !object(offer.down) || offer.up.cardId === offer.down.cardId) return invalid();
  } else if (value.phase.kind === 'finished') {
    if (value.phase.unrecruited !== undefined) return invalid();
  } else if (value.phase.kind !== 'offer') return invalid();
  if (value.outcome !== null) {
    if (!object(value.outcome)) return invalid();
    if (value.outcome.winner === null) {
      if (!['exhaustion', 'no-legal-offer'].includes(String(value.outcome.reason))) return invalid();
    } else if (
      !playerId(value.outcome.winner) ||
      !['catch', 'WIN', 'LOSE'].includes(String(value.outcome.reason))
    )
      return invalid();
  }
  if ((value.outcome !== null) !== (value.phase.kind === 'finished')) return invalid();
  if (
    !Array.isArray(value.history) ||
    !value.history.every(
      (record: unknown, index) =>
        object(record) &&
        record.turn === index + 1 &&
        playerId(record.activePlayer) &&
        object(record.offer) &&
        copies([record.offer.up, record.offer.down]) &&
        ['up', 'down'].includes(String(record.choice)) &&
        Array.isArray(record.recruitments) &&
        record.recruitments.length === 2 &&
        record.recruitments.every(
          (recruitment: unknown) =>
            object(recruitment) &&
            playerId(recruitment.player) &&
            copies([recruitment.card]) &&
            integer(recruitment.count) &&
            Number(recruitment.count) >= 1 &&
            (integer(recruitment.value) || ['WIN', 'LOSE'].includes(String(recruitment.value))),
        ),
    )
  )
    return invalid();
  return true;
}

function assertState(value: unknown, catalog: CardDefinition[]): asserts value is GameState {
  const invalid = () => {
    throw new Error('Saved game is corrupt or violates game-state invariants. Discard it to start again.');
  };
  if (!stateShape(value)) return invalid();
  const state = value;
  const expected = expandDeck(catalog);
  const actual = liveCopies(state);
  if (
    actual.length !== expected.length ||
    new Set(actual.map((card) => card.uid)).size !== expected.length ||
    actual.some((card) => !expected.some((copy) => copy.uid === card.uid && copy.cardId === card.cardId))
  )
    return invalid();
  const historyCards = state.history.flatMap((record) => [
    record.offer.up,
    record.offer.down,
    ...record.recruitments.map((recruitment) => recruitment.card),
  ]);
  if (
    historyCards.some(
      (card) => !expected.some((copy) => copy.uid === card.uid && copy.cardId === card.cardId),
    )
  )
    return invalid();
  const replay: GameState = {
    seed: state.seed,
    rng: 0,
    turn: 1,
    deck: [],
    discard: [],
    players: {
      HUMAN: { position: 0, hand: [], recruited: [] },
      BOT: { position: 7, hand: [], recruited: [] },
    },
    activePlayer: state.history[0]?.activePlayer ?? state.activePlayer,
    phase: { kind: 'offer' },
    outcome: null,
    history: [],
  };
  for (const [index, record] of state.history.entries()) {
    if (record.activePlayer !== replay.activePlayer || replay.outcome) return invalid();
    if (record.offer.up.cardId === record.offer.down.cardId) return invalid();
    const resolved = resolveOffer(replay, catalog, record.offer, record.choice);
    if (
      resolved.length !== record.recruitments.length ||
      resolved.some((entry, i) => {
        const stored = record.recruitments[i];
        return (
          entry.player !== stored.player ||
          entry.value !== stored.value ||
          entry.count !== stored.count ||
          entry.card.uid !== stored.card.uid ||
          entry.card.cardId !== stored.card.cardId
        );
      })
    )
      return invalid();
    if (index + 1 < state.history.length) replay.activePlayer = otherPlayer(replay.activePlayer);
  }
  for (const id of PLAYER_IDS) {
    const actualPlayer = state.players[id];
    const replayed = replay.players[id];
    if (
      actualPlayer.position !== replayed.position ||
      actualPlayer.recruited.length !== replayed.recruited.length ||
      actualPlayer.recruited.some(
        (card, i) => card.uid !== replayed.recruited[i].uid || card.cardId !== replayed.recruited[i].cardId,
      )
    )
      return invalid();
  }
  if (
    replay.outcome &&
    (replay.outcome.winner !== state.outcome?.winner || replay.outcome.reason !== state.outcome.reason)
  )
    return invalid();
  if (!replay.outcome && state.outcome?.winner) return invalid();
  if (replay.phase.kind === 'finished' && state.phase.kind !== 'finished') return invalid();
  if (state.turn < state.history.length || state.turn > state.history.length + 1) return invalid();
  const last = state.history.at(-1);
  if (
    last &&
    state.activePlayer !==
      (state.turn === state.history.length ? last.activePlayer : otherPlayer(last.activePlayer))
  )
    return invalid();
  if (state.outcome?.reason === 'exhaustion') {
    if (
      state.deck.length ||
      state.discard.length ||
      PLAYER_IDS.every((id) => state.players[id].hand.length === 4)
    )
      return invalid();
  }
  if (state.outcome?.reason === 'no-legal-offer') {
    const pool = [...state.players[state.activePlayer].hand, ...state.deck, ...state.discard];
    if (new Set(pool.map((card) => card.cardId)).size >= 2) return invalid();
  }
  if (!state.outcome) {
    if (state.history.length !== state.turn - 1) return invalid();
    for (const id of PLAYER_IDS) {
      const expectedHand = state.phase.kind === 'draft' && id === state.activePlayer ? 2 : 4;
      if (state.players[id].hand.length !== expectedHand || distanceToTarget(state, id) <= 0)
        return invalid();
    }
    if (
      state.phase.kind === 'offer' &&
      new Set(state.players[state.activePlayer].hand.map((card) => card.cardId)).size < 2
    )
      return invalid();
  }
}

export function encodeSave(state: GameState, difficulty: Difficulty, catalog: CardDefinition[]): string {
  assertState(state, catalog);
  const save: SavedGame = { version: 2, fingerprint: catalogFingerprint(catalog), difficulty, state };
  return JSON.stringify(save);
}

export function decodeSave(raw: string, catalog: CardDefinition[]): SavedGame {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new Error('Saved game is not valid JSON. Discard it to start again.');
  }
  if (!object(value) || value.version !== 2)
    throw new Error('Saved game version is incompatible with simultaneous recruitment. Start a new mission.');
  if (value.fingerprint !== catalogFingerprint(catalog))
    throw new Error('Card definitions changed since this save.');
  const difficulty = DIFFICULTIES.find((level) => level === value.difficulty);
  if (!difficulty) throw new Error('Saved difficulty is invalid.');
  assertState(value.state, catalog);
  return { version: 2, fingerprint: String(value.fingerprint), difficulty, state: value.state };
}

export function readSave(catalog: CardDefinition[], storage: Storage = localStorage): SavedGame | null {
  const raw = storage.getItem(SAVE_KEY);
  return raw === null ? null : decodeSave(raw, catalog);
}
export function writeSave(
  state: GameState,
  difficulty: Difficulty,
  catalog: CardDefinition[],
  storage: Storage = localStorage,
): void {
  storage.setItem(SAVE_KEY, encodeSave(state, difficulty, catalog));
}
export const discardSave = (storage: Storage = localStorage): void => storage.removeItem(SAVE_KEY);
