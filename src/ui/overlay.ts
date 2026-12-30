import type { Instructions } from '../data/instructions';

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

export function showInstructions(content: Instructions, onStart: () => void): void {
  const text = element('div', 'text');
  text.tabIndex = 0;
  for (const block of content) {
    if (typeof block === 'string') {
      text.append(element('p', '', block));
      continue;
    }
    const figures = block.map(({ sprite, label }) => {
      const image = element('img', '');
      image.src = `/sprites/${sprite}.webp`;
      image.alt = '';
      return element('figure', '', image, element('figcaption', '', label));
    });
    text.append(element('div', 'figures', ...figures));
  }
  show('instructions', element('h1', '', 'Instructions'), text, button('Start', 'stone', onStart));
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
