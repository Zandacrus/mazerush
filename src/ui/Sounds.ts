import Phaser from 'phaser';
import type { MonsterType } from '../data/levels';
import { volumeOf, type Sound } from '../data/sounds';
import type { Monster } from '../sim/monster';

const FADE_MS = 300;

/** Plays the sounds of one level. */
export class Sounds {
  private music?: Phaser.Sound.BaseSound;
  /** One sound per type of monster, however many of them are chasing. */
  private readonly chases = new Map<MonsterType, Phaser.Sound.BaseSound>();

  constructor(private readonly scene: Phaser.Scene) {}

  play(sound: Sound): void {
    // Before the first click browsers hold sounds back, and would then play them all at once.
    if (!this.scene.sound.locked) this.scene.sound.play(sound, { volume: volumeOf(sound) });
  }

  /** Starts a monster's sound when it sees the player, and ends it when it gives up or dies. */
  followChases(monsters: Monster[]): void {
    for (const { seesPlayer, type } of monsters) {
      if (seesPlayer && !this.chases.has(type)) this.chases.set(type, this.loop(`${type}-chase`));
    }
    for (const [type, sound] of this.chases) {
      if (monsters.some((monster) => monster.type === type && monster.chasing)) continue;
      this.chases.delete(type);
      this.fadeOut(sound);
    }
  }

  pause(): void {
    this.scene.sound.pauseAll();
  }

  /** Continues after a pause, or starts the music of a new level. */
  resume(): void {
    this.scene.sound.resumeAll();
    this.music ??= this.loop('music');
  }

  /** Ends the music and the chases, but lets short sounds finish. */
  stopLoops(): void {
    for (const sound of [this.music, ...this.chases.values()]) if (sound) this.fadeOut(sound);
    this.music = undefined;
    this.chases.clear();
  }

  stopAll(): void {
    this.scene.sound.removeAll();
  }

  private loop(sound: Sound): Phaser.Sound.BaseSound {
    const looping = this.scene.sound.add(sound, { volume: volumeOf(sound), loop: true });
    looping.play();
    return looping;
  }

  private fadeOut(sound: Phaser.Sound.BaseSound): void {
    this.scene.tweens.add({ targets: sound, volume: 0, duration: FADE_MS, onComplete: () => sound.destroy() });
  }
}
