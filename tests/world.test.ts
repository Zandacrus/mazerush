import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/data/levels';
import { seededRandom } from '../src/sim/random';
import { World } from '../src/sim/world';
import { addItem, addMonster, drawLevel, quietWorld, run } from './helpers';

const HALL = ['####################', '#P.................#', '#..................#', '#..................#', '####################'];
/** Keeps a level from being won while a test runs. */
const FAR_FACTORY = ['###########################', '#P......................F.#', '#.........................#', '###########################'];

describe('player', () => {
  it('runs at the original speed, faster diagonally', () => {
    const world = quietWorld(['#'.repeat(30), ...Array(20).fill(`#${'.'.repeat(28)}#`), '#'.repeat(30)].map((row, y) => (y === 1 ? `#P${row.slice(2)}` : row)));
    addMonster(world, 28, 20, 'spook').step = () => {};
    world.player.move = { x: 1, y: 1 };
    run(world, 1);
    const { x, y } = world.player.body;
    run(world, 1);
    expect(world.player.body.x - x).toBeCloseTo(7.14, 1);
    expect(world.player.body.y - y).toBeCloseTo(7.14, 1);
  });

  it('stops at walls and never enters them', () => {
    const world = quietWorld(HALL);
    addMonster(world, 18, 3).step = () => {};
    world.player.move = { x: -1, y: -1 };
    run(world, 1);
    expect(world.player.body.x).toBeCloseTo(1.4455, 3);
    expect(world.player.body.y).toBeCloseTo(1.4455, 3);
  });

  it('slides around a corner into a one tile wide gap', () => {
    const world = quietWorld(['#########', '#P......#', '#####.###', '#####.###', '#########']);
    addMonster(world, 1, 1).step = () => {};
    world.monsters[0]!.body.x = -5;
    world.player.body.x = 5.65;
    world.player.move = { x: 0, y: 1 };
    run(world, 0.8);
    expect(world.player.body.y).toBeCloseTo(3.5545, 2);
  });
});

describe('items', () => {
  it('are picked up on touch until the hotbar is full', () => {
    const world = quietWorld(FAR_FACTORY);
    for (let x = 3; x <= 8; x++) addItem(world, 'bomb', x, 1);
    world.player.move = { x: 1, y: 0 };
    run(world, 1.5);
    expect(world.player.slots).toEqual(Array(5).fill('bomb'));
    expect(world.items).toHaveLength(1);
  });

  it('can be picked up again only after stepping off', () => {
    const world = quietWorld(FAR_FACTORY);
    world.player.slots[2] = 'banana';
    world.dropSelected();
    run(world, 0.5);
    expect(world.player.slots[2]).toBeNull();
    world.player.move = { x: 1, y: 0 };
    run(world, 0.5);
    world.player.move = { x: -1, y: 0 };
    run(world, 0.7);
    expect(world.player.slots).toContain('banana');
  });

  it('are supplied once per factory and per living monster', () => {
    const world = new World(LEVELS[0]!, seededRandom(3));
    world.step();
    const count = (type: string) => world.items.filter((item) => item.type === type).length;
    expect([world.monsters.length, count('bomb'), count('banana')]).toEqual([2, 2, 2]);
    world.items = world.items.filter((item) => item.type !== 'banana');
    world.player.slots[0] = 'banana';
    world.step();
    expect(count('banana')).toBe(1);
  });

  it('wraps around when changing slots', () => {
    const world = quietWorld(HALL);
    expect(world.player.selected).toBe(2);
    world.selectSlot(5);
    expect(world.player.selected).toBe(0);
    world.selectSlot(-1);
    expect(world.player.selected).toBe(4);
  });
});

