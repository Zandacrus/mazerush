import { SCREEN_HEIGHT, SCREEN_WIDTH } from '../config';
import type { Point } from '../data/levels';

/** Hints for factories off the screen sit on this frame, clear of the counter and the hotbar. */
export const FRAME = { left: 80, right: SCREEN_WIDTH - 80, top: 155, bottom: 880 };
const FRAME_WIDTH = FRAME.right - FRAME.left;
const FRAME_HEIGHT = FRAME.bottom - FRAME.top;
const FRAME_LENGTH = 2 * (FRAME_WIDTH + FRAME_HEIGHT);
/** Smallest distance between two hints, measured along the frame. */
const SPACING = 115;
const SPREAD_PASSES = 8;
/** In the dark, a hint floats this far in front of a factory that would otherwise be visible. */
const STANDOFF = 90;

export interface Hint extends Point {
  /** Direction to the factory in radians: 0 is right, a quarter turn is down. */
  angle: number;
  nearest: boolean;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/**
 * Finds a place for one hint per factory, or null if the player can see that factory.
 * All positions are in pixels on the screen.
 * @param sight how far the player can see
 */
export function placeHints(player: Point, factories: Point[], sight: number): (Hint | null)[] {
  const distances = factories.map(({ x, y }) => Math.hypot(x - player.x, y - player.y));
  const nearest = distances.indexOf(Math.min(...distances));
  const places: (Point | null)[] = factories.map(() => null);
  const onFrame: { index: number; position: number }[] = [];
  factories.forEach((factory, index) => {
    const distance = distances[index]!;
    const isOnScreen =
      factory.x >= 0 && factory.x <= SCREEN_WIDTH && factory.y >= 0 && factory.y <= SCREEN_HEIGHT;
    if (!isOnScreen) onFrame.push({ index, position: toPosition(leaveScreen(player, factory)) });
    else if (distance > sight) places[index] = between(player, factory, (distance - STANDOFF) / distance);
  });
  spreadOut(onFrame);
  for (const { index, position } of onFrame) places[index] = toPoint(position);

  return places.map((place, index) => {
    if (!place) return null;
    const { x, y } = factories[index]!;
    return { ...place, angle: Math.atan2(y - place.y, x - place.x), nearest: index === nearest };
  });
}

/** A point on the line between two others, moved into the frame if it lies outside. */
function between(from: Point, to: Point, share: number): Point {
  return {
    x: clamp(from.x + (to.x - from.x) * share, FRAME.left, FRAME.right),
    y: clamp(from.y + (to.y - from.y) * share, FRAME.top, FRAME.bottom),
  };
}

/** Where the line from the player to something off the screen crosses the edge, moved in to the frame. */
function leaveScreen(from: Point, to: Point): Point {
  const share = (start: number, end: number, size: number) => {
    if (end > size) return (size - start) / (end - start);
    return end < 0 ? start / (start - end) : 1;
  };
  const smaller = Math.min(share(from.x, to.x, SCREEN_WIDTH), share(from.y, to.y, SCREEN_HEIGHT));
  return between(from, to, clamp(smaller, 0, 1));
}

/** Distance along the frame, clockwise from the top left corner. */
function toPosition({ x, y }: Point): number {
  if (y === FRAME.top) return x - FRAME.left;
  if (x === FRAME.right) return FRAME_WIDTH + (y - FRAME.top);
  if (y === FRAME.bottom) return FRAME_WIDTH + FRAME_HEIGHT + (FRAME.right - x);
  return 2 * FRAME_WIDTH + FRAME_HEIGHT + (FRAME.bottom - y);
}

function toPoint(position: number): Point {
  let rest = ((position % FRAME_LENGTH) + FRAME_LENGTH) % FRAME_LENGTH;
  if (rest <= FRAME_WIDTH) return { x: FRAME.left + rest, y: FRAME.top };
  rest -= FRAME_WIDTH;
  if (rest <= FRAME_HEIGHT) return { x: FRAME.right, y: FRAME.top + rest };
  rest -= FRAME_HEIGHT;
  if (rest <= FRAME_WIDTH) return { x: FRAME.right - rest, y: FRAME.bottom };
  return { x: FRAME.left, y: FRAME.bottom - (rest - FRAME_WIDTH) };
}

/** Pushes neighbours on the frame apart until they no longer overlap. */
function spreadOut(hints: { position: number }[]): void {
  if (hints.length < 2) return;
  hints.sort((a, b) => a.position - b.position);
  for (let pass = 0; pass < SPREAD_PASSES; pass++) {
    hints.forEach((hint, i) => {
      const isLast = i === hints.length - 1;
      const next = hints[isLast ? 0 : i + 1]!;
      const gap = next.position + (isLast ? FRAME_LENGTH : 0) - hint.position;
      if (gap >= SPACING) return;
      hint.position -= (SPACING - gap) / 2;
      next.position += (SPACING - gap) / 2;
    });
  }
}
