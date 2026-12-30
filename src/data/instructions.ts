export interface Figure {
  sprite: string;
  label: string;
}

/** Paragraphs and rows of pictures, in reading order. */
export type Instructions = (string | Figure[])[];

export const INSTRUCTIONS: Record<number, Instructions> = {
  1: [
    'Welcome to Maze Rush, a fast-paced, multi-level action video game. Here you will embark on a quest to save the world from a wave of fearless monsters.',
    'As you progress through the levels, you will face off against an ever-increasing horde of new monsters while also unlocking new weapons to kill them.',
    'Collect weapons dropped all over the maze by walking over them. All collected weapons show up in the inventory at the bottom of your screen. Scroll across the inventory, or press the left and right arrow keys, to select the desired weapon. Use the left click button or the down arrow key to activate the weapon. Use the right click button or the up arrow key to drop the weapon for future use.',
    [{ sprite: 'item-bomb', label: 'Bomb' }],
    'Destroy all Monster Factories and all existing monsters to proceed to the next level. Plant the bomb near the monster factories or any enemy. Sit back and watch as the bomb expands and blows off all enemy objects nearby after an interval of 1.5 seconds.',
    'The bar at the top shows how many factories and monsters are left. The round signs at the edges of the screen point to the factories you cannot see, and the golden one points to the nearest.',
    [
      { sprite: 'monster-rhino', label: 'Rhino' },
      { sprite: 'item-banana', label: 'Banana' },
      { sprite: 'factory-rhino', label: 'Rhino Factory' },
    ],
    'Level 1: You will encounter the powerful rhino, which you can easily kill using the slippery Banana skin.',
    'So what are you waiting for? Grab your controller and let the adventure begin!',
  ],
  2: [
    [
      { sprite: 'monster-wildSniffer', label: 'Wild Sniffer' },
      { sprite: 'item-blade', label: 'Blade' },
      { sprite: 'factory-wildSniffer', label: 'Wild Sniffer Factory' },
    ],
    'Level 2: This level unlocks the Wild Sniffer, a blind creature with a highly developed sense of smell. Look out for the trap to slay the wild beast.',
  ],
  3: [
    [
      { sprite: 'monster-goblin', label: 'Goblin' },
      { sprite: 'item-gun', label: 'Gun' },
      { sprite: 'factory-goblin', label: 'Goblin Factory' },
    ],
    'Level 3: The next monster in line is the sneaky goblin wielding a deadly axe. Use the gun to wipe them out.',
  ],
  4: [
    [
      { sprite: 'monster-spook', label: 'Spook' },
      { sprite: 'item-laserGun', label: 'Laser Gun' },
      { sprite: 'factory-spook', label: 'Spook Factory' },
    ],
    'Level 4: Beware of the Spooky ghost, which has the special ability to pass through walls. Unleash the bright laser beam to get rid of them.',
    [{ sprite: 'teleporter-blue', label: 'Teleporter' }],
    'This level also unlocks the Teleporters, which can instantly transport you to a safer haven (or to a Valley of Death).',
  ],
  5: [
    [
      { sprite: 'monster-raptorbot', label: 'Raptor Bot' },
      { sprite: 'item-blade', label: 'Blade' },
      { sprite: 'factory-raptorbot', label: 'Raptor Bot Factory' },
    ],
    'Level 5: Meet Raptorbot, the mechanical Robooo. It has the advanced capability of disabling all Teleporters while it chases you. Find the cutting-edge blade to terminate them.',
  ],
  6: [
    [
      { sprite: 'monster-undead', label: 'Undead' },
      { sprite: 'item-spell', label: 'Magic Spell' },
      { sprite: 'factory-undead', label: 'Undead Factory' },
    ],
    'Level 6: In the final showdown, you will face off against Undead, a sinister witch, capable of limiting your vision to a small circle. Splash the enchanted magic spell to finish her.',
  ],
};

/** Shown after winning the last level. */
export const FAREWELL = [
  'Congratulations on clearing all levels!',
  'Relax and take a deep breath. However, this end is just the beginning. We are working on more levels where brand new monsters await you.',
  'Till then, Good Bye!',
];
