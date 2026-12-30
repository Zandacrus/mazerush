import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FACTORY_HEIGHT, FACTORY_WIDTH, LEVELS, type LevelData } from '../src/data/levels';
import sprites from '../src/data/sprites.json';

/** Counted separately in the original Unity scenes. */
const ORIGINAL = [
  { size: [42, 24], walls: 280, teleporters: 0, factories: ['rhino', 'rhino'] },
  { size: [40, 22], walls: 291, teleporters: 0, factories: ['rhino', 'wildSniffer', 'wildSniffer'] },
  { size: [40, 22], walls: 295, teleporters: 0, factories: ['goblin', 'goblin', 'rhino', 'wildSniffer'] },
  { size: [42, 24], walls: 384, teleporters: 1, factories: ['goblin', 'rhino', 'spook', 'spook', 'wildSniffer'] },
  { size: [72, 40], walls: 800, teleporters: 1, factories: ['goblin', 'raptorbot', 'rhino', 'spook', 'wildSniffer'] },
  {
    size: [72, 40],
    walls: 836,
    teleporters: 2,
    factories: ['goblin', 'raptorbot', 'rhino', 'spook', 'undead', 'wildSniffer'],
  },
];

const key = (x: number, y: number) => `${Math.floor(x)},${Math.floor(y)}`;
const isWall = (level: LevelData, x: number, y: number) => level.walls[Math.floor(y)]?.[Math.floor(x)] !== '.';

function factoryTiles(level: LevelData): Set<string> {
  const tiles = new Set<string>();
  for (const { x, y } of level.factories) {
    for (let dx = 0; dx < FACTORY_WIDTH; dx++) {
      for (let dy = 0; dy < FACTORY_HEIGHT; dy++) tiles.add(key(x + dx, y + dy));
    }
  }
  return tiles;
}

/** Every tile the player can walk to while all factories are still standing. */
function reachable(level: LevelData): Set<string> {
  const blocked = factoryTiles(level);
  const seen = new Set([key(level.start.x, level.start.y)]);
  const queue = [[Math.floor(level.start.x), Math.floor(level.start.y)] as const];
  for (const [x, y] of queue) {
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]] as const) {
      const tile = key(nx, ny);
      if (seen.has(tile) || blocked.has(tile) || isWall(level, nx, ny)) continue;
      seen.add(tile);
      queue.push([nx, ny]);
    }
  }
  return seen;
}

describe.each(LEVELS.map((level, i) => ({ level, original: ORIGINAL[i]!, name: `level ${i + 1}` })))(
  '$name',
  ({ level, original, name }) => {
    it('matches the original scene', () => {
      expect(`level ${level.id}`).toBe(name);
      expect([level.width, level.height]).toEqual(original.size);
      expect(level.walls.join('').split('#').length - 1).toBe(original.walls);
      expect(level.factories.map((factory) => factory.type)).toEqual(original.factories);
      expect(level.teleporters).toHaveLength(original.teleporters);
    });

    it('has complete wall and floor rows', () => {
      for (const rows of [level.walls, level.floor]) {
        expect(rows).toHaveLength(level.height);
        for (const row of rows) expect(row).toHaveLength(level.width);
      }
      for (const index of new Set(level.floor.join(''))) expect(level.floorTiles[Number(index)]).toBeDefined();
    });

    it('is closed on all four sides', () => {
      const edge = '#'.repeat(level.width);
      expect(level.walls.at(0)).toBe(edge);
      expect(level.walls.at(-1)).toBe(edge);
      for (const row of level.walls) expect([row.at(0), row.at(-1)]).toEqual(['#', '#']);
    });

    it('lets the player reach every free tile and teleporter', () => {
      const seen = reachable(level);
      const free = level.width * level.height - original.walls - factoryTiles(level).size;
      expect(seen.size).toBe(free);
      for (const end of level.teleporters.flatMap((pair) => pair.ends)) expect(seen).toContain(key(end.x, end.y));
    });

    it('keeps factories apart from walls and from each other', () => {
      const tiles = factoryTiles(level);
      expect(tiles.size).toBe(level.factories.length * FACTORY_WIDTH * FACTORY_HEIGHT);
      for (const tile of tiles) {
        const [x, y] = tile.split(',').map(Number) as [number, number];
        expect(isWall(level, x, y)).toBe(false);
      }
    });

    it('has a picture for everything it shows', () => {
      const names = [
        'tile-wall',
        ...level.floorTiles.map((tile) => `tile-${tile}`),
        ...level.factories.flatMap(({ type }) => [`factory-${type}`, `monster-${type}`]),
        ...level.teleporters.map(({ style }) => `teleporter-${style}`),
      ];
      for (const sprite of names) {
        expect(sprites).toHaveProperty(sprite);
        expect(existsSync(`public/sprites/${sprite}.webp`), sprite).toBe(true);
      }
    });
  },
);
