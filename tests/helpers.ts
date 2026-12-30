import type { ItemType } from '../src/data/items';
import type { FactoryData, LevelData, MonsterType, Point } from '../src/data/levels';
import { STEP } from '../src/sim/body';
import { Monster } from '../src/sim/monster';
import { seededRandom } from '../src/sim/random';
import { World, type Item } from '../src/sim/world';

/** Builds a level from a drawing: '#' wall, 'P' player, 'F' top left tile of a factory, 'T' two linked teleporters. */
export function drawLevel(rows: string[], type: MonsterType = 'rhino'): LevelData {
  const find = (mark: string): Point[] =>
    rows.flatMap((row, y) => [...row].flatMap((char, x) => (char === mark ? [{ x, y }] : [])));
  const map = { x: 0, y: 0, w: rows[0]!.length, h: rows.length };
  const start = find('P')[0]!;
  const [from, to] = find('T').map(({ x, y }) => ({ x: x + 0.5, y: y + 0.5 }));
  return {
    id: 0,
    width: map.w,
    height: map.h,
    bulletImpulse: 5,
    start: { x: start.x + 0.5, y: start.y + 0.5 },
    safeZone: { x: 0, y: 0, w: 0, h: 0 },
    factories: find('F').map((corner): FactoryData => ({ type, ...corner, sprite: corner, spawnArea: map })),
    teleporters: from && to ? [{ style: 'blue', ends: [from, to] }] : [],
    walls: rows.map((row) => row.replace(/[^#]/g, '.')),
    floorTiles: [],
    floor: [],
  };
}

/** A world in which nothing appears by itself, so a test controls everything in it. */
export function quietWorld(rows: string[]): World {
  const world = new World(drawLevel(rows), seededRandom(1));
  Object.assign(world, { spawnMonsters: () => {}, supplyItems: () => {} });
  return world;
}

export function addMonster(world: World, x: number, y: number, type: MonsterType = 'rhino'): Monster {
  const monster = new Monster(1000 + world.monsters.length, type, { x, y }, world.grid, seededRandom(x * 100 + y));
  world.monsters.push(monster);
  return monster;
}

export function addItem(world: World, type: ItemType, x: number, y: number, placed = false): Item {
  const item: Item = { id: 2000 + world.items.length, type, x: x + 0.5, y: y + 0.5, placed, touched: false, fuse: 75, shots: 3 };
  world.items.push(item);
  return item;
}

export function run(world: World, seconds: number, eachStep?: () => void): void {
  for (let i = Math.round(seconds / STEP); i > 0; i--) {
    world.step();
    eachStep?.();
  }
}
