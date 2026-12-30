import Phaser from 'phaser';
import { TILE_SIZE } from '../config';
import type { World } from '../sim/world';
import { placeHints } from './hintPlacement';
import { FACTORY_ICON_ORIGIN_Y } from './icons';

const RADIUS = 36;
/** Distance from the centre to the pointy end. */
const REACH = 58;
const RIM = 5;
const ICON_WIDTH = 60;
const NEAREST_SCALE = 1.25;
/** Hints float back and forth towards the factory. */
const FLOAT_DISTANCE = 6;
const FLOAT_SPEED = 5;

/** Round signs at the edge of the screen, each with a tip pointing at a factory that is out of sight. */
export class FactoryHints {
  private readonly hints = new Map<string, { bubble: Phaser.GameObjects.Image; icon: Phaser.GameObjects.Image }>();

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly depth: number,
  ) {
    drawBubble(scene, 'hint', '#f4f4ec');
    drawBubble(scene, 'hint-nearest', '#ffc21a');
  }

  /**
   * @param player in pixels on the map
   * @param screen the part of the map on the screen, in pixels
   */
  update({ factories, time, vision }: World, player: Phaser.Types.Math.Vector2Like, screen: Phaser.Geom.Rectangle): void {
    const toScreen = (x: number, y: number) => ({ x: x - screen.left, y: y - screen.top });
    const targets = factories.map(({ sprite }) => toScreen(sprite.x * TILE_SIZE, sprite.y * TILE_SIZE));
    const places = placeHints(toScreen(player.x!, player.y!), targets, vision * TILE_SIZE);
    for (const { bubble, icon } of this.hints.values()) {
      bubble.setVisible(false);
      icon.setVisible(false);
    }
    factories.forEach(({ type, sprite }, index) => {
      const place = places[index];
      if (!place) return;
      const { bubble, icon } = this.hintFor(`${sprite.x} ${sprite.y}`, `factory-${type}`);
      const float = Math.sin(time * FLOAT_SPEED) * FLOAT_DISTANCE;
      const x = place.x + Math.cos(place.angle) * float;
      const y = place.y + Math.sin(place.angle) * float;
      const scale = place.nearest ? NEAREST_SCALE : 1;
      const depth = this.depth + (place.nearest ? 0.5 : 0);
      bubble.setTexture(place.nearest ? 'hint-nearest' : 'hint').setRotation(place.angle);
      bubble.setPosition(x, y).setScale(scale / 2).setDepth(depth).setVisible(true);
      icon.setPosition(x, y).setScale((ICON_WIDTH / icon.width) * scale).setDepth(depth + 0.1).setVisible(true);
    });
  }

  private hintFor(id: string, picture: string) {
    let hint = this.hints.get(id);
    if (!hint) {
      const bubble = this.scene.add.image(0, 0, 'hint').setScrollFactor(0);
      const icon = this.scene.add.image(0, 0, picture).setScrollFactor(0).setOrigin(0.5, FACTORY_ICON_ORIGIN_Y);
      this.hints.set(id, (hint = { bubble, icon }));
    }
    return hint;
  }
}

/** Creates the picture of a disc with a tip to the right, at twice its size so that it stays sharp. */
function drawBubble(scene: Phaser.Scene, name: string, colour: string): void {
  // Pictures outlive the scene, so they are still there in the next level.
  if (scene.textures.exists(name)) return;
  const size = (REACH + 4) * 4;
  const texture = scene.textures.createCanvas(name, size, size)!;
  const { context } = texture;
  context.translate(size / 2, size / 2);
  context.scale(2, 2);
  // The sides of the tip touch the disc without a corner.
  const angle = Math.acos(RADIUS / REACH);
  context.beginPath();
  context.arc(0, 0, RADIUS, angle, -angle);
  context.lineTo(REACH, 0);
  context.closePath();
  context.fillStyle = colour;
  context.fill();
  context.lineWidth = 3;
  context.strokeStyle = '#121212';
  context.lineJoin = 'round';
  context.stroke();
  context.beginPath();
  context.arc(0, 0, RADIUS - RIM, 0, Math.PI * 2);
  context.fillStyle = '#bcc7a4';
  context.fill();
  texture.refresh();
}
