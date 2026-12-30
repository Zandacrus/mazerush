import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/data/levels';
import { seededRandom } from '../src/sim/random';
import { World, type Status } from '../src/sim/world';
import { Bot } from './bot';

interface Options {
  immortal: boolean;
  timeLimit: number;
}

function play(level: number, seed: number, { immortal, timeLimit }: Options): World {
  const world = new World(LEVELS[level - 1]!, seededRandom(seed));
  const bot = new Bot(world, immortal);
  while (world.status === 'playing' && world.time < timeLimit) {
    if (world.time > 0) bot.step();
    world.step();
    if (immortal && (world.status as Status) === 'lost') world.status = 'playing';
  }
  return world;
}

it('Level 1 can be won using only the player controls', () => {
  // The bot is a clumsy player that wins about one game in forty, so it gets many tries.
  const seeds = Array.from({ length: 200 }, (_, seed) => seed);
  expect(seeds.some((seed) => play(1, seed, { immortal: false, timeLimit: 120 }).status === 'won')).toBe(true);
}, 60_000);

describe('every level can be cleared by a player who does not die', () => {
  it.each(LEVELS.map(({ id }) => id))('level %i', (id) => {
    for (const seed of [1, 2, 3]) {
      const { status, factories, monsters } = play(id, seed, { immortal: true, timeLimit: 900 });
      const left = [...factories, ...monsters].map(({ type }) => type);
      expect({ seed, status, left }).toEqual({ seed, status: 'won', left: [] });
    }
  }, 60_000);
});
