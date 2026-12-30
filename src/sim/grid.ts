import { FACTORY_HEIGHT, FACTORY_WIDTH, type LevelData, type Point, type Rect } from '../data/levels';

const NEIGHBOURS = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
] as const;

/** The tile that contains a position. */
export function tileOf(point: Point): Point {
  return { x: Math.floor(point.x), y: Math.floor(point.y) };
}

export function centreOf(tile: Point): Point {
  return { x: tile.x + 0.5, y: tile.y + 0.5 };
}

export function contains(area: Rect, tile: Point): boolean {
  return tile.x >= area.x && tile.x < area.x + area.w && tile.y >= area.y && tile.y < area.y + area.h;
}

/** Walls and standing factories, and every question about them: sight, paths, free tiles. */
export class Grid {
  readonly width: number;
  readonly height: number;
  private readonly solid: Uint8Array;
  /** Teleporters: easy to walk over, but monsters cannot see past them. */
  private readonly sightBlockers: Set<number>;

  constructor(level: LevelData) {
    this.width = level.width;
    this.height = level.height;
    this.solid = Uint8Array.from(level.walls.join(''), (tile) => (tile === '#' ? 1 : 0));
    for (const factory of level.factories) this.setFactory(factory, true);
    const ends = level.teleporters.flatMap((pair) => pair.ends).map(tileOf);
    this.sightBlockers = new Set(ends.map(({ x, y }) => this.index(x, y)));
  }

  setFactory(corner: Point, standing: boolean): void {
    for (let dy = 0; dy < FACTORY_HEIGHT; dy++) {
      for (let dx = 0; dx < FACTORY_WIDTH; dx++) {
        this.solid[this.index(corner.x + dx, corner.y + dy)] = standing ? 1 : 0;
      }
    }
  }

  isSolid(x: number, y: number): boolean {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return true;
    return this.solid[this.index(x, y)] === 1;
  }

  /** The part of a width x height area around a tile that lies on the map. */
  areaAround(tile: Point, width: number, height: number): Rect {
    const left = tile.x - Math.floor(width / 2);
    const top = tile.y - Math.floor(height / 2);
    const x = Math.max(left, 0);
    const y = Math.max(top, 0);
    return { x, y, w: Math.min(left + width, this.width) - x, h: Math.min(top + height, this.height) - y };
  }

  freeTiles(area: Rect = { x: 0, y: 0, w: this.width, h: this.height }): Point[] {
    const tiles: Point[] = [];
    for (let y = area.y; y < area.y + area.h; y++) {
      for (let x = area.x; x < area.x + area.w; x++) {
        if (!this.isSolid(x, y)) tiles.push({ x, y });
      }
    }
    return tiles;
  }

  /** True if nothing blocks the straight line between two positions. */
  canSee(from: Point, to: Point): boolean {
    let { x, y } = tileOf(from);
    const start = this.index(x, y);
    const end = tileOf(to);
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const stepX = Math.sign(dx);
    const stepY = Math.sign(dy);
    // Share of the line covered when it next crosses a vertical or horizontal tile edge.
    let nextX = dx === 0 ? Infinity : (x + (dx > 0 ? 1 : 0) - from.x) / dx;
    let nextY = dy === 0 ? Infinity : (y + (dy > 0 ? 1 : 0) - from.y) / dy;

    for (let left = Math.abs(end.x - x) + Math.abs(end.y - y); left >= 0; left--) {
      if (this.isSolid(x, y)) return false;
      // Standing on a teleporter hides nobody.
      const index = this.index(x, y);
      if (index !== start && left > 0 && this.sightBlockers.has(index)) return false;
      if (nextX < nextY) {
        x += stepX;
        nextX += Math.abs(1 / dx);
      } else {
        y += stepY;
        nextY += Math.abs(1 / dy);
      }
    }
    return true;
  }

  /** Shortest path inside an area, without the starting tile. Empty if there is none. Ghosts ignore walls. */
  path(from: Point, to: Point, area: Rect, ghost = false): Point[] {
    const cameFrom = this.explore(from, area, ghost, to);
    const path: Point[] = [];
    const start = this.index(from.x, from.y);
    let current = this.index(to.x, to.y);
    if (!cameFrom.has(current)) return path;
    while (current !== start) {
      path.push(this.tileAt(current));
      current = cameFrom.get(current)!;
    }
    return path.reverse();
  }

  /** Every other tile that can be walked to without leaving the area. */
  reachable(from: Point, area: Rect, ghost = false): Point[] {
    const tiles = [...this.explore(from, area, ghost).keys()].slice(1);
    return tiles.map((index) => this.tileAt(index));
  }

  /** Breadth-first search. Maps each visited tile to the one it was reached from, starting tile first. */
  private explore(from: Point, area: Rect, ghost: boolean, goal?: Point): Map<number, number> {
    const start = this.index(from.x, from.y);
    const target = goal && this.index(goal.x, goal.y);
    const cameFrom = new Map([[start, start]]);
    // A Map can grow while it is iterated, so it also serves as the queue.
    for (const current of cameFrom.keys()) {
      if (current === target) break;
      const { x, y } = this.tileAt(current);
      for (const [dx, dy] of NEIGHBOURS) {
        const next = { x: x + dx, y: y + dy };
        if (!contains(area, next) || (!ghost && this.isSolid(next.x, next.y))) continue;
        const index = this.index(next.x, next.y);
        if (!cameFrom.has(index)) cameFrom.set(index, current);
      }
    }
    return cameFrom;
  }

  private index(x: number, y: number): number {
    return y * this.width + x;
  }

  private tileAt(index: number): Point {
    return { x: index % this.width, y: Math.floor(index / this.width) };
  }
}
