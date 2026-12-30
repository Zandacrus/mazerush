import type { ItemType } from '../src/data/items';
import type { Point } from '../src/data/levels';
import { centreOf, tileOf } from '../src/sim/grid';
import type { World } from '../src/sim/world';

const distance = (a: Point, b: Point) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const same = (a: Point, b: Point) => a.x === b.x && a.y === b.y;

const neighbours = ({ x, y }: Point): Point[] => [{ x: x + 1, y }, { x: x - 1, y }, { x, y: y + 1 }, { x, y: y - 1 }];

/** Thinks ten times a second. */
const THINK_STEPS = 5;

/** Plays a level with the same controls as a person: move, select, use. It can see the whole map. */
export class Bot {
  private trapWait = 0;
  private thinkWait = 0;
  private next: Point | null = null;

  private readonly deadEnds = new Set<string>();

  constructor(private readonly world: World) {
    // Keep removing tiles with a single way out until only loops and rooms are left.
    let found = true;
    while (found) {
      found = false;
      for (const tile of world.grid.freeTiles()) {
        const key = `${tile.x},${tile.y}`;
        if (this.deadEnds.has(key)) continue;
        const exits = neighbours(tile).filter((n) => !world.grid.isSolid(n.x, n.y) && !this.deadEnds.has(`${n.x},${n.y}`));
        if (exits.length > 1) continue;
        this.deadEnds.add(key);
        found = true;
      }
    }
  }

  step(): void {
    if (this.thinkWait-- <= 0) {
      this.thinkWait = THINK_STEPS - 1;
      this.think();
    }
    if (this.next) this.steer(this.next);
  }

  private think(): void {
    const { world } = this;
    const here = tileOf(world.player.body);
    this.trapWait -= THINK_STEPS;

    const hunter = world.monsters
      .filter((monster) => monster.chasing || monster.slide || distance(monster.body, world.player.body) < 4)
      .sort((a, b) => distance(a.body, world.player.body) - distance(b.body, world.player.body))[0];
    if (hunter && distance(hunter.body, world.player.body) < 7) {
      if (this.trapWait <= 0 && !hunter.slide && hunter.chasing && this.use(hunter.spec.weapon)) this.trapWait = 50;
      this.walk(this.escape(here));
      return;
    }

    const bomb = world.items.find((item) => item.placed && item.type === 'bomb' && distance(item, world.player.body) < 4);
    if (bomb) {
      this.walk(this.escape(here));
      return;
    }

    const factory = world.factories[0];
    const weapon = world.monsters[0]?.spec.weapon;
    const loose = weapon && world.items.some((item) => item.type === weapon && !item.placed);
    const trap = world.items.find((item) => item.placed && item.type === weapon);
    if (loose && world.player.slots.includes(null)) this.fetch(here, weapon);
    else if (weapon && trap && !factory && !world.player.slots.includes(weapon)) this.lure(here, trap);
    else if (factory && !world.player.slots.includes('bomb')) this.fetch(here, 'bomb');
    else if (factory) {
      const doorsteps = world.grid.freeTiles({ x: factory.x - 1, y: factory.y - 1, w: 5, h: 4 });
      if (doorsteps.some((tile) => same(tile, here))) this.use('bomb');
      else this.goTo(here, doorsteps);
    } else this.goTo(here, world.monsters.map((monster) => tileOf(monster.body)));
  }

  /** With every weapon already placed, wait behind a trap until a monster comes for the player. */
  private lure(here: Point, trap: Point): void {
    const monster = tileOf(this.world.monsters[0]!.body);
    const nearTrap = distance(tileOf(trap), monster) < 8;
    this.goTo(here, [nearTrap ? tileOf(trap) : monster]);
  }

  private use(type: ItemType): boolean {
    const slot = this.world.player.slots.indexOf(type);
    if (slot < 0) return false;
    this.world.selectSlot(slot);
    this.world.useSelected();
    return true;
  }

  private fetch(here: Point, type: ItemType): void {
    this.goTo(here, this.world.items.filter((item) => item.type === type && !item.placed).map(tileOf));
  }

  private goTo(here: Point, goals: Point[]): void {
    const { grid } = this.world;
    const map = { x: 0, y: 0, w: grid.width, h: grid.height };
    const paths = goals.map((goal) => grid.path(here, goal, map)).filter((path) => path.length > 0);
    this.walk(paths.sort((a, b) => a.length - b.length)[0]?.[0] ?? here);
  }

  /** The first tile on the way to a nearby place that is far from danger and can be reached in time. */
  private escape(here: Point): Point {
    const { grid, monsters, items } = this.world;
    const hunters = this.walkingDistances(monsters.map((monster) => tileOf(monster.body)));
    const bombs = items.filter((item) => item.placed && item.type === 'bomb').map(tileOf);
    const inBlast = (tile: Point) => bombs.some((bomb) => Math.max(Math.abs(bomb.x - tile.x), Math.abs(bomb.y - tile.y)) < 2);

    let best = { score: -Infinity, first: here };
    const found = [{ tile: here, first: here, steps: 0, cutOff: false }];
    const seen = new Set([`${here.x},${here.y}`]);
    for (const { tile, first, steps, cutOff } of found) {
      const lead = hunters.get(`${tile.x},${tile.y}`) ?? 99;
      const score = Math.min(lead, 20) - steps * 0.4 - (cutOff ? 60 : 0) - (inBlast(tile) ? 40 : 0) - (this.deadEnds.has(`${tile.x},${tile.y}`) ? 12 : 0);
      if (score > best.score) best = { score, first };
      if (steps === 15) continue;
      for (const next of neighbours(tile)) {
        const key = `${next.x},${next.y}`;
        if (seen.has(key) || grid.isSolid(next.x, next.y)) continue;
        seen.add(key);
        // The player is 1.5 times faster than a hunter, with a little to spare.
        const caught = (hunters.get(key) ?? 99) < (steps + 1) / 1.5 + 1;
        found.push({ tile: next, first: steps === 0 ? next : first, steps: steps + 1, cutOff: cutOff || caught });
      }
    }
    return best.first;
  }

  private walkingDistances(starts: Point[]): Map<string, number> {
    const found = new Map(starts.map((tile) => [`${tile.x},${tile.y}`, 0]));
    const queue = [...starts];
    for (const tile of queue) {
      const steps = found.get(`${tile.x},${tile.y}`)! + 1;
      for (const next of neighbours(tile)) {
        const key = `${next.x},${next.y}`;
        if (found.has(key) || this.world.grid.isSolid(next.x, next.y)) continue;
        found.set(key, steps);
        queue.push(next);
      }
    }
    return found;
  }

  private walk(tile: Point): void {
    this.next = tile;
  }

  private steer(tile: Point): void {
    const { body, move } = this.world.player;
    const target = centreOf(tile);
    const towards = (gap: number) => (Math.abs(gap) < 0.1 ? 0 : Math.sign(gap));
    move.x = towards(target.x - body.x);
    move.y = towards(target.y - body.y);
  }
}
