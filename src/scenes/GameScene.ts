import Phaser from 'phaser';
import { SCREEN_HEIGHT, SCREEN_WIDTH, TILE_SIZE } from '../config';
import { FAREWELL } from '../data/instructions';
import { LEVELS, type LevelData, type Point } from '../data/levels';
import sprites from '../data/sprites.json';
import { STEP, type Body } from '../sim/body';
import { World, type Facing } from '../sim/world';
import { Counter } from '../ui/Counter';
import { Darkness } from '../ui/Darkness';
import { FactoryHints } from '../ui/FactoryHints';
import { Hotbar } from '../ui/Hotbar';
import { Sounds } from '../ui/Sounds';
import { hideOverlay, showEnd, showInstructions, showPause } from '../ui/overlay';

type SpriteName = keyof typeof sprites;
type Phase = 'instructions' | 'running' | 'paused' | 'over';

const DEPTH = {
  floor: 0,
  walls: 1,
  factories: 2,
  teleporters: 2,
  items: 3,
  player: 4,
  monsters: 5,
  shots: 6,
  blast: 7,
  darkness: 8,
  hints: 9,
  hotbar: 10,
  counter: 10,
};

/** Blades and flying axes turn twice a second, counterclockwise. */
const SPIN = -4 * Math.PI;

/** The camera covers 99% of the distance to the player in one second. */
const CAMERA_SPEED = Math.log(100);
/** After a hiccup the game continues from where it was instead of catching up. */
const LONGEST_FRAME = 0.1;
/** Trackpads send a stream of tiny scroll events; a mouse wheel sends one per notch. */
const WHEEL_PAUSE_MS = 80;

/** A blast reaches the bomb's own tile and the 8 around it. */
const BLAST_SIZE = 3 * TILE_SIZE;
const BLAST_MS = 450;

const PLAYER_SPRITES: Record<Facing, SpriteName> = {
  up: 'player-up',
  down: 'player-down',
  left: 'player-side',
  right: 'player-side',
};

/** Draws one level, reads the controls and moves the simulation forward. */
export class GameScene extends Phaser.Scene {
  private level!: LevelData;
  private world!: World;
  private phase: Phase = 'instructions';
  private lastFrame = 0;
  /** Time at which the last blast has faded. */
  private blastEnd = 0;
  private unusedTime = 0;
  private camera: Point = { x: 0, y: 0 };
  private player!: Phaser.GameObjects.Image;
  private hotbar!: Hotbar;
  private darkness!: Darkness;
  private sounds!: Sounds;
  /** These two appear when the instructions close. */
  private counter?: Counter;
  private hints?: FactoryHints;
  /** Pictures of everything that comes and goes, by id. */
  private pictures = new Map<string, Phaser.GameObjects.Image>();
  private keys!: Record<'w' | 'a' | 's' | 'd', Phaser.Input.Keyboard.Key>;
  private lastWheel = 0;
  /** The part of the map on the screen, in pixels. */
  private readonly screen = new Phaser.Geom.Rectangle();

  constructor() {
    super('Game');
  }

  init({ level }: { level: number }): void {
    this.level = LEVELS[level - 1]!;
    this.world = new World(this.level);
    this.phase = 'instructions';
    this.sounds = new Sounds(this);
    this.world.onBlast = (centre) => this.showBlast(centre);
    this.world.onEvent = (event) => this.sounds.play(event);
    this.unusedTime = 0;
    this.blastEnd = 0;
    this.pictures = new Map();
    this.counter = undefined;
    this.hints = undefined;
  }

  create(): void {
    this.drawMap();
    this.player = this.addPicture('player-down', this.level.start, DEPTH.player);
    this.hotbar = new Hotbar(this, DEPTH.hotbar);
    this.darkness = new Darkness(this, DEPTH.darkness);
    this.camera = this.cameraTarget();
    this.readControls();
    this.draw(1);
    showInstructions(this.level, () => this.run());
  }

  override update(): void {
    if (this.phase !== 'running') return;
    // Phaser smooths and caps its own frame time, which would slow the game down on slow computers.
    const now = performance.now();
    const seconds = Math.min((now - this.lastFrame) / 1000, LONGEST_FRAME);
    this.lastFrame = now;
    this.world.player.move = this.readMovement();
    this.unusedTime += seconds;
    while (this.unusedTime >= STEP) {
      this.world.step();
      this.unusedTime -= STEP;
    }
    this.sounds.followChases(this.world.monsters);
    this.followPlayer(seconds);
    this.draw(this.unusedTime / STEP);
    if (this.world.status !== 'playing') {
      this.phase = 'over';
      this.sounds.stopLoops();
      const result = this.world.status;
      const { id } = this.level;
      const play = (level: number) => () => this.scene.restart({ level });
      const show = () => {
        this.sounds.play(result === 'won' ? 'victory' : 'defeat');
        showEnd(result, {
          onAgain: play(id),
          onNext: result === 'won' && id < LEVELS.length ? play(id + 1) : undefined,
          onMenu: () => this.openMenu(),
          message: result === 'won' && id === LEVELS.length ? FAREWELL : [],
        });
      };
      // Let the player see a blast that decided the game.
      this.time.delayedCall(Math.max(0, this.blastEnd - performance.now()), show);
    }
  }

