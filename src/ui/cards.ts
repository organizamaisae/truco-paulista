import { RANK_LABEL, SUIT_COLOR, SUIT_SYMBOL } from '../game/deck';
import type { Card } from '../game/types';
import { h, type VNode } from './dom';

export interface CardViewOptions {
  key: string;
  faceDown?: boolean;
  small?: boolean;
  manilha?: boolean;
  playable?: boolean;
  onClick?: () => void;
}

export function cardView(card: Card, opts: CardViewOptions): VNode {
  const { key, faceDown = false, small = false, manilha = false, playable = false, onClick } = opts;

  if (faceDown) {
    return h('div', {
      key,
      attrs: {
        class: `card card-back${small ? ' card--small' : ''}`,
        'aria-hidden': 'true',
      },
    });
  }

  const label = RANK_LABEL[card.rank];
  const symbol = SUIT_SYMBOL[card.suit];
  const color = SUIT_COLOR[card.suit];

  const classes = ['card'];
  if (small) classes.push('card--small');
  if (manilha) classes.push('is-manilha');
  if (playable) classes.push('is-playable');

  const attrs: Record<string, string | undefined> = {
    class: classes.join(' '),
    'data-suit': card.suit,
    'data-color': color,
    'data-card-id': card.id,
    role: playable ? 'button' : undefined,
    tabindex: playable ? '0' : undefined,
    'aria-label': `${label} de ${card.suit}${manilha ? ' (manilha)' : ''}`,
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
    h('span', { attrs: { class: 'card-center' } }, symbol),
    h(
      'span',
      { attrs: { class: 'card-corner br' } },
      h('b', { attrs: { class: 'corner-rank' } }, label),
      h('i', { attrs: { class: 'corner-suit' } }, symbol),
    ),
  );
}

export function cardBack(key: string, small = true): VNode {
  return h('div', {
    key,
    attrs: { class: `card card-back${small ? ' card--small' : ''}`, 'aria-hidden': 'true' },
  });
}