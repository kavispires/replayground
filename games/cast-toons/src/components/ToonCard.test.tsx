import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ToonCard } from './ToonCard';

describe('face-down card peeking', () => {
  it('offers a separate peek action while keeping a selected target face-down', () => {
    const html = renderToStaticMarkup(
      <ToonCard
        card={{ cardId: 's3_bat', instanceId: 'bat', faceUp: false, placedOrder: 1 }}
        eligible
        selected
        onClick={vi.fn()}
        onPeek={vi.fn()}
        reducedMotion
      />,
    );
    expect(html).toContain('aria-label="Peek at face-down card"');
    expect(html).toContain('aria-label="Face-down card"');
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('class="card-face card-front" aria-hidden="true"');
  });
  it.each([
    [true, false],
    [false, true],
  ])('does not offer peeking for face-up=%s, concealed=%s cards', (faceUp, concealed) => {
    const html = renderToStaticMarkup(
      <ToonCard
        card={{ cardId: 's3_bat', instanceId: 'bat', faceUp, placedOrder: 1 }}
        concealed={concealed}
        onPeek={vi.fn()}
        reducedMotion
      />,
    );
    expect(html).not.toContain('aria-label="Peek at face-down card"');
  });
});