  /** Lights up exactly the tiles that a bomb hits. */
  private showBlast({ x, y }: Point): void {
    this.blastEnd = performance.now() + BLAST_MS;
    const centre = [x * TILE_SIZE, y * TILE_SIZE] as const;
    const area = this.add.rectangle(...centre, BLAST_SIZE, BLAST_SIZE, 0xff7a1a, 0.75).setDepth(DEPTH.blast);
    const flash = this.add.circle(...centre, BLAST_SIZE / 2, 0xfff0b0, 0.95).setDepth(DEPTH.blast).setScale(0.3);
    this.tweens.add({ targets: flash, scale: 1, duration: BLAST_MS / 3, ease: 'Cubic.easeOut' });
    this.tweens.add({
      targets: [area, flash],
      alpha: 0,
      duration: BLAST_MS,
      ease: 'Quad.easeIn',
      onComplete: () => [area, flash].forEach((shape) => shape.destroy()),
    });
  }

  private run(): void {
    hideOverlay();
    this.counter ??= new Counter(this, this.level, DEPTH.counter);
    this.hints ??= new FactoryHints(this, DEPTH.hints);
    this.lastFrame = performance.now();
    this.phase = 'running';
    this.sounds.resume();
  }

  private pause(): void {
    if (this.phase !== 'running') return;
    this.phase = 'paused';
    this.input.keyboard?.resetKeys();
    this.sounds.pause();
    showPause(() => this.run(), () => this.openMenu());
  }

  private openMenu(): void {
    this.scene.start('Menu');
  }

