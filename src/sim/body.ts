import type { Point } from '../data/levels';
import type { Grid } from './grid';

/** The game advances in steps of this many seconds, the same as Unity's physics. */
export const STEP = 0.02;

/** Unity's linear drag of 21, applied once per step. */
const DAMPING = 1 / (1 + 21 * STEP);

/** Players and monsters are squares of 0.891 tiles. */
export const HALF_SIZE = 0.4455;

/** Walls have rounded corners: a body that clips one by up to this much slides around it. */
const CORNER_RADIUS = 0.2;

const EPSILON = 1e-6;

export interface Body {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Position one step ago, so that drawing can be smooth between steps. */
  previousX: number;
  previousY: number;
}

export function createBody(x: number, y: number): Body {
  return { x, y, vx: 0, vy: 0, previousX: x, previousY: y };
}

function push(body: Body, impulseX: number, impulseY: number): void {
  body.previousX = body.x;
  body.previousY = body.y;
  body.vx = (body.vx + impulseX) * DAMPING;
  body.vy = (body.vy + impulseY) * DAMPING;
}

/** Like moveBody, for ghosts and shots: nothing stops them here. */
export function driftBody(body: Body, impulseX: number, impulseY: number): void {
  push(body, impulseX, impulseY);
  body.x += body.vx * STEP;
  body.y += body.vy * STEP;
}

/** Pushes the body and moves it for one step. Returns which axes hit something solid. */
export function moveBody(grid: Grid, body: Body, impulseX: number, impulseY: number): { x: boolean; y: boolean } {
  push(body, impulseX, impulseY);
  return {
    x: shiftBody(grid, body, 'x', body.vx * STEP),
    y: shiftBody(grid, body, 'y', body.vy * STEP),
  };
}

/** Moves along one axis and stops at solid tiles. Distances must stay below one tile. */
export function shiftBody(grid: Grid, body: Body, axis: 'x' | 'y', distance: number, canSlide = true): boolean {
  if (distance === 0) return false;
  const across = axis === 'x' ? 'y' : 'x';
  const isSolid = (along: number, side: number) => (axis === 'x' ? grid.isSolid(along, side) : grid.isSolid(side, along));

  const direction = Math.sign(distance);
  const target = body[axis] + distance;
  const ahead = Math.floor(target + direction * (HALF_SIZE - EPSILON));
  const first = Math.floor(body[across] - HALF_SIZE + EPSILON);
  const last = Math.floor(body[across] + HALF_SIZE - EPSILON);
  const firstSolid = isSolid(ahead, first);
  const lastSolid = isSolid(ahead, last);

  if (!firstSolid && !lastSolid) {
    body[axis] = target;
    return false;
  }

  body[axis] = direction > 0 ? ahead - HALF_SIZE : ahead + 1 + HALF_SIZE;

  if (canSlide && firstSolid !== lastSolid) {
    const overlap = firstSolid ? first + 1 - (body[across] - HALF_SIZE) : body[across] + HALF_SIZE - last;
    if (overlap <= CORNER_RADIUS) {
      const slide = Math.min(overlap, Math.abs(distance));
      if (!shiftBody(grid, body, across, firstSolid ? slide : -slide, false)) return false;
    }
  }

  if (axis === 'x') body.vx = 0;
  else body.vy = 0;
  return true;
}

export function circleTouchesBox(circle: Point, radius: number, box: Point, halfWidth: number, halfHeight: number): boolean {
  const dx = Math.max(Math.abs(circle.x - box.x) - halfWidth, 0);
  const dy = Math.max(Math.abs(circle.y - box.y) - halfHeight, 0);
  return dx * dx + dy * dy < radius * radius;
}
