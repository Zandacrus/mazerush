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
    'Collect weapons dropped all over the maze by walking over them. All collected weapons show up in the inventory at the bottom of your screen. Scroll across the inventory to select the desired weapon and use the left click button to activate the weapon. Use the right click button to drop the weapon for future use.',
    [{ sprite: 'item-bomb', label: 'Bomb' }],
    'Destroy all Monster Factories and all existing monsters to proceed to the next level. Plant the bomb near the monster factories or any enemy. Sit back and watch as the bomb expands and blows off all enemy objects nearby after an interval of 1.5 seconds.',
    [
      { sprite: 'monster-rhino', label: 'Rhino' },
      { sprite: 'item-banana', label: 'Banana' },
      { sprite: 'factory-rhino', label: 'Rhino Factory' },
    ],
    'Level 1: You will encounter the powerful rhino, which you can easily kill using the slippery Banana skin.',
    'So what are you waiting for? Grab your controller and let the adventure begin!',
  ],
};
