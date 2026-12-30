import { BLAST_RADIUS, BOMB_FUSE, HOTBAR_SLOTS, ITEM_RADIUS, type ItemType } from '../data/items';
import { FACTORY_HEIGHT, FACTORY_WIDTH, type FactoryData, type LevelData, type MonsterType, type Point } from '../data/levels';
import { MONSTERS } from '../data/monsters';
import { createBody, HALF_SIZE, moveBody, shiftBody, STEP, type Body } from './body';
import { centreOf, contains, Grid, tileOf } from './grid';
import { Monster } from './monster';
import { pick, type Random } from './random';

const PLAYER_IMPULSE = 3;
const FUSE_STEPS = Math.round(BOMB_FUSE / STEP);
/** New monsters appear at least this many tiles away from the player. */
const SPAWN_DISTANCE = 5;
/** Monsters are round when they push each other apart. */
const MONSTER_DIAMETER = 0.882;

export type Facing = 'up' | 'down' | 'left' | 'right';
export type Status = 'playing' | 'won' | 'lost';

export interface Item extends Point {
  id: number;
  type: ItemType;
  /** Placed by the player: an armed trap or a burning bomb. It cannot be picked up again. */
  placed: boolean;
  /** Whether the player stood on it in the last step. Items are picked up when first touched. */
  touched: boolean;
  /** Steps left until a placed bomb explodes. */
  fuse: number;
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
  selected: number;
}

function boxesTouch(a: Point, b: Point): boolean {
  return Math.abs(a.x - b.x) < HALF_SIZE * 2 && Math.abs(a.y - b.y) < HALF_SIZE * 2;
}

function circleTouchesBox(circle: Point, radius: number, box: Point, halfWidth: number, halfHeight: number): boolean {
  const dx = Math.max(Math.abs(circle.x - box.x) - halfWidth, 0);
  const dy = Math.max(Math.abs(circle.y - box.y) - halfHeight, 0);
  return dx * dx + dy * dy < radius * radius;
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
  /** Called with the centre of every bomb blast, so it can be drawn. */
  onBlast: (centre: Point) => void = () => {};
  private nextId = 1;

  constructor(
    level: LevelData,
    private readonly random: Random = Math.random,
  ) {
    this.grid = new Grid(level);
    this.player = {
      body: createBody(level.start.x, level.start.y),
      facing: 'down',
      move: { x: 0, y: 0 },
      slots: Array<ItemType | null>(HOTBAR_SLOTS).fill(null),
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
    this.spawnMonsters();
    this.supplyItems();
    this.movePlayer();
    for (const monster of this.monsters) monster.step(this.player.body);
    this.separateMonsters();
    this.pickUpItems();
    this.springTraps();
    const killedByBlast = this.burnFuses();
    this.monsters = this.monsters.filter((monster) => !monster.dead);

    const caught = this.monsters.some((monster) => boxesTouch(monster.body, this.player.body));
    // Clearing the level wins even if the player dies in the same moment.
    if (this.factories.length === 0 && this.monsters.length === 0) this.status = 'won';
    else if (killedByBlast || caught) this.status = 'lost';
  }

  selectSlot(slot: number): void {
    this.player.selected = (slot + HOTBAR_SLOTS) % HOTBAR_SLOTS;
  }

  /** Places the selected item on the player's tile as a trap or a burning bomb. */
  useSelected(): void {
    const type = this.takeSelected();
    if (type) this.addItem(type, tileOf(this.player.body), true);
  }

  dropSelected(): void {
    const type = this.takeSelected();
    if (type) this.addItem(type, tileOf(this.player.body), false).touched = true;
  }

  private takeSelected(): ItemType | null {
    if (this.status !== 'playing') return null;
    const { slots, selected } = this.player;
    const type = slots[selected] ?? null;
    slots[selected] = null;
    return type;
  }

  private addItem(type: ItemType, tile: Point, placed: boolean): Item {
    const item = { id: this.nextId++, type, ...centreOf(tile), placed, touched: false, fuse: FUSE_STEPS };
    this.items.push(item);
    return item;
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
    const { body, move } = this.player;
    if (move.x !== 0) this.player.facing = move.x < 0 ? 'left' : 'right';
    if (move.y !== 0) this.player.facing = move.y < 0 ? 'up' : 'down';
    moveBody(this.grid, body, move.x * PLAYER_IMPULSE, move.y * PLAYER_IMPULSE);
  }

  private separateMonsters(): void {
    const walking = this.monsters.filter((monster) => !monster.slide);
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

  private pickUpItems(): void {
    const { body, slots } = this.player;
    this.items = this.items.filter((item) => {
      if (item.placed) return true;
      const touching = touchesItem(body, item);
      const slot = slots.indexOf(null);
      if (touching && !item.touched && slot >= 0) {
        slots[slot] = item.type;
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
      if (item.type === 'banana') victim.startSlide();
      else victim.dead = true;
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
