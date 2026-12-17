import { RANK_LABEL, SUIT_SYMBOL } from '../game/deck';
import { canCallBet, displayTrickPlays, nextBetLevel } from '../game/engine';
import { BET_LABELS, BET_VALUES } from '../game/rules';
import type { Card, GameState, HandSummary, PlayerId } from '../game/types';
import { cardBack, cardView, deckStackView } from './cards';
import { h, type VNode } from './dom';

export interface GameScreenCallbacks {
  onCard(cardId: string): void;
  onBet(): void;
  onAccept(): void;
  onRun(): void;
  onNextHand(): void;
  onRematch(): void;
  onExitLobby(): void;
  onOpenHistory(): void;
  onOpenSettings(): void;
  onExitRequest(): void;
}

export function handSummaryTitle(sum: HandSummary): string {
  if (sum.reason === 'melou') return 'Mão empatada (melou)';
  if (sum.reason === 'correu') {
    return sum.winner === 'human'
      ? 'A IA correu — você levou a mão'
      : 'Você correu — a IA levou a mão';
  }
  return sum.winner === 'human' ? 'Você venceu a mão' : 'A IA venceu a mão';
}

export function handSummaryPoints(sum: HandSummary): string {
  if (sum.points <= 0) return 'sem pontos';
  return `+${sum.points} ponto${sum.points > 1 ? 's' : ''}`;
}

function cardLabel(card: Card): string {
  return `${RANK_LABEL[card.rank]}${SUIT_SYMBOL[card.suit]}`;
}

function tricksWonBy(state: GameState, player: PlayerId): number {
  return state.tricks.filter((t) => t.winner === player).length;
}

function renderDots(count: number): VNode {
  const dots: VNode[] = [];
  for (let i = 0; i < 3; i += 1) {
    dots.push(
      h('span', {
        key: `dot-${i}`,
        attrs: { class: `trick-dot${i < count ? ' is-filled' : ''}` },
      }),
    );
  }
  return h('div', { attrs: { class: 'tricks-dots' } }, ...dots);
}

