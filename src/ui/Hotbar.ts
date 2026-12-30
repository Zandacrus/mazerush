import Phaser from 'phaser';
import { SCREEN_HEIGHT, SCREEN_WIDTH } from '../config';
import { HOTBAR_SLOTS } from '../data/items';
import type { Player } from '../sim/world';

/** The original places the hotbar on a canvas 800 units wide and shrinks it to 70%. */
const UNIT = SCREEN_WIDTH / 800;
const SCALE = UNIT * 0.7;
const CENTRE_X = SCREEN_WIDTH / 2 - 266.4 * UNIT;
const CENTRE_Y = SCREEN_HEIGHT / 2 + 189.4 * UNIT;
const SLOT_SPACING = 69.2 * SCALE;
const SLOT_SIZE = 75 * SCALE;
const SELECTED_SIZE = 82 * SCALE;
const ICON_SIZE = 30 * SCALE;
const BORDER_COLOUR = 0x121212;
/** Dark borders would disappear while an Undead turns the screen black. */
const BORDER_COLOUR_IN_THE_DARK = 0xffffff;

export class Hotbar {
  private readonly borders: Phaser.GameObjects.Image[] = [];
  private readonly icons: Phaser.GameObjects.Image[] = [];

  constructor(scene: Phaser.Scene, depth: number) {
    scene.add.image(CENTRE_X, CENTRE_Y, 'ui-hotbar').setScrollFactor(0).setDepth(depth);
    for (let slot = 0; slot < HOTBAR_SLOTS; slot++) {
      const x = CENTRE_X + (slot - (HOTBAR_SLOTS - 1) / 2) * SLOT_SPACING;
      this.icons.push(scene.add.image(x, CENTRE_Y, 'item-bomb').setScrollFactor(0).setDepth(depth + 1));
      this.borders.push(scene.add.image(x, CENTRE_Y, 'ui-slot').setScrollFactor(0));
    }
    this.borders.forEach((border) => border.setDepth(depth + 2));
  }

  update({ slots, selected }: Player, isDark: boolean): void {
    this.icons.forEach((icon, slot) => {
      const type = slots[slot];
      icon.setVisible(Boolean(type));
      if (type) icon.setTexture(`item-${type}`).setDisplaySize(ICON_SIZE, ICON_SIZE);
    });
    this.borders.forEach((border, slot) => {
      const isSelected = slot === selected;
      const size = isSelected ? SELECTED_SIZE : SLOT_SIZE;
      border.setTexture(isSelected ? 'ui-slot-selected' : 'ui-slot').setDisplaySize(size, size);
      border.setTint(isDark ? BORDER_COLOUR_IN_THE_DARK : BORDER_COLOUR);
    });
  }
}
