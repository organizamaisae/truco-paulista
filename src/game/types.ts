/** Naipe de uma carta do baralho paulista. */
export type Suit = 'ouros' | 'espadas' | 'copas' | 'paus';

/** Valores possíveis no baralho paulista (40 cartas). */
export type Rank = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 11 | 12 | 13;

/** Jogador / time (1v1). */
export type PlayerId = 'human' | 'ai';

export interface Card {
  readonly id: string;
  readonly rank: Rank;
  readonly suit: Suit;
}

export interface TrickPlay {
  readonly player: PlayerId;
  readonly card: Card;
}

export interface Trick {
  readonly index: number;
  readonly plays: readonly TrickPlay[];
  /** `null` representa rodada empatada (parda). */
  readonly winner: PlayerId | null;
}

/**
 * 0 = mão vale 1 ponto (sem truco)
 * 1 = truco (3) · 2 = seis (6) · 3 = nove (9) · 4 = doze (12)
 */
export type BetLevel = 0 | 1 | 2 | 3 | 4;

export type HandReason = 'mao' | 'truco' | 'seis' | 'nove' | 'doze' | 'correu' | 'melou';

export interface HandSummary {
  readonly handNumber: number;
  readonly winner: PlayerId | null;
  readonly points: number;
  readonly reason: HandReason;
  readonly betLevel: BetLevel;
  readonly tricks: readonly Trick[];
}

export type Phase = 'idle' | 'playing' | 'bet-response' | 'hand-over' | 'match-over';

export interface PendingBet {
  readonly by: PlayerId;
  readonly level: BetLevel;
}

export interface GameState {
  handId: number;
  handNumber: number;
  scores: Record<PlayerId, number>;
  mano: PlayerId;
  vira: Card | null;
  manilhaRank: Rank | null;
  hands: Record<PlayerId, Card[]>;
  tricks: Trick[];
  currentTrick: TrickPlay[];
  trickLeader: PlayerId;
  turn: PlayerId | null;
  betLevel: BetLevel;
  /** Valor inicial da mão em salas "Valendo 3", "Valendo 6", etc. */
  startBetLevel: BetLevel;
  pendingBet: PendingBet | null;
  phase: Phase;
  lastSummary: HandSummary | null;
  history: HandSummary[];
  manoDeOnze: PlayerId | null;
  matchWinner: PlayerId | null;
  pendingReplay: boolean;
}