import { GUN_SHOTS, type ItemType } from '../src/data/items';
import type { Point } from '../src/data/levels';
import { centreOf, tileOf } from '../src/sim/grid';
import type { Monster } from '../src/sim/monster';
import type { Item, World } from '../src/sim/world';

const distance = (a: Point, b: Point) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const same = (a: Point, b: Point) => a.x === b.x && a.y === b.y;

const neighbours = ({ x, y }: Point): Point[] => [{ x: x + 1, y }, { x: x - 1, y }, { x, y: y + 1 }, { x, y: y - 1 }];

/** Thinks ten times a second. */
const THINK_STEPS = 5;
/** After letting go, the player slides on for its speed times this. */
const STOPPING_TIME = 0.0476;

/**
 * Plays a level with the same controls as a person: move, select, use, drop. It can see the whole map.
 * A fearless bot never runs away, for games in which it cannot die.
 */
export class Bot {
  private trapWait = 0;
  private thinkWait = 0;
  private next: Point | null = null;
  private fleeing = false;
  /** The monster being hunted. Sticking to one keeps the bot from turning back and forth. */
  private target: Monster | undefined;

  private readonly deadEnds = new Set<string>();
  private readonly teleporters: Set<string>;

  constructor(
    private readonly world: World,
    private readonly fearless = false,
  ) {
    const ends = world.level.teleporters.flatMap((pair) => pair.ends).map(tileOf);
    this.teleporters = new Set(ends.map(({ x, y }) => `${x},${y}`));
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

    const hunter = !this.fearless && world.monsters
      .filter((monster) => monster.chasing || monster.slide || distance(monster.body, world.player.body) < 4)
      .sort((a, b) => distance(a.body, world.player.body) - distance(b.body, world.player.body))[0];
    if (hunter && distance(hunter.body, world.player.body) < 7) {
      if (GUN_SHOTS[hunter.spec.weapon]) {
        if (this.shoot(here, hunter)) return;
      } else if (this.trapWait <= 0 && !hunter.slide && hunter.chasing && this.use(hunter.spec.weapon)) this.trapWait = 50;
      this.flee(here);
      return;
    }

    const bomb = world.items.find((item) => item.placed && item.type === 'bomb' && distance(item, world.player.body) < 4);
    if (bomb && !this.fearless) {
      this.flee(here);
      return;
    }

    const { slots } = world.player;
    const factory = world.factories[0];
    if (!this.target || !world.monsters.includes(this.target)) {
      this.target = [...world.monsters].sort((a, b) => distance(a.body, world.player.body) - distance(b.body, world.player.body))[0];
    }
    const { target } = this;
    const weapon = target?.spec.weapon;
    const loose = weapon && world.items.some((item) => item.type === weapon && !item.placed);
    const trap = world.items.find((item) => item.placed && item.type === weapon);
    // A full hotbar would block the bomb or the weapon that is needed next.
    const needed = factory ? 'bomb' : weapon;
    if (!slots.includes(null) && needed && !slots.includes(needed)) {
      world.selectSlot(slots.findIndex((item) => item !== weapon));
      world.dropSelected();
    }
    if (!this.fearless && loose && slots.includes(null)) this.fetch(here, weapon);
    else if (factory && !slots.includes('bomb')) this.fetch(here, 'bomb');
    else if (factory) {
      const doorsteps = world.grid.freeTiles({ x: factory.x - 1, y: factory.y - 1, w: 5, h: 4 });
      if (doorsteps.some((tile) => same(tile, here))) this.use('bomb');
      else this.goTo(here, doorsteps);
    } else if (target && weapon) this.hunt(here, target, trap);
  }

  /** No factories are left: go after the nearest monster. */
  private hunt(here: Point, target: Monster, trap: Item | undefined): void {
    const { weapon } = target.spec;
    const armed = this.world.player.slots.includes(weapon);
    const gap = distance(target.body, this.world.player.body);
    if (armed && GUN_SHOTS[weapon] && this.shoot(here, target)) return;
    if (armed && !GUN_SHOTS[weapon] && gap < 1.2 && this.trapWait <= 0 && this.use(weapon)) this.trapWait = 50;
    if (!armed && this.world.items.some((item) => item.type === weapon && !item.placed)) this.fetch(here, weapon);
    else if (!armed && trap) this.lure(here, target, trap);
    else this.goTo(here, this.placesNear(tileOf(target.body)));
  }

  /** The tile itself, or for a monster inside a wall the free tiles around it. */
  private placesNear(tile: Point): Point[] {
    const { grid } = this.world;
    return grid.isSolid(tile.x, tile.y) ? grid.freeTiles(grid.areaAround(tile, 5, 5)) : [tile];
  }

