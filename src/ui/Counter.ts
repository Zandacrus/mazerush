import Phaser from 'phaser';
import { SCREEN_WIDTH } from '../config';
import type { LevelData, MonsterType } from '../data/levels';
import type { World } from '../sim/world';
import { FACTORY_ICON_ORIGIN_Y } from './icons';

const TOP = 16;
const HEIGHT = 68;
const PADDING = 18;
const ENTRY_WIDTH = 104;
/** Extra room for the wide factory picture and the line after it. */
const FACTORY_GAP = 34;
const FACTORY_WIDTH = 72;
const MONSTER_SIZE = 50;
const NONE_LEFT_ALPHA = 0.35;

interface Entry {
  icon: Phaser.GameObjects.Image;
  label: Phaser.GameObjects.Text;
}

/** The bar at the top: how many factories and how many monsters of each type are left. */
export class Counter {
  private readonly factories: Entry;
  private readonly monsters = new Map<MonsterType, Entry>();

  constructor(
    private readonly scene: Phaser.Scene,
    level: LevelData,
    private readonly depth: number,
  ) {
    const types = [...new Set(level.factories.map(({ type }) => type))];
    const width = (types.length + 1) * ENTRY_WIDTH + FACTORY_GAP + PADDING * 2;
    const left = (SCREEN_WIDTH - width) / 2;
    const monstersLeft = left + PADDING + ENTRY_WIDTH + FACTORY_GAP;
    const lineX = monstersLeft - 10;

    const panel = scene.add.graphics().setScrollFactor(0).setDepth(depth);
    panel.fillStyle(0x8d9484, 0.8).fillRoundedRect(left, TOP, width, HEIGHT, 14);
    panel.lineStyle(3, 0x121212, 0.9).strokeRoundedRect(left, TOP, width, HEIGHT, 14);
    panel.lineBetween(lineX, TOP + 12, lineX, TOP + HEIGHT - 12);

    this.factories = this.addEntry(left + PADDING + 6, 'factory-rhino', 10);
    const { icon } = this.factories;
    icon.setOrigin(0.5, FACTORY_ICON_ORIGIN_Y).setScale(FACTORY_WIDTH / icon.width);
    types.forEach((type, index) => {
      const entry = this.addEntry(monstersLeft + index * ENTRY_WIDTH, `monster-${type}`);
      entry.icon.setScale(MONSTER_SIZE / Math.max(entry.icon.width, entry.icon.height));
      this.monsters.set(type, entry);
    });
  }

  update({ factories, monsters }: World): void {
    this.show(this.factories, factories.length);
    for (const [type, entry] of this.monsters) {
      this.show(entry, monsters.filter((monster) => monster.type === type).length);
    }
  }

  private addEntry(x: number, picture: string, gap = 0): Entry {
    const y = TOP + HEIGHT / 2;
    const style = { fontFamily: 'Liberation Sans, Arial, sans-serif', fontSize: '38px', fontStyle: 'bold' };
    return {
      icon: this.scene.add.image(x + 34, y, picture).setScrollFactor(0).setDepth(this.depth),
      label: this.scene.add
        .text(x + 82 + gap, y, '', style)
        .setStroke('#121212', 7)
        .setOrigin(0.5)
        .setScrollFactor(0)
        .setDepth(this.depth),
    };
  }

  private show({ icon, label }: Entry, count: number): void {
    label.setText(String(count));
    const alpha = count > 0 ? 1 : NONE_LEFT_ALPHA;
    icon.setAlpha(alpha);
    label.setAlpha(alpha);
  }
}