describe('bomb', () => {
  function blastAt(distance: { x: number; y: number }) {
    const world = quietWorld(FAR_FACTORY);
    world.player.slots[2] = 'bomb';
    world.player.body.x = 5.5;
    world.useSelected();
    world.player.body.x += distance.x;
    world.player.body.y += distance.y;
    return world;
  }

  it('explodes after 1.5 seconds', () => {
    const world = blastAt({ x: 5, y: 0 });
    run(world, 1.48);
    expect(world.items).toHaveLength(1);
    run(world, 0.02);
    expect(world.items).toHaveLength(0);
  });

  it.each([
    [{ x: 0, y: 0 }, 'lost'],
    [{ x: 1, y: 0 }, 'lost'],
    [{ x: 1, y: 1 }, 'lost'],
    [{ x: 2, y: 0 }, 'playing'],
    [{ x: 2, y: 1 }, 'playing'],
  ])('at distance %o leaves the game %s', (distance, status) => {
    const world = blastAt(distance);
    run(world, 2);
    expect(world.status).toBe(status);
  });

  it('reports where it happened, so it can be drawn', () => {
    const world = quietWorld(['###########', '#P....#F..#', '#.....#...#', '###########']);
    const blasts: unknown[] = [];
    world.onBlast = (centre) => blasts.push(centre);
    addItem(world, 'bomb', 5, 1, true);
    run(world, 2);
    expect(blasts).toEqual([{ x: 5.5, y: 1.5 }]);
  });

  it('destroys a factory, frees its tiles and kills monsters through walls', () => {
    const world = quietWorld(['##########', '#P..F...##', '#.......##', '#..######', '#..#.....#', '##########'].map((row) => row.padEnd(10, '#')));
    addMonster(world, 4, 4).step = () => {};
    addItem(world, 'bomb', 3, 2, true);
    expect(world.grid.isSolid(4, 1)).toBe(true);
    run(world, 1.5);
    expect(world.factories).toHaveLength(0);
    expect(world.grid.isSolid(4, 1)).toBe(false);
    expect(world.monsters).toHaveLength(1);
    addItem(world, 'bomb', 4, 2, true);
    world.monsters[0]!.body.y = 3.9;
    run(world, 1.5);
    expect(world.status).toBe('won');
  });
});

describe('factories', () => {
  it('share one monster limit and replace losses until destroyed', () => {
    const world = new World(LEVELS[0]!, seededRandom(5));
    run(world, 0.2);
    expect(world.monsters).toHaveLength(2);
    world.monsters.pop();
    world.step();
    expect(world.monsters).toHaveLength(2);
    world.factories = [];
    world.monsters.pop();
    world.step();
    expect(world.monsters).toHaveLength(1);
  });

  it('never create monsters inside the safe zone', () => {
    for (const level of LEVELS) {
      const { x, y, w, h } = level.safeZone;
      for (const { spawnTiles } of new World(level).factories) {
        expect(spawnTiles.length).toBeGreaterThan(0);
        expect(spawnTiles.some((t) => t.x >= x && t.x < x + w && t.y >= y && t.y < y + h)).toBe(false);
      }
    }
  });

  it('keep new monsters at least five tiles away from the player', () => {
    for (let seed = 0; seed < 200; seed++) {
      const world = new World(LEVELS[0]!, seededRandom(seed));
      const { x, y } = Object.assign(world.player.body, { x: 7.5, y: 5.5 });
      world.step();
      expect(world.monsters).toHaveLength(2);
      // Half a tile of room for the first step the monster takes.
      for (const { body } of world.monsters) expect(Math.hypot(body.x - x, body.y - y)).toBeGreaterThan(4.5);
    }
  });

  it('wait while the player is close to every spawn tile', () => {
    const world = new World(drawLevel(['########', '#P.....#', '#...F..#', '#......#', '########']), seededRandom(1));
    run(world, 0.1);
    world.monsters = [];
    world.player.body.x = 4.5;
    run(world, 1);
    expect(world.monsters).toHaveLength(0);
    world.player.body.x = 1.5;
    run(world, 0.1);
    expect(world.monsters.length).toBeGreaterThan(0);
  });
});

