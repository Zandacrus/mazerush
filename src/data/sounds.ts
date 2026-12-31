import type { GameEvent } from '../sim/world';
import type { MonsterType } from './levels';
import { MONSTERS } from './monsters';

export type Sound = GameEvent | `${MonsterType}-chase` | 'music' | 'victory' | 'defeat';

const MONSTER_TYPES = Object.keys(MONSTERS) as MonsterType[];

/** Every file in public/audio, without its ending. */
export const SOUNDS: Sound[] = [
  'music',
  'victory',
  'defeat',
  'pickup',
  'drop',
  'spell-drop',
  'shoot',
  'axe',
  'explosion',
  'teleport',
  ...MONSTER_TYPES.flatMap((type): Sound[] => [`${type}-chase`, `${type}-death`]),
];

/** From 0 to 1, as in the original. */
const NORMAL_VOLUME = 0.3;
const VOLUMES: Partial<Record<Sound, number>> = {
  pickup: 0.2,
  drop: 0.2,
  'spell-drop': 0.2,
  axe: 0.2,
  'raptorbot-chase': 0.4,
};

export const volumeOf = (sound: Sound) => VOLUMES[sound] ?? NORMAL_VOLUME;
