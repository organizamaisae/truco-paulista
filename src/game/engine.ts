import { cardStrength, createDeck, manilhaRankFor, shuffle } from './deck';
import { BET_VALUES, MAX_SCORE, betReason, resolveHand } from './rules';
import type {
  BetLevel,
  Card,
  GameState,
  HandReason,
  HandSummary,
  PlayerId,
  Rank,
  Trick,
  TrickPlay,
} from './types';

const OTHER: Record<PlayerId, PlayerId> = { human: 'ai', ai: 'human' };
const HISTORY_LIMIT = 30;

export function createGameState(
  initialScores?: Partial<Record<PlayerId, number>>,
  startBetLevel: BetLevel = 0,
): GameState {
  return {
    handId: 0,
    handNumber: 0,
    scores: {
      human: initialScores?.human ?? 0,
      ai: initialScores?.ai ?? 0,
    },
    mano: 'human',
    vira: null,
    manilhaRank: null,
    hands: { human: [], ai: [] },
    tricks: [],
    currentTrick: [],
    trickLeader: 'human',
    turn: null,
    betLevel: 0,
    startBetLevel,
    pendingBet: null,
    phase: 'idle',
    lastSummary: null,
    history: [],
    manoDeOnze: null,
    matchWinner: null,
    pendingReplay: false,
  };
}

export function trickWinner(plays: readonly TrickPlay[], manilhaRank: Rank): PlayerId | null {
  if (plays.length < 2) return null;
  const [first, second] = plays;
  const sa = cardStrength(first.card, manilhaRank);
  const sb = cardStrength(second.card, manilhaRank);
  if (sa === sb) return null;
  return sa > sb ? first.player : second.player;
}

export function startHand(state: GameState): void {
  if (state.phase === 'match-over') return;

  const replay = state.pendingReplay;
  state.pendingReplay = false;

  state.handId += 1;
  state.tricks = [];
  state.currentTrick = [];
  state.pendingBet = null;
  state.lastSummary = null;
  state.turn = null;

  if (!replay) {
    state.handNumber += 1;
    state.mano = state.handNumber % 2 === 1 ? 'human' : 'ai';
  }

  const hScore = state.scores.human;
  const aScore = state.scores.ai;
  state.manoDeOnze = hScore === 11 ? 'human' : aScore === 11 ? 'ai' : null;

  if (state.manoDeOnze !== null) {
    state.betLevel = 0;
  } else if (!replay) {
    state.betLevel = state.startBetLevel;
  }
  // Em caso de "melou" (replay), mantém o valor atual da mão.

  const deck = shuffle(createDeck());
  const vira = deck[0];
  const manilha = manilhaRankFor(vira);

  state.vira = vira;
  state.manilhaRank = manilha;
  state.hands.human = sortByStrength([deck[1], deck[2], deck[3]], manilha);
  state.hands.ai = [deck[4], deck[5], deck[6]];

  state.trickLeader = state.mano;
  state.turn = state.mano;
  state.phase = 'playing';
}

function sortByStrength(cards: readonly Card[], manilha: Rank): Card[] {
  return [...cards].sort((a, b) => cardStrength(a, manilha) - cardStrength(b, manilha));
}

export function playCard(state: GameState, player: PlayerId, cardId: string): string | null {
  if (state.phase !== 'playing') return 'Não é possível jogar agora.';
  if (state.turn !== player) return 'Não é a sua vez.';

  const hand = state.hands[player];
  const idx = hand.findIndex((c) => c.id === cardId);
  if (idx < 0) return 'Carta indisponível.';

  const [card] = hand.splice(idx, 1);
  state.currentTrick.push({ player, card });

  if (state.currentTrick.length === 2) {
    const winner = trickWinner(state.currentTrick, state.manilhaRank as Rank);
    const trick: Trick = {
      index: state.tricks.length + 1,
      plays: [...state.currentTrick],
      winner,
    };
    state.tricks.push(trick);
    state.currentTrick = [];

    const res = resolveHand(state.tricks);
    if (res.finished) {
      if (res.isVoid) {
        finishHand(state, null, 'melou', 0, true);
      } else {
        finishHand(
          state,
          res.winner as PlayerId,
          betReason(state.betLevel),
          BET_VALUES[state.betLevel],
          false,
        );
      }
    } else {
      state.trickLeader = winner ?? state.trickLeader;
      state.turn = state.trickLeader;
    }
  } else {
    state.turn = OTHER[player];
  }

  return null;
}