describe('rhino', () => {
  it('chases a visible player at the original speed and catches them', () => {
    const world = quietWorld(HALL);
    const rhino = addMonster(world, 9, 1);
    run(world, 0.5);
    expect(rhino.chasing).toBe(true);
    const { x } = rhino.body;
    run(world, 0.5);
    expect(x - rhino.body.x).toBeCloseTo(4.76 / 2, 1);
    run(world, 1);
    expect(world.status).toBe('lost');
  });

  it('does not notice a player behind a wall, but sees past items', () => {
    const world = quietWorld(['###########', '#P...#....#', '#....#....#', '#.........#', '###########']);
    const rhino = addMonster(world, 8, 1);
    rhino.step(world.player.body);
    expect(rhino.chasing).toBe(false);
    const open = quietWorld(HALL);
    addItem(open, 'bomb', 4, 1);
    const watcher = addMonster(open, 7, 1);
    watcher.step(open.player.body);
    expect(watcher.chasing).toBe(true);
  });

  it.each([
    [8, 0, true],
    [9, 0, false],
    [0, 5, true],
    [0, 6, false],
  ])('notices a player %i across and %i down: %s', (dx, dy, expected) => {
    const world = quietWorld(['#'.repeat(30), `#P${'.'.repeat(27)}#`, ...Array(26).fill(`#${'.'.repeat(28)}#`), '#'.repeat(30)]);
    for (const side of [1, -1]) {
      const rhino = addMonster(world, 14, 14);
      rhino.step({ x: 14.5 + dx * side, y: 14.5 + dy * side });
      expect(rhino.chasing).toBe(expected);
    }
  });

  it('keeps chasing for two seconds without seeing the player', () => {
    const world = quietWorld(['#############', '#P..........#', '#.#########.#', '#...........#', '#############']);
    const rhino = addMonster(world, 6, 1);
    rhino.step(world.player.body);
    const stepHidden = () => {
      rhino.body.x = 6.5; // keep it from walking around the wall
      rhino.step({ x: 6.5, y: 3.5 });
    };
    for (let i = 0; i < 99; i++) stepHidden();
    expect(rhino.chasing).toBe(true);
    stepHidden();
    expect(rhino.chasing).toBe(false);
  });

  it('gives up at once when the player leaves the box', () => {
    const world = quietWorld(HALL);
    const rhino = addMonster(world, 9, 1);
    rhino.step(world.player.body);
    expect(rhino.chasing).toBe(true);
    rhino.step({ x: 18.5 + 5, y: 1.5 });
    expect(rhino.chasing).toBe(false);
  });

  it('walks around corners without getting stuck', () => {
    const world = quietWorld(['#########', '#P......#', '#######.#', '#.......#', '#.#######', '#.......#', '#########']);
    const rhino = addMonster(world, 7, 5);
    rhino.chasing = true;
    for (let i = 0; i < 95; i++) rhino.step({ x: 7.5, y: 1.5 });
    expect(rhino.chasing).toBe(true);
    expect(rhino.body.y).toBeLessThan(4);
  });

  it('slides on a banana while chasing and dies at the wall', () => {
    const world = quietWorld(FAR_FACTORY);
    world.player.body.y = 2.5;
    const rhino = addMonster(world, 9, 2);
    addItem(world, 'banana', 5, 2, true);
    let slid = false;
    run(world, 1, () => (slid ||= rhino.slide !== null));
    expect(slid).toBe(true);
    expect(world.items).toHaveLength(0);
    world.player.body.y = -5;
    run(world, 3);
    expect(world.monsters).toHaveLength(0);
  });

  it('slides even if it never chased, instead of freezing alive', () => {
    const world = quietWorld(['############', '#P#........#', '###........#', '###........#', '###.....F..#', '###........#', '############']);
    const rhino = addMonster(world, 6, 3);
    run(world, 0.3);
    expect(rhino.chasing).toBe(false);
    const { x, y } = rhino.body;
    addItem(world, 'banana', Math.floor(x), Math.floor(y), true);
    run(world, 3);
    expect(world.monsters).toHaveLength(0);
  });

  it('also dies when it slides into a factory', () => {
    const world = quietWorld(['##############', '#P#.......F..#', '#.#..........#', '##############']);
    const rhino = addMonster(world, 4, 1);
    Object.assign(rhino, { heading: { x: 1, y: 0 } });
    rhino.startSlide();
    run(world, 2);
    expect(rhino.dead).toBe(true);
    expect(rhino.body.x).toBeCloseTo(10 - 0.4455, 2);
  });

  it('is not hurt by a banana that was only dropped', () => {
    const world = quietWorld(FAR_FACTORY);
    const rhino = addMonster(world, 15, 1);
    addItem(world, 'banana', 15, 1, false);
    run(world, 0.1);
    expect(rhino.slide).toBeNull();
  });
});

