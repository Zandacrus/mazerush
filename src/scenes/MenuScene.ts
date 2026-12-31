import Phaser from 'phaser';
import { showMenu } from '../ui/overlay';

/** The first screen. It is plain HTML, like the other screens on top of the game. */
export class MenuScene extends Phaser.Scene {
  constructor() {
    super('Menu');
  }

  create(): void {
    showMenu(() => this.scene.start('Game', { level: 1 }));
  }
}
