import {
  BLAST_RADIUS,
  BOMB_FUSE,
  GUN_SHOTS,
  HOTBAR_SLOTS,
  ITEM_RADIUS,
  SHOT_OFFSET,
  SHOTS_PER_GUN,
  type ItemType,
  type ShotType,
} from '../data/items';
import { FACTORY_HEIGHT, FACTORY_WIDTH, type FactoryData, type LevelData, type MonsterType, type Point } from '../data/levels';
import { AXE_WEAKNESS, FULL_VISION, MONSTERS, SHORT_VISION, VISION_TIME } from '../data/monsters';
import { circleTouchesBox, createBody, driftBody, HALF_SIZE, moveBody, shiftBody, STEP, type Body } from './body';
import { centreOf, contains, Grid, tileOf } from './grid';
import { Monster } from './monster';
import { pick, type Random } from './random';
import { Teleporters } from './teleporters';

const PLAYER_IMPULSE = 3;
const FUSE_STEPS = Math.round(BOMB_FUSE / STEP);
/** New monsters appear at least this many tiles away from the player. */
const SPAWN_DISTANCE = 5;
/** Monsters are round when they push each other apart. */
const MONSTER_DIAMETER = 0.882;
const VISION_STEP = ((FULL_VISION - SHORT_VISION) / VISION_TIME) * STEP;

export type Facing = 'up' | 'down' | 'left' | 'right';
const DIRECTIONS: Record<Facing, Point> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

export type Status = 'playing' | 'won' | 'lost';

/** Things that happen in a moment and can be heard. */
export type GameEvent =
  | 'pickup'
  | 'drop'
  | 'spell-drop'
  | 'shoot'
  | 'axe'
  | 'explosion'
  | 'teleport'
  | `${MonsterType}-death`;

export interface Item extends Point {
  id: number;
  type: ItemType;
  /** Placed by the player: an armed trap or a burning bomb. It cannot be picked up again. */
  placed: boolean;
  /** Whether the player stood on it in the last step. Items are picked up when first touched. */
  touched: boolean;
  /** Steps left until a placed bomb explodes. */
  fuse: number;
  /** Shots left, if it is a gun. */
  shots: number;
}

export interface Shot {
  id: number;
  type: ShotType;
  body: Body;
  /** Length 1. */
  direction: Point;
  /** The goblin that threw it, or null if the player fired it. */
  thrower: Monster | null;
}

export interface Factory extends FactoryData {
  /** Free tiles where replacement monsters can appear. */
  spawnTiles: Point[];
}

export interface Player {
  body: Body;
  facing: Facing;
  /** Movement keys held right now: -1, 0 or 1 per axis. */
  move: Point;
  slots: (ItemType | null)[];
  /** Shots left in the gun in each slot. */
  shots: number[];
  selected: number;
}

function boxesTouch(a: Point, b: Point): boolean {
  return Math.abs(a.x - b.x) < HALF_SIZE * 2 && Math.abs(a.y - b.y) < HALF_SIZE * 2;
}

const touchesItem = (body: Body, item: Item) => circleTouchesBox(item, ITEM_RADIUS, body, HALF_SIZE, HALF_SIZE);

/** One running level. It knows nothing about drawing, sound or keys. */
export class World {
  readonly grid: Grid;
  readonly player: Player;
  status: Status = 'playing';
  factories: Factory[];
  monsters: Monster[] = [];
  items: Item[] = [];
  shots: Shot[] = [];
  /** Radius in tiles of the circle around the player that is not dark. */
  vision = FULL_VISION;
  /** Seconds played. */
  time = 0;
  private readonly teleporters: Teleporters;
  /** Called with the centre of every bomb blast, so it can be drawn. */
  onBlast: (centre: Point) => void = () => {};
  onEvent: (event: GameEvent) => void = () => {};
  private nextId = 1;

