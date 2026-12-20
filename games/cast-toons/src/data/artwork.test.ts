import { readFileSync } from 'node:fs';
import { tdImageUrl } from '@shared/tdImages';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ToonCard } from '../components/ToonCard';
import { CARD_ARTWORK_IDS } from './artwork';

describe('card artwork URLs', () => {
  it('lists every compendium artwork key in grouped order without losing active legacy keys', () => {
    const text = readFileSync(new URL('../../CARD_COMPENDIUM.md', import.meta.url), 'utf8');
    const groups = text
      .split(/(?=^#{2,3} )/m)
      .filter((section) =>
        /^#{2,3} (Starting Pack \d|Season \d\n|Button Cards \(|Legendary Cameo Cards \()/.test(section),
      );
    const keys = groups.flatMap((section) =>
      section
        .split('\n')
        .filter((line) => /^\|\s*(?:\d+\s*\||[A-Za-z])/.test(line) && !/^\|\s*(?:Rank|Card)\s*\|/.test(line))
        .map((line) => {
          const cells = line.split('|').map((cell) => cell.trim());
          const name = /^\d+$/.test(cells[1]) ? cells[2] : cells[1];
          return name.toLowerCase().replaceAll(' ', '_');
        }),
    );
    expect(keys).toHaveLength(160);
    expect(new Set(keys).size).toBe(160);
    expect(Object.keys(CARD_ARTWORK_IDS).slice(0, 160)).toEqual(keys);
    const source = readFileSync(new URL('./artwork.ts', import.meta.url), 'utf8');
    for (let i = 1; i <= 5; i++) {
      expect(source).toContain(`// Starting Pack ${i}`);
      expect(source).toContain(`// Season ${i}`);
    }
  });
  it('uses the editable image ID to render the card artwork instead of the animal fallback', () => {
    const originalId = CARD_ARTWORK_IDS.caterpillar;
    try {
      vi.stubEnv('VITE__TD_BASE_URL', 'https://art.example');
      vi.stubEnv('VITE__TD_IMAGES', 'images');
      CARD_ARTWORK_IDS.caterpillar = 'us-zt-050';
      const html = renderToStaticMarkup(
        createElement(ToonCard, {
          card: { cardId: 's1_caterpillar', instanceId: 'artwork-test', faceUp: true, placedOrder: 0 },
          reducedMotion: true,
        }),
      );
      const imageUrl = tdImageUrl('us-zt-050');
      if (!imageUrl) throw new Error('td-images must be configured for this test.');
      expect(html).toContain(`src="${imageUrl}"`);
      expect(html).not.toContain('portrait-ring');
    } finally {
      CARD_ARTWORK_IDS.caterpillar = originalId;
      vi.unstubAllEnvs();
    }
  });
});
