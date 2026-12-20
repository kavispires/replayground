import { describe, expect, it } from 'vitest';
import { createGame, transition } from '../game/engine';
import { handState, testCatalog } from '../test/fixtures';
import { decodeSave, encodeSave, readSave, writeSave } from './gameSave';

describe('versioned local saves', () => {
  it('replays both movements without treating an intermediate position as a catch', () => {
    const catalog = testCatalog();
    catalog[0].values = [1, 1, 1];
    catalog[1].values = [7, 7, 7];
    const state = handState(catalog);
    const offered = transition(state, catalog, {
      type: 'offer',
      player: 'HUMAN',
      upUid: state.players.HUMAN.hand[0].uid,
      downUid: state.players.HUMAN.hand[1].uid,
    });
    const resolved = transition(offered, catalog, { type: 'draft', player: 'BOT', choice: 'up' });
    expect(resolved.outcome).toBeNull();
    expect(decodeSave(encodeSave(resolved, 'Medium', catalog), catalog).state).toEqual(resolved);
  });
  it('reports saves from the previous rules as incompatible instead of resuming them', () => {
    const catalog = testCatalog();
    const save = JSON.parse(encodeSave(createGame(catalog, 'old-rules'), 'Medium', catalog));
    save.version = 1;
    expect(() => decodeSave(JSON.stringify(save), catalog)).toThrow(
      'incompatible with simultaneous recruitment',
    );
  });
  it('resumes a pending offer and preserves RNG state', () => {
    const catalog = testCatalog();
    const state = createGame(catalog, 'resume');
    const up = state.players.HUMAN.hand[0];
    const down = state.players.HUMAN.hand.find((card) => card.cardId !== up.cardId);
    if (!down) throw new Error('Expected legal offer.');
    const pending = transition(state, catalog, {
      type: 'offer',
      player: 'HUMAN',
      upUid: up.uid,
      downUid: down.uid,
    });
    writeSave(pending, 'Hard', catalog);
    expect(readSave(catalog)?.state).toEqual(pending);
    const resumed = decodeSave(encodeSave(pending, 'Hard', catalog), catalog);
    expect(transition(resumed.state, catalog, { type: 'draft', player: 'BOT', choice: 'down' })).toEqual(
      transition(pending, catalog, { type: 'draft', player: 'BOT', choice: 'down' }),
    );
  });
  it('rejects changed catalogs, malformed saves, and duplicated physical cards', () => {
    const catalog = testCatalog();
    const state = createGame(catalog, 'save');
    const encoded = encodeSave(state, 'Medium', catalog);
    const changed = testCatalog();
    changed[0].name = 'Changed';
    expect(() => decodeSave(encoded, changed)).toThrow('definitions changed');
    expect(() => decodeSave('{', catalog)).toThrow('not valid JSON');
    const duplicate = structuredClone(state);
    duplicate.deck[0] = duplicate.players.HUMAN.hand[0];
    expect(() => encodeSave(duplicate, 'Medium', catalog)).toThrow('invariants');
    const moved = structuredClone(state);
    moved.players.HUMAN.position++;
    expect(() => encodeSave(moved, 'Medium', catalog)).toThrow('invariants');
  });
  it('ignores JSON property order when matching the same catalog', () => {
    const catalog = testCatalog();
    const reordered = catalog.map(({ color, imageId, quantity, values, name, id }) => ({
      color,
      imageId,
      quantity,
      values,
      name,
      id,
    }));
    expect(decodeSave(encodeSave(createGame(catalog, 'save'), 'Medium', catalog), reordered).difficulty).toBe(
      'Medium',
    );
  });
  it('surfaces storage failures rather than pretending saves succeeded', () => {
    const catalog = testCatalog();
    const failingStorage: Storage = {
      length: 0,
      clear() {},
      key() {
        return null;
      },
      getItem() {
        throw new Error('blocked');
      },
      removeItem() {
        throw new Error('blocked');
      },
      setItem() {
        throw new Error('quota');
      },
    };
    expect(() => readSave(catalog, failingStorage)).toThrow('blocked');
    expect(() => writeSave(createGame(catalog, 'save'), 'Medium', catalog, failingStorage)).toThrow('quota');
  });
});
