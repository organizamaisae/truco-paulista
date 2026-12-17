import { RANK_LABEL, SUIT_COLOR, SUIT_LABEL, SUIT_SYMBOL } from '../game/deck';
import type { Card, Rank, Suit } from '../game/types';
import { h, type VNode } from './dom';

export type CardSize = 'normal' | 'small' | 'tiny';

export interface CardViewOptions {
  key: string;
  faceDown?: boolean;
  small?: boolean;
  tiny?: boolean;
  manilha?: boolean;
  playable?: boolean;
  className?: string;
  onClick?: () => void;
}

export function cardView(card: Card, opts: CardViewOptions): VNode {
  const {
    key,
    faceDown = false,
    small = false,
    tiny = false,
    manilha = false,
    playable = false,
    className,
    onClick,
  } = opts;

  if (faceDown) {
    return cardBack(key, tiny ? 'tiny' : small ? 'small' : 'normal');
  }

  const label = RANK_LABEL[card.rank];
  const symbol = SUIT_SYMBOL[card.suit];
  const color = SUIT_COLOR[card.suit];
  const isFace = card.rank === 11 || card.rank === 12 || card.rank === 13;

  const classes = ['card'];
  if (small) classes.push('card--small');
  if (tiny) classes.push('card--tiny');
  if (manilha) classes.push('is-manilha');
  if (playable) classes.push('is-playable');
  if (className) classes.push(className);

  const attrs: Record<string, string | undefined> = {
    class: classes.join(' '),
    'data-suit': card.suit,
    'data-color': color,
    'data-card-id': card.id,
    role: playable ? 'button' : undefined,
    tabindex: playable ? '0' : undefined,
    'aria-label': `${label} de ${SUIT_LABEL[card.suit]}${manilha ? ' (manilha)' : ''}`,
  };

  const handlers: Record<string, (ev: Event) => void> = {};
  if (playable && onClick) {
    handlers.click = () => onClick();
    handlers.keydown = (ev) => {
      const kev = ev as KeyboardEvent;
      if (kev.key === 'Enter' || kev.key === ' ') {
        kev.preventDefault();
        onClick();
      }
    };
  }

  return h(
    'div',
    { key, attrs, on: handlers },
    h(
      'span',
      { attrs: { class: 'card-corner tl' } },
      h('b', { attrs: { class: 'corner-rank' } }, label),
      h('i', { attrs: { class: 'corner-suit' } }, symbol),
    ),
    h(
      'span',
      { attrs: { class: 'card-center' } },
      isFace ? h('b', { attrs: { class: 'card-figure' } }, label) : null,
      h(
        'i',
        { attrs: { class: isFace ? 'card-suit-small' : 'card-suit-big' } },
        symbol,
      ),
    ),
    h(
      'span',
      { attrs: { class: 'card-corner br' } },
      h('b', { attrs: { class: 'corner-rank' } }, label),
      h('i', { attrs: { class: 'corner-suit' } }, symbol),
    ),
  );
}

export function cardBack(key: string, size: CardSize = 'small'): VNode {
  const classes = ['card', 'card-back'];
  if (size === 'small') classes.push('card--small');
  if (size === 'tiny') classes.push('card--tiny');
  return h('div', {
    key,
    attrs: { class: classes.join(' '), 'aria-hidden': 'true' },
  });
}

export function deckStackView(keyPrefix: string): VNode {
  const layers: VNode[] = [];
  for (let i = 0; i < 6; i += 1) {
    layers.push(
      h('div', {
        key: `${keyPrefix}-${i}`,
        attrs: { class: 'deck-layer' },
      }),
    );
  }
  return h('div', { attrs: { class: 'deck-stack' } }, ...layers);
}

export function mockCard(rank: Rank, suit: Suit, suffix = ''): Card {
  return {
    id: `mock-${suffix}-${rank}-${suit}`,
    rank,
    suit,
  };
}