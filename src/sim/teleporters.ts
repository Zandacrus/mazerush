import type { Point, TeleporterData } from '../data/levels';
import { circleTouchesBox, HALF_SIZE, STEP, type Body } from './body';

const PAD_HALF_SIZE = 0.45;
/** Seconds from stepping on a teleporter to arriving at the other end. */
const TRAVEL_STEPS = Math.round(0.1 / STEP);
/** The controls stay locked for as long again after arriving. */
const LOCKED_STEPS = TRAVEL_STEPS * 2;

interface Pad {
  at: Point;
  partner: Point;
  /** Whether the player stood on it in the last step. Only stepping on it starts a trip. */
  touched: boolean;
}

/** Moves the player between linked teleporters. */
export class Teleporters {
  private readonly pads: Pad[];
  private trip: { to: Point; steps: number } | null = null;

  constructor(pairs: TeleporterData[]) {
    this.pads = pairs.flatMap(({ ends: [a, b] }) => [
      { at: a, partner: b, touched: false },
      { at: b, partner: a, touched: false },
    ]);
  }

  /** The player cannot walk during a trip. */
  get travelling(): boolean {
    return this.trip !== null;
  }

  /** Returns true if a trip starts. */
  step(player: Body, enabled: boolean): boolean {
    let departed = false;
    if (this.trip) {
      this.trip.steps++;
      if (this.trip.steps === TRAVEL_STEPS) {
        const { x, y } = this.trip.to;
        // Also moves the previous position, so the player is not drawn flying across the map.
        Object.assign(player, { x, y, previousX: x, previousY: y, vx: 0, vy: 0 });
      }
      if (this.trip.steps >= LOCKED_STEPS) this.trip = null;
    }
    for (const pad of this.pads) {
      const reach = PAD_HALF_SIZE + HALF_SIZE;
      const touching = Math.abs(player.x - pad.at.x) < reach && Math.abs(player.y - pad.at.y) < reach;
      if (touching && !pad.touched && enabled && !this.trip) {
        this.trip = { to: pad.partner, steps: 0 };
        departed = true;
      }
      pad.touched = touching;
    }
    return departed;
  }

  blocks(shot: Point, radius: number): boolean {
    return this.pads.some(({ at }) => circleTouchesBox(shot, radius, at, PAD_HALF_SIZE, PAD_HALF_SIZE));
  }
}
