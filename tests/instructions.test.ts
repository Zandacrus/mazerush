import { existsSync } from 'node:fs';
import { expect, it } from 'vitest';
import { INSTRUCTIONS } from '../src/data/instructions';
import { LEVELS } from '../src/data/levels';
import { MONSTERS } from '../src/data/monsters';

it('introduces every monster and its weapon in the level where it first appears', () => {
  const met = new Set<string>();
  for (const { id, factories } of LEVELS) {
    const sprites = INSTRUCTIONS[id]!.cards.map(({ sprite }) => sprite);
    for (const type of new Set(factories.map((factory) => factory.type))) {
      if (met.has(type)) continue;
      expect(sprites).toContain(`monster-${type}`);
      expect(sprites).toContain(`item-${MONSTERS[type].weapon}`);
      met.add(type);
    }
    for (const sprite of sprites) expect(existsSync(`public/sprites/${sprite}.webp`), sprite).toBe(true);
  }
});