  /** Turns towards a monster in the same row or column and fires. Returns false if there is no clear shot. */
  private shoot(here: Point, target: Monster): boolean {
    const { player, grid, shots } = this.world;
    const { weapon } = target.spec;
    const dx = target.body.x - player.body.x;
    const dy = target.body.y - player.body.y;
    const isAligned = Math.min(Math.abs(dx), Math.abs(dy)) < 0.6 && Math.max(Math.abs(dx), Math.abs(dy)) < 7;
    if (!isAligned || !player.slots.includes(weapon) || !grid.canSee(player.body, target.body)) return false;
    if (shots.some(({ thrower }) => !thrower)) return false;
    const horizontal = Math.abs(dx) > Math.abs(dy);
    const facing = horizontal ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down';
    const isPointBlank = Math.hypot(dx, dy) < 0.3;
    if (player.facing === facing || isPointBlank) this.use(weapon);
    else this.walk(horizontal ? { x: here.x + Math.sign(dx), y: here.y } : { x: here.x, y: here.y + Math.sign(dy) });
    return true;
  }

  /** With every weapon already placed, let the monster follow the player onto a trap. */
  private lure(here: Point, target: Monster, trap: Item): void {
    if (!target.chasing) this.goTo(here, this.placesNear(tileOf(target.body)));
    // Stay close enough that it does not lose track of the player.
    else if (distance(target.body, this.world.player.body) < 3) this.goTo(here, [tileOf(trap)]);
    else this.walk(here);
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
    // Stepping on a teleporter by accident would send the bot back and forth.
    this.walk(this.firstStep(here, goals, true) ?? this.firstStep(here, goals, false) ?? here);
  }

  /** The first tile on the way to the nearest goal. */
  private firstStep(here: Point, goals: Point[], avoidTeleporters: boolean): Point | undefined {
    const { grid } = this.world;
    const wanted = new Set(goals.map(({ x, y }) => `${x},${y}`));
    const seen = new Set([`${here.x},${here.y}`]);
    const found: { tile: Point; first?: Point }[] = [{ tile: here }];
    for (const { tile, first } of found) {
      if (wanted.has(`${tile.x},${tile.y}`)) return first ?? here;
      for (const next of neighbours(tile)) {
        const key = `${next.x},${next.y}`;
        if (seen.has(key) || grid.isSolid(next.x, next.y)) continue;
        if (avoidTeleporters && this.teleporters.has(key) && !wanted.has(key)) continue;
        seen.add(key);
        found.push({ tile: next, first: first ?? next });
      }
    }
    return undefined;
  }

  /** The first tile on the way to a nearby place that is far from danger and can be reached in time. */
  private escape(here: Point): Point {
    const { grid, monsters, items } = this.world;
    const walkers = this.walkingDistances(monsters.filter((m) => !m.spec.ghost).map((m) => tileOf(m.body)));
    const ghosts = monsters.filter((monster) => monster.spec.ghost).map((monster) => tileOf(monster.body));
    const reach = (tile: Point) => Math.min(walkers.get(`${tile.x},${tile.y}`) ?? 99, ...ghosts.map((ghost) => distance(ghost, tile)));
    const bombs = items.filter((item) => item.placed && item.type === 'bomb').map(tileOf);
    const inBlast = (tile: Point) => bombs.some((bomb) => Math.max(Math.abs(bomb.x - tile.x), Math.abs(bomb.y - tile.y)) < 2);

    let best = { score: -Infinity, first: here };
    const found = [{ tile: here, first: here, steps: 0, cutOff: false }];
    const seen = new Set([`${here.x},${here.y}`]);
    for (const { tile, first, steps, cutOff } of found) {
      const lead = reach(tile);
      const score = Math.min(lead, 20) - steps * 0.4 - (cutOff ? 60 : 0) - (inBlast(tile) ? 40 : 0) - (this.deadEnds.has(`${tile.x},${tile.y}`) ? 12 : 0);
      if (score > best.score) best = { score, first };
      if (steps === 15) continue;
      for (const next of neighbours(tile)) {
        const key = `${next.x},${next.y}`;
        if (seen.has(key) || grid.isSolid(next.x, next.y)) continue;
        seen.add(key);
        // The player is 1.5 times faster than a hunter, with a little to spare.
        const caught = reach(next) < (steps + 1) / 1.5 + 1;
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
    this.fleeing = false;
  }

  /** Runs at full speed, without slowing down for each tile. */
  private flee(here: Point): void {
    this.next = this.escape(here);
    this.fleeing = true;
  }

  private steer(tile: Point): void {
    const { body, move } = this.world.player;
    const target = centreOf(tile);
    const towards = (gap: number) => (Math.abs(gap) < 0.1 ? 0 : Math.sign(gap));
    // Let go of the key early enough to come to rest on the target.
    const slide = this.fleeing ? 0 : STOPPING_TIME;
    move.x = towards(target.x - body.x - body.vx * slide);
    move.y = towards(target.y - body.y - body.vy * slide);
  }
}