describe('level end', () => {
  it('needs both the factories and the monsters gone', () => {
    const world = quietWorld(HALL);
    const rhino = addMonster(world, 18, 3);
    rhino.step = () => {};
    world.step();
    expect(world.status).toBe('playing');
    rhino.dead = true;
    world.step();
    expect(world.status).toBe('won');
  });

  it('counts as a win when the last monster and the player die together', () => {
    const world = quietWorld(HALL);
    addMonster(world, 3, 1).step = () => {};
    addItem(world, 'bomb', 2, 1, true).fuse = 1;
    world.step();
    expect(world.status).toBe('won');
  });

  it('stops everything afterwards', () => {
    const world = new World(drawLevel(HALL), seededRandom(1));
    world.step();
    expect(world.status).toBe('won');
    world.player.move = { x: 1, y: 0 };
    run(world, 1);
    expect(world.player.body.x).toBe(1.5);
  });
});

it('monsters never end up inside walls or factories', () => {
  const world = new World(LEVELS[0]!, seededRandom(11));
  world.player.body.x = -50; // out of everyone's reach
  let worst = 0;
  run(world, 120, () => {
    for (const { body } of world.monsters) {
      for (const sx of [-0.445, 0.445]) for (const sy of [-0.445, 0.445]) if (world.grid.isSolid(Math.floor(body.x + sx), Math.floor(body.y + sy))) worst++;
    }
  });
  expect(worst).toBe(0);
  expect(world.monsters).toHaveLength(2);
});

