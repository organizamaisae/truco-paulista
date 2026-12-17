import {
  aiChooseCard,
  aiShouldAccept,
  aiShouldCallBet,
  type Difficulty,
} from '../ai/ai';

import {
  canCallBet,
  createGameState,
  displayTrickPlays,
  nextBetLevel,
  playCard,
  requestBet,
  resetMatch,
  respondBet,
  startHand,
} from '../game/engine';
import { BET_LABELS, BET_VALUES, MAX_SCORE } from '../game/rules';
import type { GameState, HandSummary, PlayerId, Rank } from '../game/types';
import {
  loadScore,
  loadSettings,
  saveScore,
  saveSettings,
  type Settings,
} from '../storage/storage';
import { cardBack, cardView } from './cards';
import { h, patchChildren, type VNode } from './dom';
import { playSound } from './sound';

type ModalKind = 'none' | 'settings' | 'history';

interface ToastState {
  text: string;
  id: number;
}

const AI_DELAY_MS = 900;
const AI_BET_DELAY_MS = 1000;
const TOAST_MS = 1700;

export class TrucoApp {
  private readonly root: HTMLElement;
  private state: GameState;
  private settings: Settings;
  private modal: ModalKind = 'none';
  private toast: ToastState | null = null;
  private toastCounter = 0;
  private aiTimer: number | null = null;
  private lastTrickCount = 0;
  private readonly onKeyDown = (ev: KeyboardEvent) => {
    if (ev.key === 'Escape' && this.modal !== 'none') {
      this.modal = 'none';
      this.render();
    }
  };

  constructor(root: HTMLElement) {
    this.root = root;
    this.settings = loadSettings();
    this.state = createGameState(loadScore());
    document.addEventListener('keydown', this.onKeyDown);
    this.render();
    this.beginFirstHand();
  }

  /** Trata o botão físico "voltar" no Android. Retorna true se consumiu o evento. */
  public handleBack(): boolean {
    if (this.modal !== 'none') {
      this.modal = 'none';
      this.render();
      return true;
    }
    if (this.state.phase === 'match-over') {
      return false;
    }
    return false;
  }

  public destroy(): void {
    document.removeEventListener('keydown', this.onKeyDown);
    this.clearAiTimer();
  }

  // ---------------------------------------------------------------------------
  // Controle de fluxo
  // ---------------------------------------------------------------------------

  private beginFirstHand(): void {
    if (this.state.scores.human === 0 && this.state.scores.ai === 0) {
      this.state.handNumber = 0;
    }
    startHand(this.state);
    this.lastTrickCount = 0;
    this.playSound('deal');
    this.afterChange();
  }

  private clearAiTimer(): void {
    if (this.aiTimer !== null) {
      window.clearTimeout(this.aiTimer);
      this.aiTimer = null;
    }
  }

  private afterChange(): void {
    // Toast de resultado de rodada
    if (this.state.tricks.length > this.lastTrickCount) {
      const trick = this.state.tricks[this.state.tricks.length - 1];
      if (trick.winner === 'human') this.showToast('Você venceu a rodada!');
      else if (trick.winner === 'ai') this.showToast('A IA venceu a rodada.');
      else this.showToast('Rodada empatada.');
    }
    this.lastTrickCount = this.state.tricks.length;

    this.persist();
    this.render();
    this.scheduleAi();
  }

  private persist(): void {
    saveSettings(this.settings);
    if (this.state.matchWinner !== null) {
      saveScore({ human: 0, ai: 0 });
    } else {
      saveScore({ human: this.state.scores.human, ai: this.state.scores.ai });
    }
  }

  private scheduleAi(): void {
    this.clearAiTimer();
    const s = this.state;

    if (s.phase === 'bet-response' && s.pendingBet !== null && s.pendingBet.by === 'human') {
      this.aiTimer = window.setTimeout(() => this.aiRespondBet(), AI_BET_DELAY_MS);
      return;
    }

    if (s.phase === 'playing' && s.turn === 'ai') {
      this.aiTimer = window.setTimeout(() => this.aiTakeTurn(), AI_DELAY_MS);
    }
  }

