export interface Card {
  sprite: string;
  name: string;
  text: string;
}

/** What a player needs to know before a level. */
export interface Guide {
  title: string;
  intro: string;
  /** Lists the keys, for the first level. */
  showControls?: boolean;
  /** Everything that is new in this level. */
  cards: Card[];
  tips: string[];
}

/** Keys that do the same thing, and what that is. */
export const CONTROLS: { keys: string[]; action: string }[] = [
  { keys: ['W', 'A', 'S', 'D'], action: 'Move' },
  { keys: ['←', '→', 'Mouse wheel'], action: 'Choose an item' },
  { keys: ['↓', 'Left click'], action: 'Use the item' },
  { keys: ['↑', 'Right click'], action: 'Put it down for later' },
  { keys: ['Esc', 'P'], action: 'Pause' },
];

export const INSTRUCTIONS: Record<number, Guide> = {
  1: {
    title: 'Level 1: Rhino',
    intro: 'Blow up every factory, then kill every monster that is left. If a monster touches you, you lose.',
    showControls: true,
    cards: [
      {
        sprite: 'item-bomb',
        name: 'Bomb',
        text: 'Use it right next to a factory, then run. After 1.5 seconds it destroys everything up to 1 tile away, even behind walls. That includes you!',
      },
      {
        sprite: 'factory-rhino',
        name: 'Factory',
        text: 'Replaces every monster you kill, so destroy it first. One bomb is enough.',
      },
      {
        sprite: 'monster-rhino',
        name: 'Rhino',
        text: 'Chases you as soon as it sees you, even from far away. You are faster: run, and hide behind walls.',
      },
      {
        sprite: 'item-banana',
        name: 'Banana skin',
        text: 'Use it to lay a trap, then lead a rhino over it. The rhino slides into a wall and dies. Keep out of its way!',
      },
    ],
    tips: [
      'Walk over an item to pick it up. You can carry 5, and new ones keep appearing in the maze.',
      'The bar at the top counts what is left. Signs at the edges point to factories; the golden one is nearest.',
    ],
  },
  2: {
    title: 'Level 2: Wild Sniffer',
    intro: 'A new monster that you cannot hide from, and the trap that stops it.',
    cards: [
      {
        sprite: 'monster-wildSniffer',
        name: 'Wild Sniffer',
        text: 'It is blind, but smells you through walls when you are within about 4 tiles. Do not hide: run until you are out of its range.',
      },
      {
        sprite: 'item-blade',
        name: 'Blade',
        text: 'Use it to lay a trap, then let the Wild Sniffer follow you over it. It kills on touch, but never hurts you.',
      },
    ],
    tips: [
      'Each trap works on its own kind of monster only. Others walk over it unharmed.',
      'A bomb kills every kind of monster, but save one for each factory.',
    ],
  },
  3: {
    title: 'Level 3: Goblin',
    intro: 'This one attacks from a distance, but now you can shoot back.',
    cards: [
      {
        sprite: 'monster-goblin',
        name: 'Goblin',
        text: 'Throws an axe at you whenever it sees you, and one hit kills. The axe flies straight, so step aside or get behind a wall.',
      },
      {
        sprite: 'item-gun',
        name: 'Gun',
        text: 'Has 3 shots and kills goblins only. It fires the way you are facing, not at the mouse, so turn towards the goblin first.',
      },
    ],
    tips: [
      'Line up with the goblin in a straight corridor, shoot, and step out of the way of its axe.',
      'Walls and other monsters stop your shots. A gun you put down keeps the shots it has left.',
    ],
  },
  4: {
    title: 'Level 4: Spook',
    intro: 'Walls no longer protect you, but there is a new way to escape.',
    cards: [
      {
        sprite: 'monster-spook',
        name: 'Spook',
        text: 'Floats straight through walls, and notices you through them within about 4 tiles. Keep moving: you are faster.',
      },
      {
        sprite: 'item-laserGun',
        name: 'Laser gun',
        text: 'Has 3 shots and kills Spooks only. It fires the way you are facing. Walls stop the beam, so wait until the Spook is in the open.',
      },
      {
        sprite: 'teleporter-blue',
        name: 'Teleporter',
        text: 'Step on it to jump to the other one. Step off and on again to go back. Monsters cannot follow you.',
      },
    ],
    tips: ['Look around as soon as you arrive: monsters may be waiting at the other end.'],
  },
  5: {
    title: 'Level 5: Raptorbot',
    intro: 'A much bigger maze, and a monster that cuts off your escape.',
    cards: [
      {
        sprite: 'monster-raptorbot',
        name: 'Raptorbot',
        text: 'Chases you when it sees you. All teleporters are switched off until it stops, so get out of its sight or trap it.',
      },
      {
        sprite: 'item-blade',
        name: 'Blade',
        text: 'The trap you know from the Wild Sniffer kills Raptorbots too. Use it, then lead the Raptorbot over it.',
      },
    ],
    tips: [
      'Follow the golden sign to the nearest factory and clear the maze one factory at a time.',
      'Carry different weapons, so that you are ready for whatever comes around the corner.',
    ],
  },
  6: {
    title: 'Level 6: Undead',
    intro: 'The last level. Every monster is here, together with a witch who takes away your sight.',
    cards: [
      {
        sprite: 'monster-undead',
        name: 'Undead',
        text: 'While she chases you, everything goes dark except a small circle around you. Get out of her sight, or kill her, and the light returns.',
      },
      {
        sprite: 'item-spell',
        name: 'Magic spell',
        text: 'Use it to lay a trap, then lead the Undead over it. It kills on touch, but never hurts you.',
      },
    ],
    tips: [
      'There can be 3 Undead at once, one more than of any other monster.',
      'The signs to the factories still show in the dark. Teleporters of the same colour are linked.',
    ],
  },
};

/** Shown after winning the last level. */
export const FAREWELL = [
  'Congratulations on clearing all levels!',
  'Relax and take a deep breath. However, this end is just the beginning. We are working on more levels where brand new monsters await you.',
  'Till then, Good Bye!',
];

/** Shown on the main menu until the borrowed pictures and sounds are replaced. */
export const THANKS =
  'Thank you to the artists and sound designers whose work appears in this prototype. Some pictures and sounds belong to their respective owners and will be replaced with original work.';
