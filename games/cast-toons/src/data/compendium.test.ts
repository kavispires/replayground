import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CARDS, SEASONS } from './seasons';

const compendium = readFileSync(new URL('../../CARD_COMPENDIUM.md', import.meta.url), 'utf8');

describe('authoritative seasonal catalog', () => {
  it('covers exactly every compendium type with correct quantities and full new-card rules', () => {
    let group = '';
    const names: string[] = [];
    for (const line of compendium.split('\n')) {
      if (/^#{2,3} (Starting Pack \d|Season \d|Button Cards|Legendary Cameo Cards)/.test(line)) group = line;
      if (!line.startsWith('|') || !group) continue;
      const cells = line
        .split('|')
        .slice(1)
        .map((cell) => cell.trim());
      const starter = group.includes('Starting Pack ');
      if (starter ? !/^\d+$/.test(cells[1]) : !/^\d+$/.test(cells[0])) continue;
      const name = cells[starter ? 0 : 1];
      names.push(name);
      const card = CARDS.find((card) => card.name === name);
      expect(card, name).toBeDefined();
      expect(card?.count, name).toBe(Number(cells[starter ? 1 : 2]));
      expect(card?.rank, name).toBe(starter ? 0 : Number(cells[0]));
      if (cells[3] !== '=') expect(card?.baseFame, name).toBe(Number(cells[3]));
      const rules = cells[4];
      if (
        card &&
        ((card.season ?? 0) >= 3 || (card.starterPack ?? 0) >= 3 || card.isCameo || card.name === 'Echidna')
      ) {
        expect((card.abilityText ?? card.specialEffectText ?? 'No ability.').replace(/\.$/, ''), name).toBe(
          rules.replace(/\.$/, ''),
        );
      }
    }
    expect(names).toHaveLength(160);
    expect(new Set(names).size).toBe(160);
    expect(CARDS.map((card) => card.name).sort()).toEqual(names.sort());
  });
  for (const season of SEASONS) {
    it(`matches Season ${season.id} ranks, copies, fame and protections`, () => {
      const section = compendium.split(`\n## Season ${season.id}\n`)[1]?.split('\n## ')[0];
      expect(section).toBeDefined();
      const rows = section?.split('\n').filter((line) => /^\|\s*\d+\s*\|/.test(line)) ?? [];
      const cards = CARDS.filter((card) => card.season === season.id && !card.isCameo);
      expect(cards).toHaveLength(25);
      expect(cards.reduce((total, card) => total + card.count, 0)).toBe(53);
      for (const row of rows) {
        const [rank, name, copies, fame, rules, notes] = row
          .split('|')
          .slice(1)
          .map((cell) => cell.trim());
        const card = cards.find((card) => card.name === name);
        expect(card, name).toBeDefined();
        expect(card?.rank, name).toBe(Number(rank));
        expect(card?.count, name).toBe(Number(copies));
        if (fame !== '=') expect(card?.baseFame, name).toBe(Number(fame));
        expect(card?.flags.cannotBeFlipped, name).toBe(rules.includes('CANNOT BE FLIPPED'));
        expect(card?.flags.cannotBeDismissed, name).toBe(rules.includes('CANNOT BE DISMISSED'));
        expect(card?.flags.cannotBeReturned, name).toBe(rules.includes('CANNOT BE RETURNED'));
        expect(card?.flags.mustBeHired ?? false, name).toBe(/must be purchased/i.test(rules));
        for (const keyword of ['FLY', 'SPOTLIGHT'])
          expect(card?.tags.includes(keyword), `${name}/${keyword}`).toBe(rules.startsWith(keyword));
        expect(card?.tags.includes('FISH'), name).toBe(notes === 'Fish.');
      }
    });
  }
});