  private aiTakeTurn(): void {
    const s = this.state;
    if (s.phase !== 'playing' || s.turn !== 'ai') return;

    if (canCallBet(s, 'ai') && aiShouldCallBet(s, this.settings.difficulty)) {
      const err = requestBet(s, 'ai');
      if (err === null && s.pendingBet !== null) {
        this.playSound('bet', this.settings.sound);
        this.showToast(`A IA pediu ${BET_LABELS[s.pendingBet.level]}!`);
        this.afterChange();
        return;
      }
    }

    let cardId: string;
    try {
      cardId = aiChooseCard(s);
    } catch {
      return;
    }
    const err = playCard(s, 'ai', cardId);
    if (err !== null) return;
    this.playSound('card', this.settings.sound);
    this.afterChange();
  }

  private aiRespondBet(): void {
    const s = this.state;
    if (s.phase !== 'bet-response' || s.pendingBet === null || s.pendingBet.by !== 'human') return;

    const level = s.pendingBet.level;
    const accept = aiShouldAccept(s, level, this.settings.difficulty);
    const err = respondBet(s, 'ai', accept);
    if (err !== null) return;

    this.playSound(accept ? 'accept' : 'run', this.settings.sound);
    this.showToast(accept ? 'A IA aceitou!' : 'A IA correu!');
    this.afterChange();
  }

  // ---------------------------------------------------------------------------
  // Interação do jogador
  // ---------------------------------------------------------------------------

  private onCardClick(cardId: string): void {
    const s = this.state;
    if (s.phase !== 'playing' || s.turn !== 'human') return;
    const err = playCard(s, 'human', cardId);
    if (err !== null) {
      this.showToast(err);
      return;
    }
    this.playSound('card', this.settings.sound);
    this.afterChange();
  }

  private onBetClick(): void {
    const s = this.state;
    const err = requestBet(s, 'human');
    if (err !== null) {
      this.showToast(err);
      return;
    }
    if (s.pendingBet !== null) {
      this.playSound('bet', this.settings.sound);
      this.showToast(`Você pediu ${BET_LABELS[s.pendingBet.level]}!`);
    }
    this.afterChange();
  }

  private onRespond(accept: boolean): void {
    const s = this.state;
    if (s.phase !== 'bet-response' || s.pendingBet === null) return;
    if (s.pendingBet.by === 'human') return;
    const err = respondBet(s, 'human', accept);
    if (err !== null) {
      this.showToast(err);
      return;
    }
    this.playSound(accept ? 'accept' : 'run', this.settings.sound);
    this.showToast(accept ? 'Você aceitou!' : 'Você correu.');
    this.afterChange();
  }

  private onNextHand(): void {
    const s = this.state;
    if (s.phase !== 'hand-over') return;
    startHand(s);
    this.lastTrickCount = 0;
    this.playSound('deal', this.settings.sound);
    this.afterChange();
  }

  private onNewGame(): void {
    this.clearAiTimer();
    resetMatch(this.state);
    this.lastTrickCount = 0;
    saveScore({ human: 0, ai: 0 });
    this.playSound('deal', this.settings.sound);
    this.afterChange();
  }

  private showToast(text: string): void {
    this.toastCounter += 1;
    const id = this.toastCounter;
    this.toast = { text, id };
    window.setTimeout(() => {
      if (this.toast !== null && this.toast.id === id) {
        this.toast = null;
        this.render();
      }
    }, TOAST_MS);
  }

private playSound(name: Parameters<typeof playSound>[0], enabled: boolean = this.settings.sound): void {
  playSound(name, enabled);
}


  // ---------------------------------------------------------------------------
  // Renderização
  // ---------------------------------------------------------------------------

  public render(): void {
    const tree = this.view();
    patchChildren(this.root, [tree]);
  }