describe('guns', () => {
  const ROOM = ['##############', '#P...........#', '##############'];

  it('fire three shots where the player last walked, then are used up', () => {
    const world = quietWorld(ROOM);
    addMonster(world, 12, 1).step = () => {};
    const { player } = world;
    addItem(world, 'gun', 1, 1);
    world.step();
    expect(player.slots[0]).toBe('gun');
    player.facing = 'right';
    world.selectSlot(0);
    for (const left of [2, 1]) {
      world.useSelected();
      expect(player.shots[0]).toBe(left);
      expect(player.slots[0]).toBe('gun');
    }
    world.useSelected();
    expect(player.slots[0]).toBeNull();
    expect(world.shots.map(({ type, direction }) => [type, direction.x, direction.y])).toEqual(
      Array(3).fill(['bullet', 1, 0]),
    );
  });

  it('keep their remaining shots when dropped', () => {
    const world = quietWorld(ROOM);
    addMonster(world, 12, 1).step = () => {};
    world.player.slots[2] = 'laserGun';
    world.player.shots[2] = 2;
    world.dropSelected();
    expect(world.items[0]).toMatchObject({ type: 'laserGun', shots: 2, placed: false });
    world.player.body.x = 4.5;
    world.step();
    world.player.body.x = 1.5;
    world.step();
    expect(world.player.slots[0]).toBe('laserGun');
    expect(world.player.shots[0]).toBe(2);
  });

  it.each([
    ['gun', 'goblin', true],
    ['gun', 'spook', false],
    ['laserGun', 'spook', true],
    ['laserGun', 'goblin', false],
  ] as const)('%s hits %s: kills %s', (gun, type, kills) => {
    const world = quietWorld(ROOM);
    const target = addMonster(world, 8, 1, type);
    const other = addMonster(world, 12, 1, type);
    for (const monster of [target, other]) monster.step = () => {};
    Object.assign(world.player, { facing: 'right', slots: [gun, null, null, null, null], shots: [3, 0, 0, 0, 0], selected: 0 });
    world.useSelected();
    run(world, 1.2);
    // Either way the shot goes no further than the first monster.
    expect(world.monsters).toEqual(kills ? [other] : [target, other]);
    expect(world.shots).toHaveLength(0);
  });

  it('shots fly at the original speed and stop at walls', () => {
    const world = quietWorld(['####################', '#P.................#', '####################']);
    addMonster(world, 18, 1, 'rhino').step = () => {};
    world.monsters[0]!.body.y = 99; // out of the way
    Object.assign(world.player, { facing: 'right', slots: ['gun', null, null, null, null], shots: [3, 0, 0, 0, 0], selected: 0 });
    world.useSelected();
    run(world, 0.5);
    const { x } = world.shots[0]!.body;
    run(world, 0.5);
    expect((world.shots[0]!.body.x - x) / 0.5).toBeCloseTo(11.9, 1);
    run(world, 1);
    expect(world.shots).toHaveLength(0);
  });
});

describe('goblin', () => {
  it('throws one axe at a time, which flies straight and kills', () => {
    const world = quietWorld(['############', '#P.........#', '#..........#', '############']);
    const goblin = addMonster(world, 6, 1, 'goblin');
    world.step();
    expect(world.shots).toHaveLength(1);
    const axe = world.shots[0]!;
    expect(axe).toMatchObject({ type: 'axe', thrower: goblin });
    expect(axe.direction.x).toBeCloseTo(-1);
    goblin.body.x = 9.5; // far enough away that only the axe can kill
    goblin.step = () => {};
    run(world, 0.2);
    expect(world.shots).toEqual([axe]);
    run(world, 1);
    expect(world.status).toBe('lost');
  });

  it('takes its axe along when it dies', () => {
    const world = quietWorld(['############', '#P.........#', '############']);
    const goblin = addMonster(world, 6, 1, 'goblin');
    addMonster(world, 10, 1).step = () => {};
    world.step();
    goblin.dead = true;
    world.step();
    expect(world.shots).toHaveLength(0);
  });

  it('does not throw while it cannot reach past a wall', () => {
    const world = quietWorld(['#######', '#P#...#', '#.....#', '#######']);
    const goblin = addMonster(world, 3, 1, 'goblin');
    goblin.step = () => {};
    goblin.chasing = true;
    world.step();
    expect(world.shots).toHaveLength(0);
  });
});

describe('spook', () => {
  it('walks through walls and factories to the player', () => {
    const world = quietWorld(['###########', '#P..##F...#', '#...##....#', '###########']);
    addMonster(world, 5, 1, 'spook');
    run(world, 1.5);
    expect(world.status).toBe('lost');
  });

  it('stays on the map while it wanders', () => {
    const world = quietWorld(['####################', '#P.................#', '#..................#', '####################']);
    const spook = addMonster(world, 18, 2, 'spook');
    run(world, 60, () => {
      expect(spook.body.x > 0 && spook.body.x < 20 && spook.body.y > 0 && spook.body.y < 4).toBe(true);
    });
  });
});

