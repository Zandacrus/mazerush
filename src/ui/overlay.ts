import { CONTROLS, INSTRUCTIONS, type Card } from '../data/instructions';
import type { LevelData } from '../data/levels';
import { MONSTERS } from '../data/monsters';

/** The screens on top of the game. They are plain HTML, so text wraps, scrolls and stays sharp. */
type Screen = 'instructions' | 'pause' | 'won' | 'lost';

const root = document.querySelector<HTMLElement>('#overlay')!;

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  node.append(...children);
  return node;
}

function button(label: string, style: string, onClick: () => void): HTMLButtonElement {
  const node = element('button', style, label);
  node.type = 'button';
  node.addEventListener('click', onClick);
  return node;
}

function show(screen: Screen, ...children: Node[]): void {
  root.className = screen;
  root.replaceChildren(...children);
  root.hidden = false;
  // Lets Enter or Space press the main button.
  root.querySelector('button')?.focus();
}

export function hideOverlay(): void {
  root.hidden = true;
  root.replaceChildren();
}

function picture(sprite: string): HTMLImageElement {
  const image = element('img', sprite.startsWith('factory-') ? 'factory' : '');
  image.src = `/sprites/${sprite}.webp`;
  image.alt = '';
  return image;
}

function controlsList(): HTMLElement {
  const rows = CONTROLS.map(({ keys, action }) =>
    element('div', '', element('span', '', ...keys.map((key) => element('kbd', '', key))), action),
  );
  return element('div', 'controls', ...rows);
}

/** Reminds the player which weapon kills the monsters that earlier levels introduced. */
function weaponList({ factories }: LevelData, cards: Card[]): HTMLElement | null {
  const known = [...new Set(factories.map(({ type }) => type))].filter(
    (type) => !cards.some(({ sprite }) => sprite === `monster-${type}`),
  );
  if (known.length === 0) return null;
  const pairs = known.map((type) =>
    element('span', 'pair', picture(`item-${MONSTERS[type].weapon}`), 'kills', picture(`monster-${type}`)),
  );
  return element('div', 'weapons', element('b', '', 'Also here:'), ...pairs);
}

export function showInstructions(level: LevelData, onStart: () => void): void {
  const { title, intro, showControls, cards, tips } = INSTRUCTIONS[level.id]!;
  const text = element('div', 'text', element('p', 'intro', intro));
  text.tabIndex = 0;
  if (showControls) text.append(controlsList());
  const cardList = cards.map(({ sprite, name, text: about }) =>
    element('div', 'card', picture(sprite), element('p', '', element('b', '', name), about)),
  );
  text.append(element('div', 'cards', ...cardList));
  const weapons = weaponList(level, cards);
  if (weapons) text.append(weapons);
  text.append(element('ul', '', ...tips.map((tip) => element('li', '', tip))));
  show('instructions', element('h1', '', title), text, button('Start', 'stone', onStart));
}

export function showPause(onResume: () => void): void {
  show('pause', element('div', 'panel', element('h1', '', 'MAZE RUSH'), button('Resume', 'stone', onResume)));
}

interface EndOptions {
  onAgain: () => void;
  onNext?: () => void;
  message?: string[];
}

export function showEnd(result: 'won' | 'lost', { onAgain, onNext, message = [] }: EndOptions): void {
  const buttons = [button('Play Again', 'again', onAgain)];
  if (onNext) buttons.unshift(button('Next Level', 'next', onNext));
  show(
    result,
    element('h1', '', result === 'won' ? 'You Won!' : 'You Lost!'),
    ...(message.length > 0 ? [element('div', 'message', ...message.map((line) => element('p', '', line)))] : []),
    element('div', 'buttons', ...buttons),
  );
}