  private view(): VNode {
    const s = this.state;
    const animClass = this.settings.animations ? 'app' : 'app no-anim';
    return h(
      'div',
      { attrs: { class: animClass, 'data-phase': s.phase } },
      this.viewTopbar(),
      this.viewScoreboard(),
      this.viewTable(),
      this.viewActions(),
      this.viewResultOverlay(),
      this.viewModal(),
      this.viewToast(),
    );
  }

  private viewTopbar(): VNode {
    const s = this.state;
    return h(
      'header',
      { attrs: { class: 'topbar' } },
      h(
        'button',
        {
          attrs: { class: 'icon-btn', type: 'button', 'aria-label': 'Histórico de mãos' },
          on: { click: () => this.openModal('history') },
        },
        'HISTÓRICO',
      ),
      h('span', { attrs: { class: 'topbar-title' } }, `MÃO #${Math.max(1, s.handNumber)}`),
      h(
        'button',
        {
          attrs: { class: 'icon-btn', type: 'button', 'aria-label': 'Ajustes' },
          on: { click: () => this.openModal('settings') },
        },
        'AJUSTES',
      ),
    );
  }

  private openModal(kind: ModalKind): void {
    this.modal = kind;
    this.playSound('tap', this.settings.sound);
    this.render();
  }

  private viewScoreboard(): VNode {
    const s = this.state;
    const stakeLevel = s.betLevel;
    const stakeLabel = BET_LABELS[stakeLevel];
    const stakeValue = BET_VALUES[stakeLevel];

    return h(
      'header',
      { attrs: { class: 'scoreboard' } },
      this.viewScorePanel('human', 'Você'),
      h(
        'div',
        { attrs: { class: 'stake', 'data-level': String(stakeLevel) } },
        h('span', { attrs: { class: 'stake-label' } }, stakeLabel.toUpperCase()),
        h('span', { attrs: { class: 'stake-value' } }, String(stakeValue)),
        s.manoDeOnze !== null
          ? h('span', { attrs: { class: 'stake-note' } }, 'MÃO DE ONZE')
          : null,
      ),
      this.viewScorePanel('ai', 'IA'),
    );
  }

  private viewScorePanel(player: PlayerId, name: string): VNode {
    const s = this.state;
    const score = s.scores[player];
    const isLeader = s.mano === player;
    const pct = Math.min(100, (score / MAX_SCORE) * 100);
    return h(
      'div',
      {
        attrs: {
          class: 'score-panel',
          'data-team': player,
          'data-leading': score >= 11 ? 'true' : undefined,
        },
      },
      h(
        'div',
        { attrs: { class: 'score-head' } },
        h('span', { attrs: { class: 'team-name' } }, name + (isLeader ? ' •' : '')),
        h('span', { attrs: { class: 'team-pts' } }, String(score)),
      ),
      h(
        'div',
        { attrs: { class: 'bar' } },
        h('i', { attrs: { class: 'bar-fill', style: `width:${pct}%` } }),
      ),
    );
  }

  private viewTable(): VNode {
    const s = this.state;
    return h(
      'main',
      { attrs: { class: 'table' } },
      this.viewOpponentZone(),
      this.viewCenterZone(),
      this.viewPlayerZone(),
      s.phase === 'playing' || s.phase === 'bet-response' ? null : null,
    );
  }

  private viewOpponentZone(): VNode {
    const s = this.state;
    const active = (s.phase === 'playing' || s.phase === 'bet-response') && s.turn === 'ai';
    const betBadge =
      s.pendingBet !== null && s.pendingBet.by === 'ai'
        ? h('span', { attrs: { class: 'zone-badge badge-ai' } }, `PEDIU ${BET_LABELS[s.pendingBet.level].toUpperCase()}`)
        : null;

    return h(
      'section',
      {
        attrs: {
          class: `zone zone-opponent${active ? ' is-active' : ''}`,
          'data-active': active ? 'true' : undefined,
        },
      },
      h(
        'div',
        { attrs: { class: 'zone-head' } },
        h('span', { attrs: { class: 'zone-name' } }, 'IA'),
        betBadge,
      ),
      h(
        'div',
        { attrs: { class: 'backs' } },
        ...s.hands.ai.map((card, i) => cardBack(`ai-back-${card.id}-${i}`, true)),
      ),
    );
  }

