import { cardStrength } from '../game/deck';
import { BET_VALUES, MAX_SCORE } from '../game/rules';
import type { BetLevel, Card, GameState, PlayerId, Rank } from '../game/types';
import { RANK_STRENGTH } from '../game/deck';

export type Difficulty = 'facil' | 'normal' | 'dificil';

const SUIT_RANK: Record<Card['suit'], number> = {
  ouros: 0,
  espadas: 1,
  copas: 2,
  paus: 3,
};

function other(p: PlayerId): PlayerId {
  return p === 'human' ? 'ai' : 'human';
}

function tricksWonBy(state: GameState, p: PlayerId): number {
  return state.tricks.filter((t) => t.winner === p).length;
}

function tricksLostBy(state: GameState, p: PlayerId): number {
  return state.tricks.filter((t) => t.winner === other(p)).length;
}

/** Valor heurístico 0..1 de uma carta. */
export function cardValue(card: Card, manilhaRank: Rank): number {
  if (card.rank === manilhaRank) {
    return 0.8 + SUIT_RANK[card.suit] * 0.0667;
  }
  return ((RANK_STRENGTH[card.rank] - 1) / 9) * 0.72;
}

export function handPower(cards: readonly Card[], manilhaRank: Rank): number {
  if (cards.length === 0) return 0;
  let sum = 0;
  for (const c of cards) sum += cardValue(c, manilhaRank);
  return sum / cards.length;
}

function jitter(difficulty: Difficulty): number {
  const amp = difficulty === 'facil' ? 0.12 : difficulty === 'dificil' ? 0.02 : 0.06;
  return (Math.random() - 0.5) * 2 * amp;
}

/** Escolhe a carta da IA. */
export function aiChooseCard(state: GameState): string {
  const hand = state.hands.ai;
  if (hand.length === 0) throw new Error('IA sem cartas.');
  const manilha = state.manilhaRank as Rank;

  const sorted = [...hand].sort((a, b) => cardStrength(a, manilha) - cardStrength(b, manilha));
  const lowest = sorted[0];
  const strongest = sorted[sorted.length - 1];

  const trickIndex = state.tricks.length; // 0, 1, 2
  const won = tricksWonBy(state, 'ai');
  const lost = tricksLostBy(state, 'ai');

  const oppPlay = state.currentTrick.find((p) => p.player === 'human');

  if (!oppPlay) {
    if (trickIndex === 0) return lowest.id;
    if (trickIndex === 1 && won > 0) return strongest.id;
    if (trickIndex === 1 && lost > 0) return strongest.id;
    return strongest.id;
  }

  const oppStrength = cardStrength(oppPlay.card, manilha);

  let winnerCard: Card | null = null;
  for (const c of sorted) {
    if (cardStrength(c, manilha) > oppStrength) {
      winnerCard = c;
      break;
    }
  }

  if (winnerCard) {
    if (trickIndex === 0) {
      const oppIsManilha = oppPlay.card.rank === manilha;
      const winIsManilha = winnerCard.rank === manilha;
      if (!oppIsManilha && winIsManilha && RANK_STRENGTH[oppPlay.card.rank] < 8) {
        return lowest.id;
      }
    }
    return winnerCard.id;
  }

  return lowest.id;
}

/** Decide se a IA pede truco/seis/nove/doze. */
export function aiShouldCallBet(state: GameState, difficulty: Difficulty): boolean {
  if (state.phase !== 'playing' || state.turn !== 'ai') return false;
  if (state.manoDeOnze !== null) return false;
  if (state.betLevel >= 4) return false;
  if (state.pendingBet !== null) return false;

  const manilha = state.manilhaRank as Rank;
  const power = handPower(state.hands.ai, manilha);
  const won = tricksWonBy(state, 'ai');
  const lost = tricksLostBy(state, 'ai');
  const effective = power + won * 0.28 - lost * 0.25 + jitter(difficulty);

  const thresholds: Record<Difficulty, number[]> = {
    facil: [0.62, 0.78, 0.88, 0.95],
    normal: [0.56, 0.72, 0.83, 0.92],
    dificil: [0.52, 0.68, 0.79, 0.88],
  };
  let threshold = thresholds[difficulty][state.betLevel] ?? 0.95;

  const oppScore = state.scores.human;
  const nextValue = BET_VALUES[state.betLevel + 1];
  if (oppScore + nextValue >= MAX_SCORE) {
    threshold += 0.15;
  }

  return effective >= threshold;
}

/** Decide se a IA aceita ou corre do pedido do jogador. */
export function aiShouldAccept(
  state: GameState,
  level: BetLevel,
  difficulty: Difficulty,
): boolean {
  const manilha = state.manilhaRank as Rank;
  const power = handPower(state.hands.ai, manilha);
  const won = tricksWonBy(state, 'ai');
  const lost = tricksLostBy(state, 'ai');
  let effective = power + won * 0.28 - lost * 0.25 + jitter(difficulty);

  const base: Record<Difficulty, number[]> = {
    facil: [0, 0.38, 0.52, 0.62, 0.72],
    normal: [0, 0.32, 0.45, 0.56, 0.66],
    dificil: [0, 0.28, 0.4, 0.5, 0.6],
  };
  let threshold = base[difficulty][level] ?? 0.7;

  const caller = state.pendingBet?.by ?? 'human';
  const callerScore = state.scores[caller];
  const runPoints = BET_VALUES[Math.max(0, level - 1)];
  if (callerScore + runPoints >= MAX_SCORE) {
    threshold = Math.max(0, threshold - 0.25);
  }

  const acceptPoints = BET_VALUES[level];
  if (state.scores.ai + acceptPoints >= MAX_SCORE) {
    threshold = Math.max(0, threshold - 0.1);
    effective += 0.05;
  }

  return effective >= threshold;
}