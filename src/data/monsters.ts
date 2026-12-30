import type { ItemType } from './items';
import type { MonsterType } from './levels';

export interface MonsterSpec {
  /** Most living monsters of this type in a level, however many factories there are. */
  limit: number;
  /** Detection box in tiles, always odd so that the monster is in the centre. */
  boxWidth: number;
  boxHeight: number;
  /** False for monsters that notice the player through walls. */
  needsSight: boolean;
  weapon: ItemType;
  /** Which way the picture faces before it is flipped. */
  facesRight: boolean;
}

export const MONSTERS: Record<MonsterType, MonsterSpec> = {
  rhino: { limit: 2, boxWidth: 17, boxHeight: 11, needsSight: true, weapon: 'banana', facesRight: false },
  wildSniffer: { limit: 2, boxWidth: 9, boxHeight: 7, needsSight: false, weapon: 'blade', facesRight: false },
  goblin: { limit: 2, boxWidth: 11, boxHeight: 9, needsSight: true, weapon: 'gun', facesRight: false },
  spook: { limit: 2, boxWidth: 9, boxHeight: 7, needsSight: false, weapon: 'laserGun', facesRight: false },
  raptorbot: { limit: 2, boxWidth: 11, boxHeight: 9, needsSight: true, weapon: 'blade', facesRight: true },
  undead: { limit: 3, boxWidth: 9, boxHeight: 7, needsSight: true, weapon: 'spell', facesRight: true },
};

/** Seconds a monster keeps chasing after losing sight of the player. */
export const BLIND_CHASE = 2;

/** Monsters wander inside an area of this size around the place where they last settled. */
export const WANDER_WIDTH = 10;
export const WANDER_HEIGHT = 12;
