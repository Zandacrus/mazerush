import Phaser from 'phaser';
import { SCREEN_HEIGHT, SCREEN_WIDTH } from '../config';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    this.add
      .text(SCREEN_WIDTH / 2, SCREEN_HEIGHT / 2, 'MAZE RUSH', {
        fontFamily: '"Liberation Sans", Arial, sans-serif',
        fontSize: '96px',
        color: '#ffffff',
      })
      .setOrigin(0.5);
  }
}