  private viewCenterZone(): VNode {
    const s = this.state;
    const plays = displayTrickPlays(s);
    const aiPlay = plays.find((p) => p.player === 'ai') ?? null;
    const humanPlay = plays.find((p) => p.player === 'human') ?? null;

    return h(
      'section',
      { attrs: { class: 'zone zone-center' } },
      h(
        'div',
        { attrs: { class: 'vira-box' } },
        h('span', { attrs: { class: 'vira-label' } }, 'VIRA'),
        s.vira !== null
          ? cardView(s.vira, {
              key: `vira-${s.handId}-${s.vira.id}`,
              small: true,
              manilha: false,
            })
          : null,
        h(
          'div',
          { attrs: { class: 'manilha-info' } },
          h(
            'span',
            { attrs: { class: 'manilha-title' } },
            'MANILHA: ',
            s.manilhaRank !== null ? rankText(s.manilhaRank) : '—',
          ),
          h('span', { attrs: { class: 'manilha-order' } }, '♣ > ♥ > ♠ > ♦'),
        ),
      ),
      h(
        'div',
        { attrs: { class: 'arena' } },
        h(
          'div',
          { attrs: { class: 'slot slot-ai', 'data-owner': 'ai' } },
          aiPlay !== null
            ? cardView(aiPlay.card, {
                key: `play-ai-${aiPlay.card.id}`,
                small: true,
                manilha: s.manilhaRank !== null && aiPlay.card.rank === s.manilhaRank,
              })
            : h('span', { attrs: { class: 'slot-empty' } }, '—'),
        ),
        h(
          'div',
          { attrs: { class: 'slot slot-human', 'data-owner': 'human' } },
          humanPlay !== null
            ? cardView(humanPlay.card, {
                key: `play-human-${humanPlay.card.id}`,
                small: true,
                manilha: s.manilhaRank !== null && humanPlay.card.rank === s.manilhaRank,
              })
            : h('span', { attrs: { class: 'slot-empty' } }, '—'),
        ),
      ),
      this.viewTrickDots(),
    );
  }

  private viewTrickDots(): VNode {
    const s = this.state;
    const dots: VNode[] = [];
    for (let i = 0; i < 3; i += 1) {
      const t = s.tricks[i];
      let cls = 'dot';
      if (t) {
        cls += t.winner === 'human' ? ' dot-human' : t.winner === 'ai' ? ' dot-ai' : ' dot-tie';
      } else if (i === s.tricks.length && (s.phase === 'playing' || s.phase === 'bet-response')) {
        cls += ' dot-current';
      }
      dots.push(h('span', { key: `dot-${i}`, attrs: { class: cls } }));
    }
    const label =
      s.tricks.length >= 3
        ? 'Fim das rodadas'
        : `Rodada ${Math.min(3, s.tricks.length + 1)} de 3`;
    return h(
      'div',
      { attrs: { class: 'trick-dots-wrap' } },
      h('div', { attrs: { class: 'trick-dots' } }, ...dots),
      h('span', { attrs: { class: 'trick-dots-label' } }, label),
    );
  }

