import Phaser from 'phaser';
import { SCREEN_WIDTH, TILE_SIZE } from '../config';
import type { Point } from '../data/levels';

const SEGMENTS = 96;
/** Wide enough to cover the screen from any point on it. */
const RING_WIDTH = SCREEN_WIDTH * 1.5;

/** Everything outside a circle around the player is black while an Undead limits the view. */
export class Darkness {
  private readonly ring: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene, depth: number) {
    this.ring = scene.add.graphics().setDepth(depth);
  }

  /**
   * @param centre in pixels on the map
   * @param radius in tiles
   * @returns whether any part of the screen is dark
   */
  update(centre: Point, radius: number, screen: Phaser.Geom.Rectangle): boolean {
    const inner = radius * TILE_SIZE;
    const reachX = Math.max(centre.x - screen.left, screen.right - centre.x);
    const reachY = Math.max(centre.y - screen.top, screen.bottom - centre.y);
    const isDark = inner < Math.hypot(reachX, reachY);
    this.ring.clear();
    if (!isDark) return false;

    this.ring.fillStyle(0x000000);
    const point = (segment: number, distance: number) => {
      const angle = (segment / SEGMENTS) * Math.PI * 2;
      return [centre.x + Math.cos(angle) * distance, centre.y + Math.sin(angle) * distance] as const;
    };
    for (let i = 0; i < SEGMENTS; i++) {
      const [a, b] = [point(i, inner), point(i + 1, inner)];
      const [c, d] = [point(i, inner + RING_WIDTH), point(i + 1, inner + RING_WIDTH)];
      this.ring.fillTriangle(...a, ...b, ...c);
      this.ring.fillTriangle(...b, ...d, ...c);
    }
    return true;
  }
}