describe('teleporters', () => {
  const ROOMS = ['###############', '#P..T....#...T#', '#........#....#', '###############'];
  const walkOn = (world: World) => {
    world.player.move = { x: 1, y: 0 };
    while (world.player.body.x < 3.7) world.step();
  };
  const quietRooms = () => {
    const world = quietWorld(ROOMS);
    addMonster(world, 7, 2).step = () => {};
    return world;
  };

  it('move the player after 0.1 seconds with the controls locked for 0.2', () => {
    const world = quietRooms();
    walkOn(world);
    run(world, 0.08);
    expect(world.player.body.x).toBeLessThan(5);
    run(world, 0.04);
    const arrival = { x: world.player.body.x, y: world.player.body.y };
    expect(arrival).toEqual({ x: 13.5, y: 1.5 });
    world.player.move = { x: -1, y: 0 };
    run(world, 0.06);
    expect(world.player.body.x).toBe(13.5);
    run(world, 0.2);
    expect(world.player.body.x).toBeLessThan(13.5);
  });

  it('send the player back only after stepping off', () => {
    const world = quietRooms();
    walkOn(world);
    world.player.move = { x: 0, y: 0 };
    run(world, 2);
    expect(world.player.body.x).toBe(13.5);
    world.player.move = { x: -1, y: 0 };
    run(world, 0.45);
    world.player.move = { x: 1, y: 0 };
    run(world, 0.42);
    world.player.move = { x: 0, y: 0 };
    run(world, 0.3);
    expect(world.player.body.x).toBeCloseTo(4.5, 1);
  });

  it('are off while a Raptorbot chases', () => {
    const world = quietRooms();
    const robot = addMonster(world, 11, 2, 'raptorbot');
    robot.step = () => {};
    robot.chasing = true;
    walkOn(world);
    world.player.move = { x: 0, y: 0 };
    run(world, 1);
    expect(world.player.body.x).toBeLessThan(5);
    robot.chasing = false;
    run(world, 1);
    expect(world.player.body.x).toBeLessThan(5); // still has to step off first
    world.player.body.x = 1.5;
    world.step();
    walkOn(world);
    run(world, 0.3);
    expect(world.player.body.x).toBeGreaterThan(12);
  });

  it('block the view of monsters, unless someone stands on them', () => {
    const { grid } = quietRooms();
    expect(grid.canSee({ x: 7.5, y: 1.5 }, { x: 1.5, y: 1.5 })).toBe(false);
    expect(grid.canSee({ x: 7.5, y: 1.5 }, { x: 4.5, y: 1.5 })).toBe(true);
    expect(grid.canSee({ x: 4.5, y: 1.5 }, { x: 1.5, y: 1.5 })).toBe(true);
    expect(grid.canSee({ x: 7.5, y: 2.5 }, { x: 1.5, y: 2.5 })).toBe(true);
  });
});

describe('undead', () => {
  it('shrinks the view in about three seconds and gives it back when it dies', () => {
    const world = quietWorld(['############', '#P.........#', '############']);
    const undead = addMonster(world, 8, 1, 'undead');
    addMonster(world, 10, 1).step = () => {};
    undead.step = () => {};
    const full = world.vision;
    run(world, 1);
    expect(world.vision).toBe(full);
    undead.chasing = true;
    run(world, 1);
    expect(world.vision).toBeLessThan(full);
    run(world, 2);
    expect(world.vision).toBeCloseTo(3.03);
    undead.dead = true;
    run(world, 3);
    expect(world.vision).toBe(full);
  });
});

it.each([
  ['blade', 'wildSniffer'],
  ['blade', 'raptorbot'],
  ['spell', 'undead'],
] as const)('a placed %s kills %s once and spares others', (item, type) => {
  const world = quietWorld(['############', '#P.........#', '############']);
  const rhino = addMonster(world, 5, 1);
  rhino.step = () => {};
  addItem(world, item, 5, 1, true);
  run(world, 0.1);
  expect(world.monsters).toHaveLength(1);
  rhino.body.x = 9.5;
  const victim = addMonster(world, 5, 1, type);
  victim.step = () => {};
  world.step();
  expect(world.monsters).toEqual([rhino]);
  expect(world.items).toHaveLength(0);
});