  private viewPlayerZone(): VNode {
    const s = this.state;
    const active = s.phase === 'playing' && s.turn === 'human';
    const betBadge =
      s.pendingBet !== null && s.pendingBet.by === 'human'
        ? h('span', { attrs: { class: 'zone-badge badge-human' } }, `PEDIU ${BET_LABELS[s.pendingBet.level].toUpperCase()}`)
        : null;

    return h(
      'section',
      {
        attrs: {
          class: `zone zone-player${active ? ' is-active' : ''}`,
          'data-active': active ? 'true' : undefined,
        },
      },
      h(
        'div',
        { attrs: { class: 'zone-head' } },
        h('span', { attrs: { class: 'zone-name' } }, 'VOCÊ'),
        betBadge,
      ),
      h(
        'div',
        { attrs: { class: 'hand' } },
        ...s.hands.human.map((card) =>
          cardView(card, {
            key: `hand-${s.handId}-${card.id}`,
            manilha: s.manilhaRank !== null && card.rank === s.manilhaRank,
            playable: active,
            onClick: () => this.onCardClick(card.id),
          }),
        ),
        s.hands.human.length === 0
          ? h('span', { attrs: { class: 'hand-empty' } }, 'Sem cartas')
          : null,
      ),
    );
  }

  private viewActions(): VNode {
    const s = this.state;

    if (s.phase === 'match-over') {
      return h(
        'footer',
        { attrs: { class: 'actions' } },
        h(
          'button',
          {
            attrs: { class: 'btn btn-primary', type: 'button' },
            on: { click: () => this.onNewGame() },
          },
          'NOVO JOGO',
        ),
      );
    }

    if (s.phase === 'hand-over') {
      const isReplay = s.pendingReplay;
      return h(
        'footer',
        { attrs: { class: 'actions' } },
        h(
          'button',
          {
            attrs: { class: 'btn btn-primary', type: 'button' },
            on: { click: () => this.onNextHand() },
          },
          isReplay ? 'REEMBARALHAR' : 'PRÓXIMA MÃO',
        ),
      );
    }

    if (s.phase === 'bet-response' && s.pendingBet !== null) {
      if (s.pendingBet.by === 'human') {
        return h(
          'footer',
          { attrs: { class: 'actions' } },
          h('div', { attrs: { class: 'waiting' } }, 'Aguardando resposta da IA...'),
        );
      }
      const value = BET_VALUES[s.pendingBet.level];
      return h(
        'footer',
        { attrs: { class: 'actions actions-bet' } },
        h(
          'button',
          {
            attrs: { class: 'btn btn-run', type: 'button' },
            on: { click: () => this.onRespond(false) },
          },
          'CORRER',
        ),
        h(
          'button',
          {
            attrs: { class: 'btn btn-accept', type: 'button' },
            on: { click: () => this.onRespond(true) },
          },
          `ACEITAR (${value})`,
        ),
      );
    }

    const humanTurn = s.phase === 'playing' && s.turn === 'human';
    const betLevel = nextBetLevel(s);
    const canBet = canCallBet(s, 'human');

    return h(
      'footer',
      { attrs: { class: 'actions' } },
      h(
        'div',
        { attrs: { class: 'turn-status' } },
        humanTurn ? 'Sua vez — toque em uma carta' : 'A IA está jogando...',
      ),
      betLevel !== null
        ? h(
            'button',
            {
              attrs: {
                class: `btn btn-bet${canBet ? '' : ' is-disabled'}`,
                type: 'button',
                disabled: canBet ? undefined : true,
              },
              on: canBet ? { click: () => this.onBetClick() } : undefined,
            },
            h('span', { attrs: { class: 'btn-label' } }, BET_LABELS[betLevel].toUpperCase()),
            h('span', { attrs: { class: 'btn-value' } }, String(BET_VALUES[betLevel])),
          )
        : null,
    );
  }