  constructor(
    readonly level: LevelData,
    private readonly random: Random = Math.random,
  ) {
    this.grid = new Grid(level);
    this.teleporters = new Teleporters(level.teleporters);
    this.player = {
      body: createBody(level.start.x, level.start.y),
      facing: 'down',
      move: { x: 0, y: 0 },
      slots: Array<ItemType | null>(HOTBAR_SLOTS).fill(null),
      shots: Array<number>(HOTBAR_SLOTS).fill(0),
      selected: 2,
    };
    this.factories = level.factories.map((factory) => ({
      ...factory,
      spawnTiles: this.grid.freeTiles(factory.spawnArea).filter((tile) => !contains(level.safeZone, tile)),
    }));
  }

  /** Advances the game by STEP seconds. */
  step(): void {
    if (this.status !== 'playing') return;
    this.time += STEP;
    this.spawnMonsters();
    this.supplyItems();
    if (this.teleporters.step(this.player.body, !this.isAnyChasing('raptorbot'))) this.onEvent('teleport');
    this.movePlayer();
    for (const monster of this.monsters) monster.step(this.player.body);
    this.separateMonsters();
    this.throwAxes();
    const hitByAxe = this.moveShots();
    this.pickUpItems();
    this.springTraps();
    const killedByBlast = this.burnFuses();
    this.removeDead();
    this.shots = this.shots.filter(({ thrower }) => !thrower?.dead);
    this.changeVision();

    const caught = this.monsters.some((monster) => boxesTouch(monster.body, this.player.body));
    // Clearing the level wins even if the player dies in the same moment.
    if (this.factories.length === 0 && this.monsters.length === 0) this.status = 'won';
    else if (killedByBlast || hitByAxe || caught) this.status = 'lost';
  }

  private removeDead(): void {
    for (const { dead, type } of this.monsters) {
      // A rhino is heard when it slips, not when it hits the wall.
      if (dead && type !== 'rhino') this.onEvent(`${type}-death`);
    }
    this.monsters = this.monsters.filter((monster) => !monster.dead);
  }

  selectSlot(slot: number): void {
    this.player.selected = (slot + HOTBAR_SLOTS) % HOTBAR_SLOTS;
  }

  /** Fires the selected gun, or places the item on the player's tile as a trap or a burning bomb. */
  useSelected(): void {
    const { body, facing, selected, shots, slots } = this.player;
    const item = slots[selected];
    const shot = item && GUN_SHOTS[item];
    if (shot && this.status === 'playing') {
      this.addShot(shot, body, DIRECTIONS[facing], null);
      this.onEvent('shoot');
      if (--shots[selected]! <= 0) slots[selected] = null;
      return;
    }
    const type = this.takeSelected();
    if (!type) return;
    this.addItem(type, tileOf(this.player.body), true);
    this.onEvent(type === 'spell' ? 'spell-drop' : 'drop');
  }

  dropSelected(): void {
    const shots = this.player.shots[this.player.selected]!;
    const type = this.takeSelected();
    if (!type) return;
    Object.assign(this.addItem(type, tileOf(this.player.body), false), { touched: true, shots });
    this.onEvent('drop');
  }

  private takeSelected(): ItemType | null {
    if (this.status !== 'playing') return null;
    const { slots, selected } = this.player;
    const type = slots[selected] ?? null;
    slots[selected] = null;
    return type;
  }

  private addItem(type: ItemType, tile: Point, placed: boolean): Item {
    const item = {
      id: this.nextId++,
      type,
      ...centreOf(tile),
      placed,
      touched: false,
      fuse: FUSE_STEPS,
      shots: SHOTS_PER_GUN,
    };
    this.items.push(item);
    return item;
  }

  private addShot(type: ShotType, from: Point, direction: Point, thrower: Monster | null): void {
    const body = createBody(from.x + direction.x * SHOT_OFFSET, from.y + direction.y * SHOT_OFFSET);
    this.shots.push({ id: this.nextId++, type, body, direction, thrower });
  }

  private isAnyChasing(type: MonsterType): boolean {
    return this.monsters.some((monster) => monster.type === type && monster.chasing);
  }