export function canCallBet(state: GameState, player: PlayerId): boolean {
  return (
    state.phase === 'playing' &&
    state.turn === player &&
    state.manoDeOnze === null &&
    state.betLevel < 4 &&
    state.pendingBet === null
  );
}

export function nextBetLevel(state: GameState): BetLevel | null {
  if (state.betLevel >= 4) return null;
  return (state.betLevel + 1) as BetLevel;
}

export function requestBet(state: GameState, by: PlayerId): string | null {
  if (state.phase !== 'playing') return 'Não é possível pedir agora.';
  if (state.turn !== by) return 'Só quem está jogando pode pedir.';
  if (state.manoDeOnze !== null) return 'Não é permitido pedir truco na mão de onze.';
  if (state.pendingBet !== null) return 'Já existe um pedido em andamento.';
  if (state.betLevel >= 4) return 'O valor já está no máximo (doze).';

  state.pendingBet = { by, level: (state.betLevel + 1) as BetLevel };
  state.phase = 'bet-response';
  return null;
}

export function respondBet(state: GameState, responder: PlayerId, accept: boolean): string | null {
  if (state.phase !== 'bet-response' || state.pendingBet === null) {
    return 'Nenhum pedido pendente.';
  }
  const bet = state.pendingBet;
  if (bet.by === responder) return 'Quem pediu não pode responder.';

  if (accept) {
    state.betLevel = bet.level;
    state.pendingBet = null;
    state.phase = 'playing';
    return null;
  }

  const previousLevel = Math.max(0, bet.level - 1) as BetLevel;
  state.betLevel = previousLevel;
  state.pendingBet = null;
  finishHand(state, bet.by, 'correu', BET_VALUES[previousLevel], false);
  return null;
}

/** Desistir da mão durante o jogo (botão CORRER). */
export function concedeHand(state: GameState, player: PlayerId): string | null {
  if (state.phase !== 'playing') return 'Não é possível correr agora.';
  const winner: PlayerId = OTHER[player];
  const points = BET_VALUES[state.betLevel];
  finishHand(state, winner, 'correu', points, false);
  return null;
}

function finishHand(
  state: GameState,
  winner: PlayerId | null,
  reason: HandReason,
  points: number,
  isVoid: boolean,
): void {
  if (winner !== null && points > 0) {
    state.scores[winner] = Math.min(MAX_SCORE, state.scores[winner] + points);
    if (state.scores[winner] >= MAX_SCORE) {
      state.matchWinner = winner;
    }
  }

  const summary: HandSummary = {
    handNumber: state.handNumber,
    winner,
    points,
    reason,
    betLevel: state.betLevel,
    tricks: state.tricks.map((t) => ({ index: t.index, plays: [...t.plays], winner: t.winner })),
  };

  state.lastSummary = summary;
  state.history.push(summary);
  if (state.history.length > HISTORY_LIMIT) {
    state.history.splice(0, state.history.length - HISTORY_LIMIT);
  }

  state.pendingBet = null;
  state.currentTrick = [];
  state.turn = null;
  state.pendingReplay = isVoid;
  state.phase = state.matchWinner !== null ? 'match-over' : 'hand-over';
}

export function resetMatch(state: GameState): void {
  state.scores = { human: 0, ai: 0 };
  state.handNumber = 0;
  state.mano = 'human';
  state.history = [];
  state.lastSummary = null;
  state.matchWinner = null;
  state.pendingReplay = false;
  state.tricks = [];
  state.currentTrick = [];
  state.pendingBet = null;
  state.betLevel = 0;
  state.phase = 'idle';
  startHand(state);
}

/** Cartas exibidas na mesa (truque atual ou último truque concluído). */
export function displayTrickPlays(state: GameState): TrickPlay[] {
  if (state.currentTrick.length > 0) return [...state.currentTrick];
  const last = state.tricks[state.tricks.length - 1];
  return last ? [...last.plays] : [];
}