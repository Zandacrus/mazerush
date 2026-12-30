export type ItemType = 'bomb' | 'banana' | 'blade' | 'spell' | 'gun' | 'laserGun';

export const HOTBAR_SLOTS = 5;

/** Seconds from placing a bomb to the blast. */
export const BOMB_FUSE = 1.5;
export const BLAST_RADIUS = 1.25;

export type ShotType = 'bullet' | 'laser' | 'axe';

/** Items that fire instead of being placed. */
export const GUN_SHOTS: Partial<Record<ItemType, ShotType>> = { gun: 'bullet', laserGun: 'laser' };
export const SHOTS_PER_GUN = 3;
/** Shots appear this far in front of whoever fires them. */
export const SHOT_OFFSET = 0.6;

/** How close, in tiles, something must be to touch an item. */
export const ITEM_RADIUS = 0.3;
