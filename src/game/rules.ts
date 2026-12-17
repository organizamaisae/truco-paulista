import type { BetLevel, HandReason, PlayerId, Trick } from './types';

export const MAX_SCORE = 12;

/** Valor da mão em pontos por nível de aposta. */
export const BET_VALUES: readonly number[] = [1, 3, 6, 9, 12];

/** Rótulos dos níveis de aposta. */
export const BET_LABELS: readonly string[] = ['Mão', 'Truco', 'Seis', 'Nove', 'Doze'];

export function betReason(level: BetLevel): HandReason {
  switch (level) {
    case 0:
      return 'mao';
    case 1:
      return 'truco';
    case 2:
      return 'seis';
    case 3:
      return 'nove';
    case 4:
      return 'doze';
  }
}

export interface HandResolution {
  finished: boolean;
  winner: PlayerId | null;
  /** Mão "melou" (todas as rodadas empatadas). */
  isVoid: boolean;
}

/**
 * Regras de encerramento da mão (Truco Paulista):
 *  - Vence quem fizer 2 rodadas.
 *  - 1ª empata + 2ª decide → quem venceu a 2ª leva.
 *  - 1ª decidida + 2ª empata → quem venceu a 1ª leva.
 *  - 1ª e 2ª empatadas → 3ª decide.
 *  - 1-1 e 3ª empata → leva quem venceu a 1ª.
 *  - 3 rodadas empatadas → mão "melou" (reembaralha, mesmo valor).
 */
export function resolveHand(tricks: readonly Trick[]): HandResolution {
  const winners = tricks.map((t) => t.winner);
  const n = winners.length;

  if (n < 2) return { finished: false, winner: null, isVoid: false };

  if (n === 2) {
    const [a, b] = winners;
    if (a !== null && b !== null) {
      if (a === b) return { finished: true, winner: a, isVoid: false };
      return { finished: false, winner: null, isVoid: false };
    }
    if (a !== null) return { finished: true, winner: a, isVoid: false };
    if (b !== null) return { finished: true, winner: b, isVoid: false };
    return { finished: false, winner: null, isVoid: false };
  }

  const [a, b, c] = winners;
  if (c !== null) return { finished: true, winner: c, isVoid: false };
  if (a !== null && b !== null) return { finished: true, winner: a, isVoid: false };
  if (a !== null) return { finished: true, winner: a, isVoid: false };
  if (b !== null) return { finished: true, winner: b, isVoid: false };
  return { finished: true, winner: null, isVoid: true };
}