  private viewResultOverlay(): VNode | null {
    const s = this.state;
    if (s.phase !== 'hand-over' && s.phase !== 'match-over') return null;
    const sum = s.lastSummary;
    if (!sum) return null;

    const isMatch = s.phase === 'match-over';
    const title = isMatch
      ? s.matchWinner === 'human'
        ? '🏆 VOCÊ VENCEU A PARTIDA!'
        : '😢 A IA VENCEU A PARTIDA'
      : summaryTitle(sum);

    const subtitle = isMatch
      ? `Placar final: Você ${s.scores.human} × ${s.scores.ai} IA`
      : sumPointsLabel(sum);

    return h(
      'div',
      { attrs: { class: 'overlay' } },
      h(
        'div',
        { attrs: { class: 'result-card', role: 'dialog', 'aria-modal': 'true' } },
        h('h2', { attrs: { class: 'result-title' } }, title),
        subtitle !== '' ? h('p', { attrs: { class: 'result-sub' } }, subtitle) : null,
        sum.tricks.length > 0 ? this.viewResultTricks(sum) : null,
        isMatch
          ? h(
              'button',
              {
                attrs: { class: 'btn btn-primary', type: 'button' },
                on: { click: () => this.onNewGame() },
              },
              'JOGAR NOVAMENTE',
            )
          : h(
              'button',
              {
                attrs: { class: 'btn btn-primary', type: 'button' },
                on: { click: () => this.onNextHand() },
              },
              s.pendingReplay ? 'REEMBARALHAR' : 'PRÓXIMA MÃO',
            ),
      ),
    );
  }

  private viewResultTricks(summary: HandSummary): VNode {
    const s = this.state;
    const rows = summary.tricks.map((t) => {
      const ai = t.plays.find((p) => p.player === 'ai');
      const human = t.plays.find((p) => p.player === 'human');
      const winnerLabel =
        t.winner === 'human' ? 'Você' : t.winner === 'ai' ? 'IA' : 'Empate';
      return h(
        'div',
        { key: `res-trick-${t.index}`, attrs: { class: 'res-trick' } },
        h('span', { attrs: { class: 'res-trick-idx' } }, `R${t.index}`),
        h(
          'span',
          { attrs: { class: 'res-trick-cards' } },
          ai ? `${cardText(ai.card)}` : '—',
          ' vs ',
          human ? `${cardText(human.card)}` : '—',
        ),
        h('span', { attrs: { class: `res-trick-win win-${t.winner ?? 'tie'}` } }, winnerLabel),
        s.manilhaRank !== null ? null : null,
      );
    });
    return h('div', { attrs: { class: 'res-tricks' } }, ...rows);
  }

  private viewToast(): VNode | null {
    if (this.toast === null) return null;
    return h(
      'div',
      { attrs: { class: 'toast', role: 'status', 'aria-live': 'polite' } },
      this.toast.text,
    );
  }

  private viewModal(): VNode | null {
    if (this.modal === 'none') return null;
    return h(
      'div',
      {
        attrs: { class: 'overlay overlay-modal' },
        on: {
          click: (ev) => {
            if (ev.target === ev.currentTarget) {
              this.modal = 'none';
              this.render();
            }
          },
        },
      },
      h(
        'div',
        { attrs: { class: 'modal-card', role: 'dialog', 'aria-modal': 'true' } },
        this.modal === 'settings' ? this.viewSettingsModal() : this.viewHistoryModal(),
      ),
    );
  }

  private viewSettingsModal(): VNode {
    const s = this.settings;
    const diffBtn = (level: Difficulty, label: string): VNode =>
      h(
        'button',
        {
          attrs: {
            class: `chip${s.difficulty === level ? ' is-selected' : ''}`,
            type: 'button',
          },
          on: {
            click: () => {
              this.settings = { ...this.settings, difficulty: level };
              this.playSound('tap', this.settings.sound);
              this.afterChange();
            },
          },
        },
        label,
      );

    return h(
      'div',
      {},
      h('h2', { attrs: { class: 'modal-title' } }, 'Ajustes'),
      this.viewToggle('Som', s.sound, () => {
        this.settings = { ...this.settings, sound: !this.settings.sound };
        this.afterChange();
      }),
      this.viewToggle('Animações', s.animations, () => {
        this.settings = { ...this.settings, animations: !this.settings.animations };
        this.afterChange();
      }),
      h(
        'div',
        { attrs: { class: 'modal-row' } },
        h('span', { attrs: { class: 'modal-label' } }, 'Dificuldade da IA'),
        h(
          'div',
          { attrs: { class: 'chips' } },
          diffBtn('facil', 'Fácil'),
          diffBtn('normal', 'Normal'),
          diffBtn('dificil', 'Difícil'),
        ),
      ),
      h(
        'button',
        {
          attrs: { class: 'btn btn-danger', type: 'button' },
          on: {
            click: () => {
              this.onNewGame();
              this.modal = 'none';
              this.render();
            },
          },
        },
        'ZERAR PLACAR / NOVO JOGO',
      ),
      h(
        'button',
        {
          attrs: { class: 'btn btn-ghost', type: 'button' },
          on: {
            click: () => {
              this.modal = 'none';
              this.render();
            },
          },
        },
        'FECHAR',
      ),
    );
  }

