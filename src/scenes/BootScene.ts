import Phaser from 'phaser';
import { SCREEN_HEIGHT, SCREEN_WIDTH } from '../config';
import { LEVELS } from '../data/levels';
import { SOUNDS } from '../data/sounds';
import sprites from '../data/sprites.json';

const UI_IMAGES = ['ui-hotbar', 'ui-slot', 'ui-slot-selected'];

/** Loads every picture and sound, then shows the main menu. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload(): void {
    this.add
      .text(SCREEN_WIDTH / 2, SCREEN_HEIGHT / 2, 'Loading…', { fontFamily: 'Arial, sans-serif', fontSize: '48px' })
      .setOrigin(0.5);
    this.load.setPath('sprites/');
    for (const name of [...Object.keys(sprites), ...UI_IMAGES]) this.load.image(name, `${name}.webp`);
    this.load.setPath('audio/');
    for (const name of SOUNDS) this.load.audio(name, `${name}.mp3`);
  }

  create(): void {
    // For testing, ?level=4 in the address starts at that level.
    const wanted = Number(new URLSearchParams(window.location.search).get('level'));
    if (LEVELS.some(({ id }) => id === wanted)) this.scene.start('Game', { level: wanted });
    else this.scene.start('Menu');
  }
}
