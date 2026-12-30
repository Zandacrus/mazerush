import { expect, it } from 'vitest';
import { SCREEN_HEIGHT, SCREEN_WIDTH, TILE_SIZE } from '../src/config';
import { LEVELS } from '../src/data/levels';
import { FULL_VISION } from '../src/data/monsters';
import { FRAME, placeHints } from '../src/ui/hintPlacement';

const CENTRE = { x: SCREEN_WIDTH / 2, y: SCREEN_HEIGHT / 2 };
const FAR = 10_000;

it('puts a hint at the edge of the screen, pointing at the factory', () => {
  const [right, down] = placeHints(CENTRE, [{ x: 4000, y: CENTRE.y }, { x: CENTRE.x, y: 5000 }], FAR);
  expect(right).toMatchObject({ x: FRAME.right, y: CENTRE.y, nearest: true });
  expect(right!.angle).toBeCloseTo(0);
  expect(down).toMatchObject({ x: CENTRE.x, y: FRAME.bottom, nearest: false });
  expect(down!.angle).toBeCloseTo(Math.PI / 2);
});

it('gives no hint for a factory the player can see', () => {
  const hints = placeHints(CENTRE, [{ x: 1200, y: 600 }, { x: -900, y: 600 }], FAR);
  expect(hints[0]).toBeNull();
  // The visible one is the nearest, so the other one is not marked as such.
  expect(hints[1]).toMatchObject({ x: FRAME.left, nearest: false });
});

it('keeps guiding to a factory on the screen that is hidden in the dark', () => {
  const [hint] = placeHints(CENTRE, [{ x: 1700, y: CENTRE.y }], 300);
  expect(hint).toMatchObject({ x: 1610, y: CENTRE.y, nearest: true });
});

it('keeps hints for factories in the same direction apart', () => {
  const corner = [0, 1, 2].map((i) => ({ x: 5000 + i, y: 3000 + i }));
  const [a, b, c] = placeHints(CENTRE, corner, FAR).map((hint) => hint!);
  for (const [p, q] of [[a, b], [b, c], [a, c]] as const) {
    expect(Math.hypot(p!.x - q!.x, p!.y - q!.y)).toBeGreaterThan(78);
  }
});

it('places separate hints inside the frame from every tile of every level', () => {
  for (const { width, height, factories } of LEVELS) {
    for (let y = 1.5; y < height; y++) {
      for (let x = 1.5; x < width; x++) {
        const halfWidth = SCREEN_WIDTH / TILE_SIZE / 2;
        const halfHeight = SCREEN_HEIGHT / TILE_SIZE / 2;
        const left = Math.min(width - halfWidth, Math.max(halfWidth, x)) - halfWidth;
        const top = Math.min(height - halfHeight, Math.max(halfHeight, y)) - halfHeight;
        const toScreen = (point: { x: number; y: number }) => ({
          x: (point.x - left) * TILE_SIZE,
          y: (point.y - top) * TILE_SIZE,
        });
        const targets = factories.map(({ sprite }) => toScreen(sprite));
        const hints = placeHints(toScreen({ x, y }), targets, FULL_VISION * TILE_SIZE).filter((hint) => hint !== null);
        hints.forEach((hint, i) => {
          expect(hint.x).toBeGreaterThanOrEqual(FRAME.left);
          expect(hint.x).toBeLessThanOrEqual(FRAME.right);
          expect(hint.y).toBeGreaterThanOrEqual(FRAME.top);
          expect(hint.y).toBeLessThanOrEqual(FRAME.bottom);
          for (const other of hints.slice(i + 1)) {
            expect(Math.hypot(hint.x - other.x, hint.y - other.y)).toBeGreaterThan(75);
          }
        });
      }
    }
  }
});