  private viewToggle(label: string, value: boolean, onToggle: () => void): VNode {
    return h(
      'button',
      {
        attrs: { class: 'toggle-row', type: 'button', 'aria-pressed': value ? 'true' : 'false' },
        on: { click: onToggle },
      },
      h('span', { attrs: { class: 'modal-label' } }, label),
      h('span', { attrs: { class: `switch${value ? ' is-on' : ''}` } }, value ? 'ON' : 'OFF'),
    );
  }

  private viewHistoryModal(): VNode {
    const history = [...this.state.history].reverse().slice(0, 10);
    const content: VNode[] = [
      h('h2', { attrs: { class: 'modal-title' } }, 'Histórico'),
    ];

    if (history.length === 0) {
      content.push(h('p', { attrs: { class: 'modal-empty' } }, 'Nenhuma mão finalizada ainda.'));
    } else {
      for (const sum of history) {
        content.push(
          h(
            'div',
            { key: `hist-${sum.handNumber}-${sum.tricks.length}-${sum.points}`, attrs: { class: 'hist-row' } },
            h('span', { attrs: { class: 'hist-num' } }, `#${sum.handNumber}`),
            h(
              'span',
              { attrs: { class: 'hist-desc' } },
              `${summaryTitle(sum)}${sum.points > 0 ? ` (+${sum.points})` : ''}`,
            ),
          ),
        );
      }
    }

    content.push(
      h(
        'button',
        {
          attrs: { class: 'btn btn-ghost', type: 'button' },
          on: {
            click: () => {
              this.modal = 'none';
              this.render();
            },
          },
        },
        'FECHAR',
      ),
    );

    return h('div', {}, ...content);
  }
}

// -----------------------------------------------------------------------------
// Helpers de formatação
// -----------------------------------------------------------------------------

function rankText(rank: Rank): string {
  switch (rank) {
    case 1:
      return 'A';
    case 11:
      return 'J';
    case 12:
      return 'Q';
    case 13:
      return 'K';
    default:
      return String(rank);
  }
}

function cardText(card: { rank: Rank; suit: string }): string {
  const suitSymbol: Record<string, string> = {
    ouros: '♦',
    espadas: '♠',
    copas: '♥',
    paus: '♣',
  };
  return `${rankText(card.rank)}${suitSymbol[card.suit] ?? ''}`;
}

function summaryTitle(sum: HandSummary): string {
  if (sum.reason === 'melou') return 'Mão empatada (melou)';
  if (sum.reason === 'correu') {
    return sum.winner === 'human' ? 'IA correu — você levou a mão' : 'Você correu — IA levou a mão';
  }
  return sum.winner === 'human' ? 'Você venceu a mão' : 'A IA venceu a mão';
}

function sumPointsLabel(sum: HandSummary): string {
  if (sum.points <= 0) return 'As cartas serão redistribuídas com o mesmo valor.';
  return `+${sum.points} ponto${sum.points > 1 ? 's' : ''} para ${
    sum.winner === 'human' ? 'você' : 'a IA'
  }`;
}