  private spawnMonsters(): void {
    for (const { type, spawnTiles } of this.factories) {
      if (this.countMonsters(type) >= MONSTERS[type].limit) continue;
      const { x, y } = this.player.body;
      const farTiles = spawnTiles.filter((tile) => {
        const centre = centreOf(tile);
        return Math.hypot(centre.x - x, centre.y - y) >= SPAWN_DISTANCE;
      });
      // With the player in the way of every tile, the factory waits.
      const tile = pick(farTiles, this.random);
      if (tile) this.monsters.push(new Monster(this.nextId++, type, tile, this.grid, this.random));
    }
  }

  private countMonsters(type: MonsterType): number {
    return this.monsters.filter((monster) => monster.type === type).length;
  }

  /** Keeps one bomb per factory and one matching weapon per monster in the level. */
  private supplyItems(): void {
    this.supply('bomb', this.factories.length);
    for (const type of new Set(this.monsters.map((monster) => monster.type))) {
      // A sliding rhino is already as good as dead.
      const targets = this.monsters.filter((monster) => monster.type === type && !monster.slide).length;
      this.supply(MONSTERS[type].weapon, targets);
    }
  }

  private supply(type: ItemType, needed: number): void {
    const carried = this.player.slots.filter((slot) => slot === type).length;
    const lying = this.items.filter((item) => item.type === type).length;
    for (let missing = needed - carried - lying; missing > 0; missing--) {
      const taken = new Set(this.items.map((item) => `${tileOf(item).x},${tileOf(item).y}`));
      const tile = pick(this.grid.freeTiles().filter(({ x, y }) => !taken.has(`${x},${y}`)), this.random);
      if (tile) this.addItem(type, tile, false);
    }
  }

  private movePlayer(): void {
    const { body } = this.player;
    const move = this.teleporters.travelling ? { x: 0, y: 0 } : this.player.move;
    if (move.x !== 0) this.player.facing = move.x < 0 ? 'left' : 'right';
    if (move.y !== 0) this.player.facing = move.y < 0 ? 'up' : 'down';
    moveBody(this.grid, body, move.x * PLAYER_IMPULSE, move.y * PLAYER_IMPULSE);
  }

  private separateMonsters(): void {
    const walking = this.monsters.filter((monster) => !monster.slide && !monster.spec.ghost);
    walking.forEach((a, i) => {
      for (const b of walking.slice(i + 1)) {
        const dx = b.body.x - a.body.x;
        const dy = b.body.y - a.body.y;
        const distance = Math.hypot(dx, dy);
        if (distance >= MONSTER_DIAMETER) continue;
        const push = (MONSTER_DIAMETER - distance) / 2;
        // Two monsters on exactly the same spot have no direction, so pick one.
        const [nx, ny] = distance > 0 ? [dx / distance, dy / distance] : [1, 0];
        shiftBody(this.grid, a.body, 'x', -nx * push);
        shiftBody(this.grid, a.body, 'y', -ny * push);
        shiftBody(this.grid, b.body, 'x', nx * push);
        shiftBody(this.grid, b.body, 'y', ny * push);
        a.bump();
        b.bump();
      }
    });
  }

  /** A chasing goblin always has one axe in the air, aimed at where the player was when it was thrown. */
  private throwAxes(): void {
    for (const goblin of this.monsters) {
      if (goblin.type !== 'goblin' || !goblin.chasing) continue;
      if (this.shots.some(({ thrower }) => thrower === goblin)) continue;
      const dx = this.player.body.x - goblin.body.x;
      const dy = this.player.body.y - goblin.body.y;
      const distance = Math.hypot(dx, dy);
      if (distance === 0) continue;
      const direction = { x: dx / distance, y: dy / distance };
      const { x, y } = goblin.body;
      // Right behind a wall the axe would break at once, so the goblin waits.
      if (this.isBlocked({ x: x + direction.x * SHOT_OFFSET, y: y + direction.y * SHOT_OFFSET })) continue;
      this.addShot('axe', goblin.body, direction, goblin);
      this.onEvent('axe');
    }
  }

