import type { MonsterType, Point, Rect } from '../data/levels';
import { BLIND_CHASE, MONSTERS, WANDER_HEIGHT, WANDER_WIDTH, type MonsterSpec } from '../data/monsters';
import { createBody, driftBody, moveBody, STEP, type Body } from './body';
import { centreOf, contains, tileOf, type Grid } from './grid';
import { pick, type Random } from './random';

const CHASE_IMPULSE = 2;
/** Wandering monsters slow down as they get close to the next tile. */
const WANDER_IMPULSE = 1;
const ARRIVAL_DISTANCE = 0.1;
/** How firmly a chasing monster is pulled to the middle of its corridor. */
const CENTRING = 4;
const BLIND_CHASE_STEPS = Math.round(BLIND_CHASE / STEP);
/** While two monsters touch, they look for another way this often. */
const BUMP_RETRY_STEPS = 25;

const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value));

export class Monster {
  readonly body: Body;
  readonly spec: MonsterSpec;
  chasing = false;
  /** Set once a rhino has stepped on a banana: it slides this way until it hits something. */
  slide: Point | null = null;
  facingRight = false;
  dead = false;

  private heading: Point = { x: 0, y: 1 };
  private stepsSinceSeen = 0;
  private wanderArea: Rect;
  private wanderPath: Point[] = [];
  private bumpWait = 0;

  constructor(
    readonly id: number,
    readonly type: MonsterType,
    tile: Point,
    private readonly grid: Grid,
    private readonly random: Random,
  ) {
    const { x, y } = centreOf(tile);
    this.body = createBody(x, y);
    this.spec = MONSTERS[type];
    this.wanderArea = this.newWanderArea();
  }

  step(player: Point): void {
    if (this.slide) {
      this.stepSlide(this.slide);
      return;
    }
    this.updateChase(player);
    const impulse = this.chasing ? this.chaseImpulse(player) : this.wanderImpulse();
    if (impulse.x !== 0 || impulse.y !== 0) {
      this.heading =
        Math.abs(impulse.x) >= Math.abs(impulse.y)
          ? { x: Math.sign(impulse.x), y: 0 }
          : { x: 0, y: Math.sign(impulse.y) };
    }
    if (this.spec.ghost) driftBody(this.body, impulse.x, impulse.y);
    else moveBody(this.grid, this.body, impulse.x, impulse.y);
    if (Math.abs(this.body.vx) > 0.2) this.facingRight = this.body.vx > 0;
  }

  get seesPlayer(): boolean {
    return this.chasing && this.stepsSinceSeen === 0;
  }

  startSlide(): void {
    this.slide = this.heading;
    this.chasing = false;
  }

  /** Called on every step in which this monster touches another one. */
  bump(): void {
    if (this.chasing || this.bumpWait > 0) return;
    this.wanderPath = [];
    this.bumpWait = BUMP_RETRY_STEPS;
  }

  private stepSlide(direction: Point): void {
    const hit = moveBody(this.grid, this.body, direction.x * CHASE_IMPULSE, direction.y * CHASE_IMPULSE);
    if (direction.x !== 0 ? hit.x : hit.y) this.dead = true;
  }

  private updateChase(player: Point): void {
    const tile = tileOf(this.body);
    const inBox = contains(this.detectionBox(tile), tileOf(player));
    if (inBox && (!this.spec.needsSight || this.grid.canSee(this.body, player))) {
      this.chasing = true;
      this.stepsSinceSeen = 0;
    } else if (this.chasing && (!inBox || ++this.stepsSinceSeen >= BLIND_CHASE_STEPS)) {
      this.chasing = false;
      this.wanderArea = this.newWanderArea();
      this.wanderPath = [];
    }
  }

  private chaseImpulse(player: Point): Point {
    const tile = tileOf(this.body);
    const goal = tileOf(player);
    if (tile.x === goal.x && tile.y === goal.y) {
      return { x: clamp((player.x - this.body.x) * CENTRING, CHASE_IMPULSE), y: clamp((player.y - this.body.y) * CENTRING, CHASE_IMPULSE) };
    }
    const next = this.grid.path(tile, goal, this.detectionBox(tile), this.spec.ghost)[0];
    if (!next) return { x: 0, y: 0 };
    const centre = centreOf(tile);
    return {
      x: next.x !== tile.x ? (next.x - tile.x) * CHASE_IMPULSE : clamp((centre.x - this.body.x) * CENTRING, CHASE_IMPULSE),
      y: next.y !== tile.y ? (next.y - tile.y) * CHASE_IMPULSE : clamp((centre.y - this.body.y) * CENTRING, CHASE_IMPULSE),
    };
  }

  private wanderImpulse(): Point {
    if (this.bumpWait > 0) this.bumpWait--;
    if (this.wanderPath.length === 0) this.wanderPath = this.newWanderPath();
    const next = this.wanderPath[0];
    if (!next) return { x: 0, y: 0 };
    const centre = centreOf(next);
    const dx = centre.x - this.body.x;
    const dy = centre.y - this.body.y;
    if (Math.abs(dx) < ARRIVAL_DISTANCE && Math.abs(dy) < ARRIVAL_DISTANCE) this.wanderPath.shift();
    return { x: clamp(dx, 1) * WANDER_IMPULSE, y: clamp(dy, 1) * WANDER_IMPULSE };
  }

  private newWanderPath(): Point[] {
    const tile = tileOf(this.body);
    if (!contains(this.wanderArea, tile)) this.wanderArea = this.newWanderArea();
    const destination = pick(this.grid.reachable(tile, this.wanderArea, this.spec.ghost), this.random);
    return destination ? this.grid.path(tile, destination, this.wanderArea, this.spec.ghost) : [];
  }

  private newWanderArea(): Rect {
    return this.grid.areaAround(tileOf(this.body), WANDER_WIDTH, WANDER_HEIGHT);
  }

  private detectionBox(tile: Point): Rect {
    return this.grid.areaAround(tile, this.spec.boxWidth, this.spec.boxHeight);
  }
}