export function renderGameScreen(state: GameState, callbacks: GameScreenCallbacks): VNode {
  const humanTricks = tricksWonBy(state, 'human');
  const aiTricks = tricksWonBy(state, 'ai');
  const plays = displayTrickPlays(state);
  const aiPlay = plays.find((p) => p.player === 'ai') ?? null;
  const humanPlay = plays.find((p) => p.player === 'human') ?? null;
  const humanTurn = state.phase === 'playing' && state.turn === 'human';

  const main = h(
    'div',
    { key: 'screen-game', attrs: { class: 'game' } },
    h(
      'div',
      { attrs: { class: 'game-top' } },
      h(
        'div',
        { attrs: { class: 'game-mini-nav' } },
        h(
          'button',
          {
            attrs: { class: 'mini-btn', type: 'button', 'aria-label': 'Voltar ao lobby' },
            on: { click: () => callbacks.onExitRequest() },
          },
          '⌂',
        ),
        h(
          'span',
          { attrs: { class: 'game-hand-counter' } },
          `MÃO #${Math.max(1, state.handNumber)}`,
        ),
        h(
          'div',
          { attrs: { class: 'mini-nav-right' } },
          h(
            'button',
            {
              attrs: { class: 'mini-btn', type: 'button', 'aria-label': 'Histórico da partida' },
              on: { click: () => callbacks.onOpenHistory() },
            },
            '◷',
          ),
          h(
            'button',
            {
              attrs: { class: 'mini-btn', type: 'button', 'aria-label': 'Ajustes' },
              on: { click: () => callbacks.onOpenSettings() },
            },
            '⚙',
          ),
        ),
      ),
      h(
        'div',
        { attrs: { class: 'game-scoreboard' } },
        h(
          'div',
          {
            attrs: {
              class: `score-pill${state.mano === 'human' ? ' is-mano' : ''}`,
            },
          },
          h('span', { attrs: { class: 'score-label' } }, 'NÓS'),
          h('span', { attrs: { class: 'score-num' } }, String(state.scores.human)),
        ),
        h('span', { attrs: { class: 'score-x' } }, 'X'),
        h(
          'div',
          {
            attrs: {
              class: `score-pill score-pill-right${state.mano === 'ai' ? ' is-mano' : ''}`,
            },
          },
          h('span', { attrs: { class: 'score-num' } }, String(state.scores.ai)),
          h('span', { attrs: { class: 'score-label' } }, 'ELES'),
        ),
      ),
      h(
        'div',
        { attrs: { class: 'game-stakes' } },
        renderDots(humanTricks),
        h(
          'div',
          { attrs: { class: 'valendo-wrap' } },
          h(
            'div',
            { attrs: { class: 'valendo-badge' } },
            h('span', { attrs: { class: 'valendo-label' } }, 'VALENDO'),
            h('span', { attrs: { class: 'valendo-num' } }, String(BET_VALUES[state.betLevel])),
          ),
          state.manoDeOnze !== null
            ? h('span', { attrs: { class: 'valendo-note' } }, 'MÃO DE ONZE')
            : null,
        ),
        renderDots(aiTricks),
      ),
    ),
    h(
      'div',
      { attrs: { class: 'game-table' } },
      h(
        'div',
        { attrs: { class: 'table-top' } },
        h(
          'div',
          { attrs: { class: 'deck-area' } },
          deckStackView(`deck-${state.handId}`),
          h(
            'div',
            { attrs: { class: 'vira-box' } },
            h('span', { attrs: { class: 'vira-label' } }, 'VIRA'),
            state.vira !== null
              ? cardView(state.vira, {
                  key: `vira-${state.handId}-${state.vira.id}`,
                  small: true,
                  className: 'vira-card',
                })
              : h('div', { attrs: { class: 'card card--small card-back' } }),
            h(
              'span',
              { attrs: { class: 'manilha-line' } },
              state.manilhaRank !== null
                ? `MANILHA: ${RANK_LABEL[state.manilhaRank]}`
                : 'MANILHA: —',
            ),
          ),
        ),
        h(
          'div',
          { attrs: { class: 'ai-hand-area' } },
          h('span', { attrs: { class: 'ai-hand-label' } }, 'ELES'),
          h(
            'div',
            { attrs: { class: 'ai-backs' } },
            ...state.hands.ai.map((card, i) =>
              cardBack(`ai-back-${state.handId}-${card.id}-${i}`, 'tiny'),
            ),
          ),
        ),
      ),
      h(
        'section',
        { attrs: { class: 'play-area' } },
        h(
          'div',
          { attrs: { class: 'played-cards' } },
          h(
            'div',
            { attrs: { class: 'play-slot slot-ai' } },
            h('span', { attrs: { class: 'play-label' } }, 'ELES'),
            aiPlay !== null
              ? cardView(aiPlay.card, {
                  key: `play-ai-${state.handId}-${aiPlay.card.id}`,
                  small: true,
                  manilha:
                    state.manilhaRank !== null && aiPlay.card.rank === state.manilhaRank,
                })
              : h('span', { attrs: { class: 'play-empty' } }, '—'),
          ),
          h(
            'div',
            { attrs: { class: 'play-slot slot-human' } },
            h('span', { attrs: { class: 'play-label' } }, 'VOCÊ'),
            humanPlay !== null
              ? cardView(humanPlay.card, {
                  key: `play-human-${state.handId}-${humanPlay.card.id}`,
                  small: true,
                  manilha:
                    state.manilhaRank !== null && humanPlay.card.rank === state.manilhaRank,
                })
              : h('span', { attrs: { class: 'play-empty' } }, '—'),
          ),
        ),
      ),
      h('div', { attrs: { class: 'turn-pill-row' } }, renderTurnPill(state)),
      h(
        'div',
        { attrs: { class: 'hand-area' } },
        h(
          'div',
          { attrs: { class: 'hand-fan' } },
          ...state.hands.human.map((card) =>
            cardView(card, {
              key: `hand-${state.handId}-${card.id}`,
              manilha: state.manilhaRank !== null && card.rank === state.manilhaRank,
              playable: humanTurn,
              onClick: () => callbacks.onCard(card.id),
            }),
          ),
        ),
      ),
      renderActions(state, callbacks),
    ),
    renderResultOverlay(state, callbacks),
  );

  return main;
}

function renderTurnPill(state: GameState): VNode | null {
  if (state.phase === 'playing') {
    if (state.turn === 'human') {
      return h(
        'span',
        { attrs: { class: 'turn-pill tone-human' } },
        'SUA VEZ — toque em uma carta',
      );
    }
    if (state.turn === 'ai') {
      return h('span', { attrs: { class: 'turn-pill tone-ai' } }, 'VEZ DA IA');
    }
    return null;
  }
  if (state.phase === 'bet-response' && state.pendingBet !== null) {
    if (state.pendingBet.by === 'ai') {
      return h(
        'span',
        { attrs: { class: 'turn-pill tone-ai' } },
        `A IA PEDIU ${BET_LABELS[state.pendingBet.level].toUpperCase()}`,
      );
    }
    return h('span', { attrs: { class: 'turn-pill tone-human' } }, 'AGUARDANDO A IA...');
  }
  return null;
}

