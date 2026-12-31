import { readdirSync } from 'node:fs';
import { expect, it } from 'vitest';
import type { ItemType } from '../src/data/items';
import { SOUNDS } from '../src/data/sounds';
import type { MonsterType } from '../src/data/levels';
import type { GameEvent, World } from '../src/sim/world';
import { addItem, addMonster, quietWorld, run } from './helpers';

const ROOM = ['##########', '#P.......#', '#........#', '#........#', '##########'];

function listen(world: World): GameEvent[] {
  const events: GameEvent[] = [];
  world.onEvent = (event) => events.push(event);
  return events;
}

it('has a file for every sound and a use for every file', () => {
  const files = readdirSync('public/audio').map((file) => file.replace('.mp3', ''));
  expect(files.sort()).toEqual([...SOUNDS].sort());
});

it('reports picking up, putting down, placing and firing', () => {
  const world = quietWorld(ROOM);
  const events = listen(world);
  // Without anything left to kill, the level would be over.
  addMonster(world, 8, 3, 'undead');
  addItem(world, 'bomb', 1, 1);
  run(world, 0.1);
  expect(events).toEqual(['pickup']);
  const use = (type: ItemType) => {
    events.length = 0;
    world.player.slots[world.player.selected] = type;
    world.player.shots[world.player.selected] = 3;
    world.useSelected();
    return [...events];
  };
  expect(use('banana')).toEqual(['drop']);
  expect(use('spell')).toEqual(['spell-drop']);
  expect(use('gun')).toEqual(['shoot']);
  events.length = 0;
  world.dropSelected();
  expect(events).toEqual(['drop']);
  world.useSelected();
  expect(events).toEqual(['drop']);
});

it.each<[MonsterType, ItemType]>([
  ['rhino', 'banana'],
  ['wildSniffer', 'blade'],
  ['raptorbot', 'blade'],
  ['undead', 'spell'],
])('reports the death of a %s exactly once', (type, trap) => {
  const world = quietWorld(ROOM);
  const events = listen(world);
  addMonster(world, 7, 3, type);
  addItem(world, trap, 7, 3, true);
  addMonster(world, 8, 1, 'spook');
  run(world, 0.1);
  expect(events).toEqual([`${type}-death`]);
});

it('reports a blast and the monsters it kills', () => {
  const world = quietWorld(ROOM);
  const events = listen(world);
  addMonster(world, 7, 3, 'goblin');
  Object.assign(addItem(world, 'bomb', 7, 3, true), { fuse: 1 });
  run(world, 0.02);
  expect(events.filter((event) => event !== 'axe')).toEqual(['explosion', 'goblin-death']);
});