  /** Moves everything in the air. Returns true if an axe hit the player. */
  private moveShots(): boolean {
    let playerHit = false;
    this.shots = this.shots.filter(({ type, body, direction, thrower }) => {
      const impulse = this.level.bulletImpulse - (thrower ? AXE_WEAKNESS : 0);
      driftBody(body, direction.x * impulse, direction.y * impulse);
      if (thrower) {
        if (!circleTouchesBox(body, ITEM_RADIUS, this.player.body, HALF_SIZE, HALF_SIZE)) return !this.isBlocked(body);
        playerHit = true;
        return false;
      }
      const target = this.monsters.find(
        (monster) => !monster.dead && circleTouchesBox(body, ITEM_RADIUS, monster.body, HALF_SIZE, HALF_SIZE),
      );
      if (!target) return !this.isBlocked(body);
      // The wrong monster stops the shot without being hurt.
      if (GUN_SHOTS[target.spec.weapon] === type) target.dead = true;
      return false;
    });
    return playerHit;
  }

  /** Whether a wall, factory or teleporter stops a shot here. */
  private isBlocked(shot: Point): boolean {
    const { x, y } = tileOf(shot);
    for (let tileY = y - 1; tileY <= y + 1; tileY++) {
      for (let tileX = x - 1; tileX <= x + 1; tileX++) {
        if (!this.grid.isSolid(tileX, tileY)) continue;
        if (circleTouchesBox(shot, ITEM_RADIUS, centreOf({ x: tileX, y: tileY }), 0.5, 0.5)) return true;
      }
    }
    return this.teleporters.blocks(shot, ITEM_RADIUS);
  }

  private changeVision(): void {
    const change = this.isAnyChasing('undead') ? -VISION_STEP : VISION_STEP;
    this.vision = Math.min(FULL_VISION, Math.max(SHORT_VISION, this.vision + change));
  }

  private pickUpItems(): void {
    const { body, slots } = this.player;
    this.items = this.items.filter((item) => {
      if (item.placed) return true;
      const touching = touchesItem(body, item);
      const slot = slots.indexOf(null);
      if (touching && !item.touched && slot >= 0) {
        slots[slot] = item.type;
        this.player.shots[slot] = item.shots;
        this.onEvent('pickup');
        return false;
      }
      item.touched = touching;
      return true;
    });
  }

  private springTraps(): void {
    this.items = this.items.filter((item) => {
      if (!item.placed || item.type === 'bomb') return true;
      const victim = this.monsters.find(
        (monster) =>
          monster.spec.weapon === item.type && !monster.dead && !monster.slide && touchesItem(monster.body, item),
      );
      if (!victim) return true;
      if (item.type === 'banana') {
        victim.startSlide();
        this.onEvent('rhino-death');
      } else victim.dead = true;
      return false;
    });
  }

  /** Burns down bomb fuses. Returns true if a blast hit the player. */
  private burnFuses(): boolean {
    let playerHit = false;
    this.items = this.items.filter((item) => {
      if (!item.placed || item.type !== 'bomb' || --item.fuse > 0) return true;
      playerHit = this.explode(item) || playerHit;
      return false;
    });
    return playerHit;
  }

  private explode(blast: Point): boolean {
    this.onBlast({ x: blast.x, y: blast.y });
    this.onEvent('explosion');
    const isHit = (body: Body) => circleTouchesBox(blast, BLAST_RADIUS, body, HALF_SIZE, HALF_SIZE);
    for (const monster of this.monsters) if (isHit(monster.body)) monster.dead = true;
    this.factories = this.factories.filter((factory) => {
      const centre = { x: factory.x + FACTORY_WIDTH / 2, y: factory.y + FACTORY_HEIGHT / 2 };
      if (!circleTouchesBox(blast, BLAST_RADIUS, centre, FACTORY_WIDTH / 2, FACTORY_HEIGHT / 2)) return true;
      this.grid.setFactory(factory, false);
      return false;
    });
    return isHit(this.player.body);
  }
}
