import { definition } from '../data/seasons';
import { resolvePlacement } from './abilityRegistry';
import {
  bonusCell,
  cellAt,
  dismissCard,
  flipCard,
  gridCards,
  locate,
  moveCard,
  note,
  queueTrigger,
  recordPlacement,
  returnCard,
  swapSlots,
} from './helpers';
import { griffinArrange, phoenixRecall } from './legendaryMechanics';
import { hibernate } from './roundMechanics';
import { wake } from './skyAndRecall';
import { effectSignature, emit } from './telemetry';
import type { GameState } from './types';

export function flipStep(state: GameState) {
  if (!state.events) {
    resolveFlipStep(state);
    return;
  }
  const sourceId = state.revealedCardId ? state.placementEffects[0]?.sourceId : state.automatic[0]?.sourceId;
  const before = sourceId ? effectSignature(state) : undefined;
  resolveFlipStep(state);
  if (sourceId) emit(state, { type: 'effect', sourceId, success: before !== effectSignature(state) });
}
function resolveFlipStep(state: GameState) {
  if (state.revealedCardId) {
    const card = gridCards(state).find((item) => item.instanceId === state.revealedCardId);
    if (!card) throw new Error('The revealed card is missing from the grid.');
    const effect = state.placementEffects.shift();
    if (effect) {
      if (effect.type === 'hibernate') hibernate(state, card);
      if (effect.type === 'conditionalStack') {
        const source = gridCards(state).find((card) => card.instanceId === effect.sourceId);
        if (source && definition(card).rank < definition(source).rank)
          state.choice = {
            kind: 'stack',
            title: 'Kangaroo: stack the lower-rank card?',
            candidates: [card.instanceId],
            sourceId: source.instanceId,
            optional: true,
          };
      }
      if (effect.type === 'swap') {
        const source = locate(state, effect.sourceId);
        const target = locate(state, card.instanceId);
        if (source && target) swapSlots(state, source, target);
        else note(state, 'The pending swap no longer has two grid slots.');
      }
      if (effect.type === 'flip' && !definition(card).flags.cannotBeFlipped) {
        card.faceUp = false;
        note(state, 'Eagle turned the next card face down.');
      }
      if (
        effect.type === 'return' &&
        card.faceUp &&
        definition(card).rank <= (effect.maxRank ?? 0) &&
        returnCard(state, card)
      ) {
        state.revealedCardId = null;
        state.placementEffects = [];
      }
      return;
    }
    state.revealedCardId = null;
    resolvePlacement(state, card);
    return;
  }
  const task = state.automatic.shift();
  if (task) {
    if (task.type === 'phoenixRecall' || task.type === 'griffinArrange') {
      if (task.type === 'phoenixRecall') phoenixRecall(state, task.sourceId);
      else griffinArrange(state, task.sourceId);
      return;
    }
    if (task.type === 'moveStack') {
      const source = locate(state, task.sourceId);
      if (!source) throw new Error('The rearranged stack is missing.');
      swapSlots(state, source, cellAt(state, task.row, task.col));
      return;
    }
    if (
      task.type === 'flipCard' ||
      task.type === 'flipFaceUp' ||
      task.type === 'swapSlots' ||
      task.type === 'dismissGrid' ||
      task.type === 'stackOnCard' ||
      task.type === 'dismissAny' ||
      task.type === 'cameoReturn'
    ) {
      const card = [...gridCards(state), ...(task.type === 'dismissAny' ? state.playerDeck : [])].find(
        (card) => card.instanceId === task.targetId,
      );
      if (!card) throw new Error(`The ${task.type} target is missing from the grid.`);
      if (task.type === 'flipCard') {
        if (flipCard(state, card) && task.sourceId === card.instanceId)
          emit(state, { type: 'selfFlip', cardId: card.cardId, instanceId: card.instanceId });
      } else if (task.type === 'flipFaceUp') {
        wake(state, card, task.sourceId);
      } else if (task.type === 'dismissGrid' || task.type === 'dismissAny') {
        if (!dismissCard(state, card, { allowFaceDown: true }))
          throw new Error('The ability could not dismiss its target.');
      } else if (task.type === 'cameoReturn') {
        if (!returnCard(state, card)) throw new Error('Kraken cannot return the selected card.');
        state.returnedByCard[task.sourceId] = (state.returnedByCard[task.sourceId] ?? 0) + 1;
      } else if (task.type === 'stackOnCard') {
        const source = gridCards(state).find((card) => card.instanceId === task.sourceId);
        const target = locate(state, card.instanceId);
        if (!source || !target) throw new Error('The stack effect is missing a source or target.');
        moveCard(state, source, target);
        note(state, `${definition(source).name} stacked on the previous card.`);
      } else {
        const source = locate(state, task.sourceId);
        const target = locate(state, task.targetId);
        if (!source || !target) throw new Error('The swap is missing a grid slot.');
        swapSlots(state, source, target);
      }
      return;
    }
    if (task.type === 'dismissTop' || task.type === 'dismissBottom') {
      const card = task.type === 'dismissTop' ? state.playerDeck[0] : state.playerDeck.at(-1);
      if (
        card &&
        !definition(card).flags.cannotBeDismissed &&
        !definition(card).flags.requiresFameDismissal
      ) {
        card.faceUp = true;
        dismissCard(state, card);
      } else if (card) note(state, `${definition(card).name} cannot be dismissed by this ability.`);
    } else {
      const card = state.toonDeck.shift();
      if (!card) {
        note(state, 'The toon deck is empty: no card can be drawn.');
        return;
      }
      if (task.type === 'drawDeck') {
        card.faceUp = false;
        state.playerDeck.unshift(card);
        note(state, `${definition(card).name} was added to the top of your deck.`);
        return;
      } else {
        const cell =
          task.type === 'drawReplacement' ? cellAt(state, task.row, task.col) : locate(state, task.sourceId);
        if (!cell) throw new Error('The acquired card has no source grid slot.');
        card.faceUp = true;
        recordPlacement(state, card);
        if (task.type === 'drawReplacement') cell.stack.splice(task.stackIndex, 0, card);
        else cell.stack.push(card);
        emit(state, {
          type: 'reveal',
          cardId: card.cardId,
          instanceId: card.instanceId,
          row: cell.row,
          col: cell.col,
        });
        note(state, `${definition(card).name} was placed from the toon deck.`);
        state.revealedCardId = card.instanceId;
      }
      queueTrigger(state, card, 'ON_HIRE');
    }
    return;
  }
  const core = Array.from({ length: 6 }, (_, i) => cellAt(state, Math.floor(i / 3), i % 3)).find(
    (cell) => !cell.stack.length,
  );
  if (
    (!core &&
      !state.pending.some(
        (effect) =>
          effect.type === 'stack' ||
          effect.type === 'above' ||
          effect.type === 'below' ||
          effect.type === 'slot',
      )) ||
    !state.playerDeck.length
  ) {
    state.pending = [];
    state.phase = 'POST_FLIP_TRIGGERS';
    return;
  }
  const signature = JSON.stringify([
    state.playerDeck.map((c) => c.instanceId),
    state.grid.map((cell) => [cell.row, cell.col, cell.stack.map((c) => [c.instanceId, c.faceUp])]),
    state.pending,
  ]);
  if (state.seenFlipStates.includes(signature)) {
    state.phase = 'POST_FLIP_TRIGGERS';
    note(state, 'A repeating return loop ends the flip.');
    return;
  }
  state.seenFlipStates.push(signature);
  const card = state.playerDeck.shift();
  if (!card) throw new Error('The next flip card is missing.');
  card.faceUp = true;
  recordPlacement(state, card);
  let target = core;
  const effects = state.pending.splice(0);
  for (const effect of effects) {
    const source = locate(state, effect.sourceId);
    if (effect.type === 'slot' && effect.row !== undefined && effect.col !== undefined)
      target = cellAt(state, effect.row, effect.col);
    if (effect.type === 'stack' && source) target = source;
    if ((effect.type === 'above' || effect.type === 'below') && source)
      target = bonusCell(state, source.col, effect.type);
  }
  if (!target) throw new Error('No legal slot for the next card.');
  target.stack.push(card);
  emit(state, {
    type: 'reveal',
    cardId: card.cardId,
    instanceId: card.instanceId,
    row: target.row,
    col: target.col,
  });
  state.firstPlacedSlot ??= { row: target.row, col: target.col };
  note(state, `${definition(card).name} revealed.`);
  state.placementEffects = effects.filter(
    (effect) =>
      effect.type === 'flip' ||
      effect.type === 'return' ||
      effect.type === 'swap' ||
      effect.type === 'hibernate' ||
      effect.type === 'conditionalStack',
  );
  if (
    state.placementEffects.length ||
    definition(card).ability?.trigger === 'ON_PLACE' ||
    definition(card).ability?.onPlace ||
    definition(card).isCameo
  )
    state.revealedCardId = card.instanceId;
  if (gridCards(state).length > 500) throw new Error('The grid exceeded the supported card limit.');
}