  private readControls(): void {
    const keyboard = this.input.keyboard!;
    this.keys = keyboard.addKeys({ w: 'W', a: 'A', s: 'S', d: 'D' }, false) as typeof this.keys;
    keyboard.on('keydown', ({ key, repeat }: KeyboardEvent) => {
      if (repeat) return;
      if (key === 'Escape' || key.toLowerCase() === 'p') this.togglePause(key === 'Escape');
      else if (this.phase === 'running') this.useHotbarKey(key);
    });

    this.input.mouse?.disableContextMenu();
    this.input.setDefaultCursor('none');
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (this.phase !== 'running') return;
      if (pointer.button === 0) this.world.useSelected();
      if (pointer.button === 2) this.world.dropSelected();
    });
    this.input.on('wheel', (pointer: Phaser.Input.Pointer) => {
      const now = performance.now();
      if (this.phase !== 'running' || pointer.deltaY === 0 || now - this.lastWheel < WHEEL_PAUSE_MS) return;
      this.lastWheel = now;
      this.world.selectSlot(this.world.player.selected + Math.sign(pointer.deltaY));
    });

    const pause = () => this.pause();
    this.game.events.on(Phaser.Core.Events.BLUR, pause);
    this.game.events.on(Phaser.Core.Events.HIDDEN, pause);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.sounds.stopAll();
      this.game.events.off(Phaser.Core.Events.BLUR, pause);
      this.game.events.off(Phaser.Core.Events.HIDDEN, pause);
    });
  }

  private togglePause(isEscape: boolean): void {
    if (this.phase === 'running') this.pause();
    else if (this.phase === 'paused' || (this.phase === 'instructions' && isEscape)) this.run();
  }

  private useHotbarKey(key: string): void {
    const { selected, slots } = this.world.player;
    if (key === 'ArrowLeft') this.world.selectSlot(selected - 1);
    else if (key === 'ArrowRight') this.world.selectSlot(selected + 1);
    else if (key === 'ArrowDown') this.world.useSelected();
    else if (key === 'ArrowUp') this.world.dropSelected();
    const slot = Number(key) - 1;
    if (slot >= 0 && slot < slots.length) this.world.selectSlot(slot);
  }

  private readMovement(): Point {
    const { w, a, s, d } = this.keys;
    return {
      x: Number(d.isDown) - Number(a.isDown),
      y: Number(s.isDown) - Number(w.isDown),
    };
  }

  private drawMap(): void {
    const { floor, floorTiles, teleporters, walls } = this.level;
    // A blitter draws many copies of one picture very cheaply.
    const layers = floorTiles.map((tile) => this.add.blitter(0, 0, `tile-${tile}`).setDepth(DEPTH.floor));
    floor.forEach((row, y) => {
      [...row].forEach((index, x) => layers[Number(index)]!.create(x * TILE_SIZE, y * TILE_SIZE));
    });
    const bushes = this.add.blitter(0, 0, 'tile-wall').setDepth(DEPTH.walls);
    // Bushes are a little larger than a tile and overlap their neighbours.
    const margin = ((sprites['tile-wall'].w - 1) / 2) * TILE_SIZE;
    walls.forEach((row, y) => {
      [...row].forEach((tile, x) => {
        if (tile === '#') bushes.create(x * TILE_SIZE - margin, y * TILE_SIZE - margin);
      });
    });
    for (const { style, ends } of teleporters) {
      for (const end of ends) this.addPicture(`teleporter-${style}`, end, DEPTH.teleporters);
    }
  }

  private addPicture(name: SpriteName, { x, y }: Point, depth: number): Phaser.GameObjects.Image {
    const { w, h } = sprites[name];
    return this.add
      .image(x * TILE_SIZE, y * TILE_SIZE, name)
      .setDisplaySize(w * TILE_SIZE, h * TILE_SIZE)
      .setDepth(depth);
  }

  /** @param blend how far the current moment lies between the last two steps, from 0 to 1 */
  private draw(blend: number): void {
    const { player, factories, items, monsters, shots, time, vision } = this.world;
    this.player.setTexture(PLAYER_SPRITES[player.facing]).setFlipX(player.facing === 'right');
    this.place(this.player, player.body, blend);

    const present = new Set<string>();
    const show = (id: string, name: SpriteName, position: Point, depth: number) => {
      present.add(id);
      let picture = this.pictures.get(id);
      if (!picture) this.pictures.set(id, (picture = this.addPicture(name, position, depth)));
      return picture;
    };
    for (const { type, sprite } of factories) {
      show(`factory ${sprite.x} ${sprite.y}`, `factory-${type}`, sprite, DEPTH.factories);
    }
    for (const item of items) {
      const name = `${item.placed ? 'used' : 'item'}-${item.type}` as SpriteName;
      const picture = show(`item ${item.id}`, name, item, DEPTH.items);
      if (name === 'used-blade') picture.setRotation(time * SPIN);
    }
    for (const monster of monsters) {
      const picture = show(`monster ${monster.id}`, `monster-${monster.type}`, monster.body, DEPTH.monsters);
      picture.setFlipX(monster.facingRight !== monster.spec.facesRight);
      this.place(picture, monster.body, blend);
    }
    for (const { id, type, body, direction } of shots) {
      const picture = show(`shot ${id}`, `shot-${type}`, body, DEPTH.shots);
      picture.setRotation(type === 'axe' ? time * SPIN : Math.atan2(direction.y, direction.x));
      this.place(picture, body, blend);
    }
    for (const [id, picture] of this.pictures) {
      if (present.has(id)) continue;
      picture.destroy();
      this.pictures.delete(id);
    }

    const left = Math.round(this.camera.x * TILE_SIZE - SCREEN_WIDTH / 2);
    const top = Math.round(this.camera.y * TILE_SIZE - SCREEN_HEIGHT / 2);
    this.cameras.main.setScroll(left, top);
    this.screen.setTo(left, top, SCREEN_WIDTH, SCREEN_HEIGHT);
    this.hotbar.update(player, this.darkness.update(this.player, vision, this.screen));
    this.counter?.update(this.world);
    this.hints?.update(this.world, this.player, this.screen);
  }

  private place(picture: Phaser.GameObjects.Image, body: Body, blend: number): void {
    picture.setPosition(
      Phaser.Math.Linear(body.previousX, body.x, blend) * TILE_SIZE,
      Phaser.Math.Linear(body.previousY, body.y, blend) * TILE_SIZE,
    );
  }

  private followPlayer(seconds: number): void {
    const target = this.cameraTarget();
    const share = 1 - Math.exp(-CAMERA_SPEED * seconds);
    this.camera.x += (target.x - this.camera.x) * share;
    this.camera.y += (target.y - this.camera.y) * share;
  }

  /** The player's position, kept far enough from the edges that only the map is visible. */
  private cameraTarget(): Point {
    const { x, y } = this.world.player.body;
    const halfWidth = SCREEN_WIDTH / TILE_SIZE / 2;
    const halfHeight = SCREEN_HEIGHT / TILE_SIZE / 2;
    return {
      x: Phaser.Math.Clamp(x, halfWidth, this.level.width - halfWidth),
      y: Phaser.Math.Clamp(y, halfHeight, this.level.height - halfHeight),
    };
  }
}