function renderActions(state: GameState, callbacks: GameScreenCallbacks): VNode {
  const pendingByAi =
    state.phase === 'bet-response' && state.pendingBet !== null && state.pendingBet.by === 'ai';
  const pendingByHuman =
    state.phase === 'bet-response' && state.pendingBet !== null && state.pendingBet.by === 'human';

  if (pendingByHuman) {
    return h(
      'footer',
      { attrs: { class: 'game-actions' } },
      h(
        'div',
        { attrs: { class: 'waiting-box' } },
        'A IA está avaliando o seu pedido...',
      ),
    );
  }

  if (pendingByAi && state.pendingBet !== null) {
    const value = BET_VALUES[state.pendingBet.level];
    return h(
      'footer',
      { attrs: { class: 'game-actions game-actions-two' } },
      h(
        'button',
        {
          attrs: { class: 'game-btn game-btn-accept', type: 'button' },
          on: { click: () => callbacks.onAccept() },
        },
        h('span', { attrs: { class: 'game-btn-main' } }, 'ACEITAR'),
        h('span', { attrs: { class: 'game-btn-sub' } }, `VALE ${value}`),
      ),
      h(
        'button',
        {
          attrs: { class: 'game-btn game-btn-run', type: 'button' },
          on: { click: () => callbacks.onRun() },
        },
        'CORRER',
      ),
    );
  }

  const nextLevel = nextBetLevel(state);
  const canBet = canCallBet(state, 'human');
  const betLabel = nextLevel !== null ? `${BET_LABELS[nextLevel].toUpperCase()}!` : 'TRUCO!';
  const betValue = nextLevel !== null ? BET_VALUES[nextLevel] : BET_VALUES[state.betLevel];
  const betSub =
    state.manoDeOnze !== null
      ? 'MÃO DE ONZE'
      : nextLevel === null
        ? 'MÁXIMO'
        : `VALE ${betValue}`;
  const betDisabled = !canBet || nextLevel === null;
  const canRun = state.phase === 'playing' || pendingByAi;

  return h(
    'footer',
    { attrs: { class: 'game-actions game-actions-two' } },
    h(
      'button',
      {
        attrs: {
          class: `game-btn game-btn-bet${betDisabled ? ' is-disabled' : ''}`,
          type: 'button',
          disabled: betDisabled ? true : undefined,
        },
        on: betDisabled ? undefined : { click: () => callbacks.onBet() },
      },
      h('span', { attrs: { class: 'game-btn-main' } }, betLabel),
      h('span', { attrs: { class: 'game-btn-sub' } }, betSub),
    ),
    h(
      'button',
      {
        attrs: {
          class: `game-btn game-btn-run${canRun ? '' : ' is-disabled'}`,
          type: 'button',
          disabled: canRun ? undefined : true,
        },
        on: canRun ? { click: () => callbacks.onRun() } : undefined,
      },
      'CORRER',
    ),
  );
}

function renderResultOverlay(
  state: GameState,
  callbacks: GameScreenCallbacks,
): VNode | null {
  if (state.phase !== 'hand-over' && state.phase !== 'match-over') return null;
  const sum = state.lastSummary;
  if (sum === null) return null;
  const isMatch = state.phase === 'match-over';
  const title =
    isMatch
      ? state.matchWinner === 'human'
        ? '🏆 VOCÊ VENCEU A PARTIDA!'
        : '😢 A IA VENCEU A PARTIDA'
      : handSummaryTitle(sum);
  const subtitle = isMatch
    ? `Placar final: Você ${state.scores.human} × ${state.scores.ai} IA`
    : `${handSummaryPoints(sum)} — Placar: Você ${state.scores.human} × ${state.scores.ai} IA`;

  const actions = isMatch
    ? h(
        'div',
        { attrs: { class: 'result-actions' } },
        h(
          'button',
          {
            attrs: { class: 'btn btn-primary', type: 'button' },
            on: { click: () => callbacks.onRematch() },
          },
          'JOGAR NOVAMENTE',
        ),
        h(
          'button',
          {
            attrs: { class: 'btn btn-ghost', type: 'button' },
            on: { click: () => callbacks.onExitLobby() },
          },
          'VOLTAR AO LOBBY',
        ),
      )
    : h(
        'button',
        {
          attrs: { class: 'btn btn-primary', type: 'button' },
          on: { click: () => callbacks.onNextHand() },
        },
        state.pendingReplay ? 'REEMBARALHAR' : 'PRÓXIMA MÃO',
      );

  return h(
    'div',
    { attrs: { class: 'overlay' } },
    h(
      'div',
      { attrs: { class: 'modal-card result-card', role: 'dialog', 'aria-modal': 'true' } },
      h('h2', { attrs: { class: 'result-title' } }, title),
      h('p', { attrs: { class: 'result-sub' } }, subtitle),
      sum.tricks.length > 0 ? renderSummaryTricks(sum) : null,
      actions,
    ),
  );
}

function renderSummaryTricks(sum: HandSummary): VNode {
  const rows = sum.tricks.map((t) => {
    const aiPlay = t.plays.find((p) => p.player === 'ai');
    const humanPlay = t.plays.find((p) => p.player === 'human');
    const winnerLabel = t.winner === 'human' ? 'Você' : t.winner === 'ai' ? 'IA' : 'Empate';
    const winClass =
      t.winner === 'human' ? 'win-human' : t.winner === 'ai' ? 'win-ai' : 'win-tie';
    return h(
      'div',
      { key: `res-trick-${t.index}`, attrs: { class: 'res-trick' } },
      h('span', { attrs: { class: 'res-trick-idx' } }, `R${t.index}`),
      h(
        'span',
        { attrs: { class: 'res-trick-cards' } },
        `${aiPlay ? cardLabel(aiPlay.card) : '—'} vs ${
          humanPlay ? cardLabel(humanPlay.card) : '—'
        }`,
      ),
      h('span', { attrs: { class: `res-trick-win ${winClass}` } }, winnerLabel),
    );
  });
  return h('div', { attrs: { class: 'res-tricks' } }, ...rows);
}