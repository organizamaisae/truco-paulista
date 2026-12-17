import type { Card, Rank, Suit } from './types';

export const SUITS: readonly Suit[] = ['ouros', 'espadas', 'copas', 'paus'];

/** Ordem crescente de força no Truco Paulista. */
export const RANKS_BY_STRENGTH: readonly Rank[] = [4, 5, 6, 7, 12, 11, 13, 1, 2, 3];

export const RANK_STRENGTH: Record<Rank, number> = {
  4: 1,
  5: 2,
  6: 3,
  7: 4,
  12: 5,
  11: 6,
  13: 7,
  1: 8,
  2: 9,
  3: 10,
};

/** Hierarquia das manilhas: paus > copas > espadas > ouros. */
export const SUIT_STRENGTH: Record<Suit, number> = {
  ouros: 1,
  espadas: 2,
  copas: 3,
  paus: 4,
};

export const SUIT_SYMBOL: Record<Suit, string> = {
  ouros: '♦',
  espadas: '♠',
  copas: '♥',
  paus: '♣',
};

export const SUIT_COLOR: Record<Suit, 'red' | 'black'> = {
  ouros: 'red',
  copas: 'red',
  espadas: 'black',
  paus: 'black',
};

export const RANK_LABEL: Record<Rank, string> = {
  1: 'A',
  2: '2',
  3: '3',
  4: '4',
  5: '5',
  6: '6',
  7: '7',
  11: 'J',
  12: 'Q',
  13: 'K',
};

export const SUIT_LABEL: Record<Suit, string> = {
  ouros: 'Ouros',
  espadas: 'Espadas',
  copas: 'Copas',
  paus: 'Paus',
};

export function createDeck(): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    for (const rank of RANKS_BY_STRENGTH) {
      deck.push({ id: `${rank}-${suit}`, rank, suit });
    }
  }
  return deck;
}

export function shuffle<T>(source: readonly T[], rng: () => number = Math.random): T[] {
  const out = [...source];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

/** Retorna o valor da manilha (próximo da sequência cíclica). */
export function manilhaRankFor(vira: Card): Rank {
  const idx = RANKS_BY_STRENGTH.indexOf(vira.rank);
  const next = RANKS_BY_STRENGTH[(idx + 1) % RANKS_BY_STRENGTH.length];
  return next;
}

/** Força absoluta da carta. Manilhas pontuam acima de 100. */
export function cardStrength(card: Card, manilhaRank: Rank): number {
  if (card.rank === manilhaRank) {
    return 100 + SUIT_STRENGTH[card.suit];
  }
  return RANK_STRENGTH[card.rank];
}

export function isManilha(card: Card, manilhaRank: Rank | null): boolean {
  return manilhaRank !== null && card.rank === manilhaRank;
}