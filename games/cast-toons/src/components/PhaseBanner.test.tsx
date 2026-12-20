import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { emptyState } from '../engine/deckBuilder';
import { PhaseBanner } from './PhaseBanner';

describe('mandatory Market purchase banner', () => {
  it.each([
    ['s1_pig', 'Pig'],
    ['s5_dodo', 'Dodo'],
  ])('names the actual forced card %s', (cardId, name) => {
    const state = emptyState();
    state.phase = 'MARKET';
    state.actionsRemaining = 1;
    state.spendingFame = 3;
    state.prices = [3];
    state.market = [{ cardId, instanceId: 'forced', faceUp: true, placedOrder: 0 }];
    const html = renderToStaticMarkup(
      <PhaseBanner
        state={state}
        busy
        paused={false}
        speed={650}
        onPause={vi.fn()}
        onSpeed={vi.fn()}
        onStep={vi.fn()}
        onEnd={vi.fn()}
      />,
    );
    expect(html).toContain(`${name} must be hired`);
  });
});
