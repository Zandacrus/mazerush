import { expect, it } from 'vitest';
import { LEVELS } from '../src/data/levels';
import { STEP } from '../src/sim/body';
import { seededRandom } from '../src/sim/random';
import { World } from '../src/sim/world';
import { Bot } from './bot';

const TIME_LIMIT = 240;

function play(level: number, seed: number): World {
  const world = new World(LEVELS[level - 1]!, seededRandom(seed));
  const bot = new Bot(world);
  let steps = 0;
  while (world.status === 'playing' && steps * STEP < TIME_LIMIT) {
    if (steps++ > 0) bot.step();
    world.step();
  }
  return world;
}

it('Level 1 can be won using only the player controls', () => {
  // The bot is a clumsy player, so one win is enough to show that the level is not a dead end.
  const games = Array.from({ length: 12 }, (_, seed) => play(1, seed));
  expect(games.some(({ status }) => status === 'won')).toBe(true);
}, 30_000);
