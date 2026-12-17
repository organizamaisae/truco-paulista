import {
  aiChooseCard,
  aiShouldAccept,
  aiShouldCallBet,
  type Difficulty,
} from '../ai/ai';
import {
  canCallBet,
  concedeHand,
  createGameState,
  playCard,
  requestBet,
  respondBet,
  startHand,
} from '../game/engine';
import { BET_LABELS, BET_VALUES } from '../game/rules';
import type { BetLevel, GameState } from '../game/types';
import {
  clearSavedMatch,
  dateKey,
  loadHistory,
  loadProfile,
  loadSavedMatch,
  loadSettings,
  saveHistory,
  saveProfile,
  saveSavedMatch,
  saveSettings,
  type MatchRecord,
  type Profile,
  type SavedMatch,
  type Settings,
} from '../storage/storage';
import {
  difficultyLabel,
  generateRooms,
  renderLobby,
  type FriendInfo,
  type LobbyCallbacks,
  type LobbyTab,
  type RoomInfo,
} from './lobby';
import { renderGameScreen, handSummaryPoints, handSummaryTitle } from './gameScreen';
import { h, patchChildren, type VNode } from './dom';
import { playSound, type SoundName } from './sound';

type Screen = 'lobby' | 'game';

type ModalKind =
  | 'none'
  | 'settings'
  | 'hand-history'
  | 'notifications'
  | 'store'
  | 'create-room'
  | 'join-room'
  | 'filters'
  | 'confirm-reset'
  | 'exit-confirm';

interface MatchConfig {
  difficulty: Difficulty;
  startBetLevel: BetLevel;
  roomName: string;
}

interface RoomFilter {
  betLevel: BetLevel | 'all';
  difficulty: Difficulty | 'all';
}

interface ToastState {
  text: string;
  id: number;
}

const AI_DELAY_MS = 900;
const AI_BET_DELAY_MS = 1000;
const TOAST_MS = 1800;

export class TrucoApp {
  private readonly root: HTMLElement;
  private screen: Screen = 'lobby';
  private lobbyTab: LobbyTab = 'home';
  private settings: Settings;
  private profile: Profile;
  private history: MatchRecord[];
  private savedMatch: SavedMatch | null;
  private rooms: RoomInfo[];
  private roomFilter: RoomFilter = { betLevel: 'all', difficulty: 'all' };
  private state: GameState;
  private currentMatch: MatchConfig;
  private modal: ModalKind = 'none';
  private toast: ToastState | null = null;
  private toastCounter = 0;
  private aiTimer: number | null = null;
  private lastTrickCount = 0;
  private recordedMatch = false;
  private createDraft: { name: string; difficulty: Difficulty; startBetLevel: BetLevel };
  private joinDraft = '';

  private readonly onKeyDown = (ev: KeyboardEvent) => {
    if (ev.key === 'Escape' && this.modal !== 'none') {
      this.modal = 'none';
      this.render();
    }
  };

  constructor(root: HTMLElement) {
    this.root = root;
    this.settings = loadSettings();
    this.profile = loadProfile();
    this.history = loadHistory();
    this.savedMatch = loadSavedMatch();
    this.rooms = generateRooms(12);

    this.currentMatch = this.savedMatch
      ? {
          difficulty: this.savedMatch.difficulty,
          startBetLevel: this.savedMatch.startBetLevel,
          roomName: this.savedMatch.roomName,
        }
      : { difficulty: this.settings.difficulty, startBetLevel: 0, roomName: 'Partida Rápida' };

    this.state = createGameState(
      this.savedMatch ? { human: this.savedMatch.human, ai: this.savedMatch.ai } : undefined,
      this.currentMatch.startBetLevel,
    );

    this.createDraft = {
      name: `Sala do ${this.profile.name}`,
      difficulty: this.settings.difficulty,
      startBetLevel: 1,
    };

    document.addEventListener('keydown', this.onKeyDown);
    this.render();
  }

  /** Trata o botão físico "voltar" no Android. Retorna true se consumiu o evento. */
  public handleBack(): boolean {
    if (this.modal !== 'none') {
      this.modal = 'none';
      this.render();
      return true;
    }
    if (this.screen === 'game') {
      this.onExitRequest();
      return true;
    }
    if (this.lobbyTab !== 'home') {
      this.lobbyTab = 'home';
      this.render();
      return true;
    }
    return false;
  }

  public destroy(): void {
    document.removeEventListener('keydown', this.onKeyDown);
    this.clearAiTimer();
  }

  // ---------------------------------------------------------------------------
  // Derivados
  // ---------------------------------------------------------------------------

  private get dailyAvailable(): boolean {
    return this.profile.lastDailyClaim !== dateKey();
  }

  private get notificationCount(): number {
    let count = 0;
    if (this.dailyAvailable) count += 1;
    if (this.profile.lastNotificationsSeen !== dateKey()) count += 2;
    return count;
  }

  private visibleRooms(): RoomInfo[] {
    return this.rooms.filter((room) => {
      const betOk =
        this.roomFilter.betLevel === 'all' || room.startBetLevel === this.roomFilter.betLevel;
      const diffOk =
        this.roomFilter.difficulty === 'all' ||
        room.difficulty === this.roomFilter.difficulty;
      return betOk && diffOk;
    });
  }

  // ---------------------------------------------------------------------------
  // Controle de áudio, toast, modal
  // ---------------------------------------------------------------------------

  private sfx(name: SoundName): void {
    playSound(name, this.settings.sound);
  }

  private setToast(text: string): void {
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

  private showToast(text: string): void {
    this.setToast(text);
    this.render();
  }

  private openModal(kind: ModalKind): void {
    this.modal = kind;
    this.sfx('tap');
    this.render();
  }

  private closeModal(): void {
    this.modal = 'none';
    this.sfx('tap');
    this.render();
  }

  // ---------------------------------------------------------------------------
  // Persistência
  // ---------------------------------------------------------------------------

  private persist(): void {
    saveSettings(this.settings);
    saveProfile(this.profile);
    saveHistory(this.history);

    if (this.screen === 'game') {
      if (this.state.phase === 'match-over') {
        clearSavedMatch();
        this.savedMatch = null;
      } else {
        const sm: SavedMatch = {
          human: this.state.scores.human,
          ai: this.state.scores.ai,
          difficulty: this.currentMatch.difficulty,
          startBetLevel: this.currentMatch.startBetLevel,
          roomName: this.currentMatch.roomName,
        };
        saveSavedMatch(sm);
        this.savedMatch = sm;
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Fluxo de partida
  // ---------------------------------------------------------------------------

  private clearAiTimer(): void {
    if (this.aiTimer !== null) {
      window.clearTimeout(this.aiTimer);
      this.aiTimer = null;
    }
  }

  private startMatch(
    config: MatchConfig,
    initialScores?: { human: number; ai: number },
  ): void {
    this.clearAiTimer();
    this.currentMatch = config;
    this.recordedMatch = false;
    this.lastTrickCount = 0;
    this.modal = 'none';
    clearSavedMatch();
    this.savedMatch = null;

    this.state = createGameState(initialScores, config.startBetLevel);
    startHand(this.state);
    this.screen = 'game';
    this.sfx('deal');
    this.afterChange();
  }

  private resumeMatch(): void {
    const sm = this.savedMatch;
    if (!sm) return;
    this.startMatch(
      {
        difficulty: sm.difficulty,
        startBetLevel: sm.startBetLevel,
        roomName: sm.roomName,
      },
      { human: sm.human, ai: sm.ai },
    );
  }

  private enterRoom(room: RoomInfo, overrideName?: string): void {
    this.modal = 'none';
    const roomName = overrideName?.trim()
      ? `Sala ${overrideName.trim().toUpperCase()}`
      : room.name;
    this.startMatch({
      difficulty: room.difficulty,
      startBetLevel: room.startBetLevel,
      roomName,
    });
    if (overrideName?.trim()) {
      this.showToast('Sala encontrada! Boa sorte!');
    }
  }

  private challengeFriend(friend: FriendInfo): void {
    this.modal = 'none';
    this.startMatch({
      difficulty: friend.difficulty,
      startBetLevel: friend.startBetLevel,
      roomName: `Amistoso com ${friend.name}`,
    });
    this.showToast(`Amistoso contra ${friend.name}`);
  }

  private afterChange(): void {
    let toastText: string | null = null;

    if (this.state.tricks.length > this.lastTrickCount) {
      const trick = this.state.tricks[this.state.tricks.length - 1];
      if (trick.winner === 'human') toastText = 'Você venceu a rodada!';
      else if (trick.winner === 'ai') toastText = 'A IA venceu a rodada.';
      else toastText = 'Rodada empatada.';
    }
    this.lastTrickCount = this.state.tricks.length;

    if (this.screen === 'game') {
      const rewardToast = this.recordMatchIfNeeded();
      if (rewardToast !== null) toastText = rewardToast;
    }

    this.persist();
    if (toastText !== null) this.setToast(toastText);
    this.render();
    this.scheduleAi();
  }

  private matchReward(): number {
    const base =
      this.currentMatch.difficulty === 'facil'
        ? 40
        : this.currentMatch.difficulty === 'dificil'
          ? 90
          : 60;
    return base + this.currentMatch.startBetLevel * 10;
  }

  private recordMatchIfNeeded(): string | null {
    if (this.state.phase !== 'match-over' || this.recordedMatch) return null;
    this.recordedMatch = true;
    const win = this.state.matchWinner === 'human';
    const reward = win ? this.matchReward() : 0;

    this.profile = {
      ...this.profile,
      matches: this.profile.matches + 1,
      wins: this.profile.wins + (win ? 1 : 0),
      coins: this.profile.coins + reward,
      xp: this.profile.xp + (win ? 60 : 25),
      rankingPoints: Math.max(0, this.profile.rankingPoints + (win ? 25 : -10)),
    };

    const record: MatchRecord = {
      id: `m-${Date.now()}`,
      date: new Date().toISOString(),
      result: win ? 'win' : 'loss',
      playerScore: this.state.scores.human,
      aiScore: this.state.scores.ai,
      difficulty: this.currentMatch.difficulty,
      roomName: this.currentMatch.roomName,
      coinsEarned: reward,
    };

    this.history = [record, ...this.history].slice(0, 50);
    this.sfx(win ? 'win' : 'lose');
    return win ? `+${reward} moedas de recompensa!` : null;
  }

  private scheduleAi(): void {
    this.clearAiTimer();
    if (this.screen !== 'game') return;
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
    if (this.screen !== 'game' || s.phase !== 'playing' || s.turn !== 'ai') return;

    if (
      canCallBet(s, 'ai') &&
      aiShouldCallBet(s, this.currentMatch.difficulty)
    ) {
      const err = requestBet(s, 'ai');
      if (err === null && s.pendingBet !== null) {
        this.sfx('bet');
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
    this.sfx('card');
    this.afterChange();
  }

  private aiRespondBet(): void {
    const s = this.state;
    if (
      this.screen !== 'game' ||
      s.phase !== 'bet-response' ||
      s.pendingBet === null ||
      s.pendingBet.by !== 'human'
    ) {
      return;
    }

    const accept = aiShouldAccept(s, s.pendingBet.level, this.currentMatch.difficulty);
    const err = respondBet(s, 'ai', accept);
    if (err !== null) return;

    this.sfx(accept ? 'accept' : 'run');
    this.showToast(accept ? 'A IA aceitou!' : 'A IA correu!');
    this.afterChange();
  }

  // ---------------------------------------------------------------------------
  // Ações do jogador no jogo
  // ---------------------------------------------------------------------------

  private onCardClick(cardId: string): void {
    const s = this.state;
    if (this.screen !== 'game' || s.phase !== 'playing' || s.turn !== 'human') return;
    const err = playCard(s, 'human', cardId);
    if (err !== null) {
      this.showToast(err);
      return;
    }
    this.sfx('card');
    this.afterChange();
  }

  private onBetClick(): void {
    const s = this.state;
    if (this.screen !== 'game') return;
    const err = requestBet(s, 'human');
    if (err !== null) {
      this.showToast(err);
      return;
    }
    if (s.pendingBet !== null) {
      this.sfx('bet');
      this.showToast(`Você pediu ${BET_LABELS[s.pendingBet.level]}!`);
    }
    this.afterChange();
  }

  private onAcceptClick(): void {
    const s = this.state;
    if (
      this.screen !== 'game' ||
      s.phase !== 'bet-response' ||
      s.pendingBet === null ||
      s.pendingBet.by !== 'ai'
    ) {
      return;
    }
    const err = respondBet(s, 'human', true);
    if (err !== null) {
      this.showToast(err);
      return;
    }
    this.sfx('accept');
    this.showToast('Você aceitou!');
    this.afterChange();
  }

  private onRunClick(): void {
    const s = this.state;
    if (this.screen !== 'game') return;

    if (s.phase === 'bet-response' && s.pendingBet !== null && s.pendingBet.by === 'ai') {
      const err = respondBet(s, 'human', false);
      if (err !== null) {
        this.showToast(err);
        return;
      }
      this.sfx('run');
      this.showToast('Você correu.');
      this.afterChange();
      return;
    }

    if (s.phase === 'playing') {
      const err = concedeHand(s, 'human');
      if (err !== null) {
        this.showToast(err);
        return;
      }
      this.sfx('run');
      this.showToast('Você correu da mão.');
      this.afterChange();
    }
  }

  private onNextHand(): void {
    const s = this.state;
    if (this.screen !== 'game' || s.phase !== 'hand-over') return;
    startHand(s);
    this.lastTrickCount = 0;
    this.sfx('deal');
    this.afterChange();
  }

  private onRematch(): void {
    if (this.screen !== 'game') return;
    this.startMatch({ ...this.currentMatch });
  }

  private onExitRequest(): void {
    if (this.screen !== 'game') return;
    if (this.state.phase === 'match-over') {
      this.exitToLobby();
      return;
    }
    const hasProgress =
      this.state.scores.human > 0 ||
      this.state.scores.ai > 0 ||
      this.state.tricks.length > 0 ||
      this.state.currentTrick.length > 0 ||
      this.state.hands.human.length < 3;
    if (!hasProgress) {
      this.exitToLobby();
      return;
    }
    this.openModal('exit-confirm');
  }

  private exitToLobby(): void {
    this.clearAiTimer();
    this.modal = 'none';
    this.screen = 'lobby';
    this.lobbyTab = 'home';
    this.sfx('tap');
    this.persist();
    this.render();
  }

  // ---------------------------------------------------------------------------
  // Ações do lobby
  // ---------------------------------------------------------------------------

  private openCreateRoom(): void {
    this.createDraft = {
      name: `Sala do ${this.profile.name}`,
      difficulty: this.settings.difficulty,
      startBetLevel: 1,
    };
    this.openModal('create-room');
  }

  private confirmCreateRoom(): void {
    const name = this.createDraft.name.trim() || `Sala do ${this.profile.name}`;
    this.modal = 'none';
    this.startMatch({
      difficulty: this.createDraft.difficulty,
      startBetLevel: this.createDraft.startBetLevel,
      roomName: name,
    });
  }

  private openJoinRoom(): void {
    this.joinDraft = '';
    this.openModal('join-room');
  }

  private confirmJoinRoom(): void {
    const pool = this.visibleRooms().length > 0 ? this.visibleRooms() : this.rooms;
    const room = pool[Math.floor(Math.random() * pool.length)] ?? this.rooms[0];
    if (!room) return;
    this.enterRoom(room, this.joinDraft);
  }

  private refreshRooms(): void {
    this.rooms = generateRooms(12);
    this.sfx('tap');
    this.setToast('Salas atualizadas');
    this.render();
  }

  private openNotifications(): void {
    this.profile = { ...this.profile, lastNotificationsSeen: dateKey() };
    saveProfile(this.profile);
    this.openModal('notifications');
  }

  private claimDaily(): void {
    if (!this.dailyAvailable) {
      this.showToast('Bônus diário já resgatado hoje.');
      return;
    }
    this.profile = {
      ...this.profile,
      coins: this.profile.coins + 100,
      lastDailyClaim: dateKey(),
    };
    this.sfx('coin');
    this.persist();
    this.setToast('Bônus diário: +100 moedas');
    this.render();
  }

  private updateName(value: string): void {
    const name = value.trim().slice(0, 20);
    if (name.length === 0) {
      this.render();
      return;
    }
    if (name === this.profile.name) return;
    this.profile = { ...this.profile, name };
    this.persist();
    this.render();
  }

  private updateAvatar(avatar: string): void {
    if (this.profile.avatar === avatar) return;
    this.profile = { ...this.profile, avatar };
    this.sfx('tap');
    this.persist();
    this.render();
  }

  private toggleSound(): void {
    const next = !this.settings.sound;
    this.settings = { ...this.settings, sound: next };
    if (next) this.sfx('tap');
    this.persist();
    this.render();
  }

  private toggleAnimations(): void {
    this.settings = { ...this.settings, animations: !this.settings.animations };
    this.persist();
    this.render();
  }

  private setDifficulty(d: Difficulty): void {
    this.settings = { ...this.settings, difficulty: d };
    this.sfx('tap');
    this.persist();
    this.render();
  }

  private resetStats(): void {
    this.profile = {
      ...this.profile,
      matches: 0,
      wins: 0,
      rankingPoints: 1000,
    };
    this.modal = 'none';
    this.sfx('tap');
    this.persist();
    this.setToast('Estatísticas zeradas.');
    this.render();
  }

  private setBetFilter(level: BetLevel | 'all'): void {
    this.roomFilter = { ...this.roomFilter, betLevel: level };
    this.sfx('tap');
    this.render();
  }

  private setDiffFilter(d: Difficulty | 'all'): void {
    this.roomFilter = { ...this.roomFilter, difficulty: d };
    this.sfx('tap');
    this.render();
  }

  private clearFilters(): void {
    this.roomFilter = { betLevel: 'all', difficulty: 'all' };
    this.sfx('tap');
    this.render();
  }

  // ---------------------------------------------------------------------------
  // Renderização
  // ---------------------------------------------------------------------------

  public render(): void {
    patchChildren(this.root, [this.view()]);
  }

  private view(): VNode {
    const lobbyCallbacks: LobbyCallbacks = {
      onTab: (tab) => {
        this.lobbyTab = tab;
        this.sfx('tap');
        this.render();
      },
      onCreateRoom: () => this.openCreateRoom(),
      onJoinRoom: () => this.openJoinRoom(),
      onEnterRoom: (room) => this.enterRoom(room),
      onRefreshRooms: () => this.refreshRooms(),
      onOpenFilters: () => this.openModal('filters'),
      onOpenStore: () => this.openModal('store'),
      onOpenNotifications: () => this.openNotifications(),
      onOpenSettings: () => this.openModal('settings'),
      onResumeMatch: () => this.resumeMatch(),
      onClaimDaily: () => this.claimDaily(),
      onUpdateName: (name) => this.updateName(name),
      onUpdateAvatar: (avatar) => this.updateAvatar(avatar),
      onToggleSound: () => this.toggleSound(),
      onToggleAnimations: () => this.toggleAnimations(),
      onSetDifficulty: (d) => this.setDifficulty(d),
      onOpenResetConfirm: () => this.openModal('confirm-reset'),
      onChallengeFriend: (friend) => this.challengeFriend(friend),
    };

    const screenNode =
      this.screen === 'game'
        ? renderGameScreen(this.state, {
            onCard: (id) => this.onCardClick(id),
            onBet: () => this.onBetClick(),
            onAccept: () => this.onAcceptClick(),
            onRun: () => this.onRunClick(),
            onNextHand: () => this.onNextHand(),
            onRematch: () => this.onRematch(),
            onExitLobby: () => this.exitToLobby(),
            onOpenHistory: () => this.openModal('hand-history'),
            onOpenSettings: () => this.openModal('settings'),
            onExitRequest: () => this.onExitRequest(),
          })
        : renderLobby({
            tab: this.lobbyTab,
            profile: this.profile,
            settings: this.settings,
            rooms: this.visibleRooms(),
            savedMatch: this.savedMatch,
            history: this.history,
            notificationCount: this.notificationCount,
            callbacks: lobbyCallbacks,
          });

    return h(
      'div',
      { attrs: { class: `app${this.settings.animations ? '' : ' no-anim'}` } },
      screenNode,
      this.renderModal(),
      this.viewToast(),
    );
  }

  private renderModal(): VNode | null {
    if (this.modal === 'none') return null;
    const content = this.modalContent();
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
        {
          attrs: {
            class: `modal-card modal-${this.modal}`,
            role: 'dialog',
            'aria-modal': 'true',
          },
        },
        ...content,
      ),
    );
  }

  private modalContent(): VNode[] {
    switch (this.modal) {
      case 'settings':
        return this.settingsModal();
      case 'hand-history':
        return this.handHistoryModal();
      case 'notifications':
        return this.notificationsModal();
      case 'store':
        return this.storeModal();
      case 'create-room':
        return this.createRoomModal();
      case 'join-room':
        return this.joinRoomModal();
      case 'filters':
        return this.filtersModal();
      case 'confirm-reset':
        return this.confirmResetModal();
      case 'exit-confirm':
        return this.exitConfirmModal();
      case 'none':
        return [];
    }
  }

  private toggleRow(label: string, value: boolean, onToggle: () => void): VNode {
    return h(
      'button',
      {
        attrs: {
          class: 'toggle-row',
          type: 'button',
          'aria-pressed': value ? 'true' : 'false',
        },
        on: { click: onToggle },
      },
      h('span', { attrs: { class: 'modal-label' } }, label),
      h('span', { attrs: { class: `switch${value ? ' is-on' : ''}` } }, value ? 'ON' : 'OFF'),
    );
  }

  private settingsModal(): VNode[] {
    const diffs: Difficulty[] = ['facil', 'normal', 'dificil'];
    return [
      h('h2', { attrs: { class: 'modal-title' } }, 'Ajustes'),
      this.toggleRow('Som', this.settings.sound, () => this.toggleSound()),
      this.toggleRow('Animações', this.settings.animations, () => this.toggleAnimations()),
      h(
        'div',
        { attrs: { class: 'modal-row' } },
        h('span', { attrs: { class: 'modal-label' } }, 'Dificuldade padrão da IA'),
        h(
          'div',
          { attrs: { class: 'chips' } },
          ...diffs.map((d) =>
            h(
              'button',
              {
                key: `settings-diff-${d}`,
                attrs: {
                  class: `chip${this.settings.difficulty === d ? ' is-selected' : ''}`,
                  type: 'button',
                },
                on: { click: () => this.setDifficulty(d) },
              },
              difficultyLabel(d),
            ),
          ),
        ),
      ),
      h(
        'p',
        { attrs: { class: 'modal-note' } },
        'A dificuldade padrão vale para novas salas. Partidas em andamento mantêm a dificuldade da sala.',
      ),
      h(
        'button',
        {
          attrs: { class: 'btn btn-ghost', type: 'button' },
          on: { click: () => this.closeModal() },
        },
        'FECHAR',
      ),
    ];
  }

  private handHistoryModal(): VNode[] {
    const hands = [...this.state.history].reverse();
    const rows: VNode[] = [];
    if (hands.length === 0) {
      rows.push(
        h(
          'p',
          { attrs: { class: 'modal-note' } },
          'Nenhuma mão finalizada nesta partida ainda.',
        ),
      );
    } else {
      for (const sum of hands) {
        rows.push(
          h(
            'div',
            {
              key: `hand-hist-${sum.handNumber}-${sum.tricks.length}-${sum.points}`,
              attrs: { class: 'hist-row' },
            },
            h('span', { attrs: { class: 'hist-num' } }, `#${sum.handNumber}`),
            h(
              'span',
              { attrs: { class: 'hist-desc' } },
              `${handSummaryTitle(sum)} — ${handSummaryPoints(sum)}`,
            ),
          ),
        );
      }
    }
    return [
      h('h2', { attrs: { class: 'modal-title' } }, 'Histórico da partida'),
      h('div', { attrs: { class: 'hist-list' } }, ...rows),
      h(
        'button',
        {
          attrs: { class: 'btn btn-ghost', type: 'button' },
          on: { click: () => this.closeModal() },
        },
        'FECHAR',
      ),
    ];
  }

  private notificationsModal(): VNode[] {
    const daily = this.dailyAvailable;
    return [
      h('h2', { attrs: { class: 'modal-title' } }, 'Notificações'),
      h(
        'div',
        { attrs: { class: 'notification-item' } },
        h('span', { attrs: { class: 'notification-icon gold-icon' } }, '🎁'),
        h(
          'div',
          { attrs: { class: 'notification-body' } },
          h(
            'div',
            { attrs: { class: 'notification-title' } },
            daily ? 'Bônus diário disponível' : 'Bônus diário resgatado',
          ),
          h(
            'div',
            { attrs: { class: 'notification-text' } },
            daily
              ? 'Resgate +100 moedas grátis hoje.'
              : 'Você já resgatou o bônus de hoje. Volte amanhã!',
          ),
          daily
            ? h(
                'button',
                {
                  attrs: { class: 'btn btn-small btn-green', type: 'button' },
                  on: { click: () => this.claimDaily() },
                },
                'RESGATAR +100',
              )
            : null,
        ),
      ),
      h(
        'div',
        { attrs: { class: 'notification-item' } },
        h('span', { attrs: { class: 'notification-icon gold-icon' } }, '🃏'),
        h(
          'div',
          { attrs: { class: 'notification-body' } },
          h('div', { attrs: { class: 'notification-title' } }, 'Bem-vindo ao Truco BR!'),
          h(
            'div',
            { attrs: { class: 'notification-text' } },
            'Jogue partidas contra a IA e suba no ranking offline.',
          ),
        ),
      ),
      h(
        'div',
        { attrs: { class: 'notification-item' } },
        h('span', { attrs: { class: 'notification-icon gold-icon' } }, '💡'),
        h(
          'div',
          { attrs: { class: 'notification-body' } },
          h('div', { attrs: { class: 'notification-title' } }, 'Dica de manilha'),
          h(
            'div',
            { attrs: { class: 'notification-text' } },
            'Manilhas: ♣ > ♥ > ♠ > ♦. Use o Truco quando tiver cartas fortes!',
          ),
        ),
      ),
      h(
        'button',
        {
          attrs: { class: 'btn btn-ghost', type: 'button' },
          on: { click: () => this.closeModal() },
        },
        'FECHAR',
      ),
    ];
  }

  private storeModal(): VNode[] {
    const daily = this.dailyAvailable;
    return [
      h('h2', { attrs: { class: 'modal-title' } }, 'Loja de moedas'),
      h(
        'div',
        { attrs: { class: 'bonus-card' } },
        h(
          'div',
          { attrs: { class: 'bonus-info' } },
          h('div', { attrs: { class: 'bonus-title' } }, 'Bônus diário'),
          h(
            'div',
            { attrs: { class: 'bonus-text' } },
            daily ? 'Resgate +100 moedas agora.' : 'Já resgatado hoje. Volte amanhã!',
          ),
        ),
        daily
          ? h(
              'button',
              {
                attrs: { class: 'btn btn-small btn-green', type: 'button' },
                on: { click: () => this.claimDaily() },
              },
              '+100',
            )
          : h('span', { attrs: { class: 'tag' } }, 'OK'),
      ),
      h(
        'p',
        { attrs: { class: 'modal-note' } },
        'Moedas são ganhas vencendo partidas: Fácil +40, Normal +60, Difícil +90, mais um bônus conforme o valendo da sala.',
      ),
      h(
        'button',
        {
          attrs: { class: 'btn btn-primary', type: 'button' },
          on: { click: () => this.openCreateRoom() },
        },
        'JOGAR AGORA',
      ),
      h(
        'button',
        {
          attrs: { class: 'btn btn-ghost', type: 'button' },
          on: { click: () => this.closeModal() },
        },
        'FECHAR',
      ),
    ];
  }

  private createRoomModal(): VNode[] {
    const diffs: Difficulty[] = ['facil', 'normal', 'dificil'];
    const betLevels: BetLevel[] = [0, 1, 2, 3];
    return [
      h('h2', { attrs: { class: 'modal-title' } }, 'Criar sala'),
      h(
        'div',
        { attrs: { class: 'modal-row' } },
        h('span', { attrs: { class: 'modal-label' } }, 'Nome da sala'),
        h('input', {
          attrs: {
            class: 'text-input',
            type: 'text',
            maxlength: 24,
            value: this.createDraft.name,
            placeholder: 'Digite o nome da sala',
            'aria-label': 'Nome da sala',
          },
          on: {
            input: (ev) => {
              this.createDraft.name = (ev.target as HTMLInputElement).value;
            },
            keydown: (ev) => {
              const kev = ev as KeyboardEvent;
              if (kev.key === 'Enter') {
                kev.preventDefault();
                this.confirmCreateRoom();
              }
            },
          },
        }),
      ),
      h(
        'div',
        { attrs: { class: 'modal-row' } },
        h('span', { attrs: { class: 'modal-label' } }, 'Dificuldade da IA'),
        h(
          'div',
          { attrs: { class: 'chips' } },
          ...diffs.map((d) =>
            h(
              'button',
              {
                key: `create-diff-${d}`,
                attrs: {
                  class: `chip${this.createDraft.difficulty === d ? ' is-selected' : ''}`,
                  type: 'button',
                },
                on: {
                  click: () => {
                    this.createDraft = { ...this.createDraft, difficulty: d };
                    this.sfx('tap');
                    this.render();
                  },
                },
              },
              difficultyLabel(d),
            ),
          ),
        ),
      ),
      h(
        'div',
        { attrs: { class: 'modal-row' } },
        h('span', { attrs: { class: 'modal-label' } }, 'Valendo por mão'),
        h(
          'div',
          { attrs: { class: 'chips' } },
          ...betLevels.map((level) =>
            h(
              'button',
              {
                key: `create-bet-${level}`,
                attrs: {
                  class: `chip${this.createDraft.startBetLevel === level ? ' is-selected' : ''}`,
                  type: 'button',
                },
                on: {
                  click: () => {
                    this.createDraft = { ...this.createDraft, startBetLevel: level };
                    this.sfx('tap');
                    this.render();
                  },
                },
              },
              `Valendo ${BET_VALUES[level]}`,
            ),
          ),
        ),
      ),
      h(
        'button',
        {
          attrs: { class: 'btn btn-primary', type: 'button' },
          on: { click: () => this.confirmCreateRoom() },
        },
        'INICIAR PARTIDA',
      ),
      h(
        'button',
        {
          attrs: { class: 'btn btn-ghost', type: 'button' },
          on: { click: () => this.closeModal() },
        },
        'CANCELAR',
      ),
    ];
  }

  private joinRoomModal(): VNode[] {
    const saved = this.savedMatch;

    const resumeBox: VNode | null =
      saved && saved.human + saved.ai > 0
        ? h(
            'div',
            { attrs: { class: 'resume-banner resume-banner-modal' } },
            h(
              'div',
              { attrs: { class: 'resume-info' } },
              h('div', { attrs: { class: 'resume-title' } }, 'Partida em andamento'),
              h(
                'div',
                { attrs: { class: 'resume-sub' } },
                `${saved.roomName} • Você ${saved.human} × ${saved.ai} IA`,
              ),
            ),
            h(
              'button',
              {
                attrs: { class: 'btn-resume', type: 'button' },
                on: { click: () => this.resumeMatch() },
              },
              'CONTINUAR',
            ),
          )
        : null;

    const suggestions = this.rooms.slice(0, 3).map((room) =>
      h(
        'div',
        { key: `join-sugg-${room.id}`, attrs: { class: 'suggestion-row' } },
        h(
          'div',
          { attrs: { class: 'suggestion-info' } },
          h('div', { attrs: { class: 'suggestion-name' } }, room.name),
          h(
            'div',
            { attrs: { class: 'suggestion-sub' } },
            `Valendo ${BET_VALUES[room.startBetLevel]} • ${difficultyLabel(room.difficulty)}`,
          ),
        ),
        h(
          'button',
          {
            attrs: { class: 'btn btn-small btn-green', type: 'button' },
            on: { click: () => this.enterRoom(room) },
          },
          'ENTRAR',
        ),
      ),
    );

    const content: VNode[] = [
      h('h2', { attrs: { class: 'modal-title' } }, 'Entrar em sala'),
    ];

    if (resumeBox !== null) {
      content.push(resumeBox);
    }

    content.push(
      h(
        'div',
        { attrs: { class: 'modal-row' } },
        h('span', { attrs: { class: 'modal-label' } }, 'Código da sala (opcional)'),
        h('input', {
          attrs: {
            class: 'text-input',
            type: 'text',
            maxlength: 12,
            value: this.joinDraft,
            placeholder: 'Ex.: TRUCO10',
            'aria-label': 'Código da sala',
          },
          on: {
            input: (ev) => {
              this.joinDraft = (ev.target as HTMLInputElement).value;
            },
            keydown: (ev) => {
              const kev = ev as KeyboardEvent;
              if (kev.key === 'Enter') {
                kev.preventDefault();
                this.confirmJoinRoom();
              }
            },
          },
        }),
      ),
      h(
        'button',
        {
          attrs: { class: 'btn btn-primary', type: 'button' },
          on: { click: () => this.confirmJoinRoom() },
        },
        'BUSCAR E ENTRAR',
      ),
      h('span', { attrs: { class: 'modal-label' } }, 'Salas sugeridas'),
      h('div', { attrs: { class: 'suggestions' } }, ...suggestions),
      h(
        'button',
        {
          attrs: { class: 'btn btn-ghost', type: 'button' },
          on: { click: () => this.closeModal() },
        },
        'FECHAR',
      ),
    );

    return content;
  }


  private filtersModal(): VNode[] {
    const betOptions: Array<BetLevel | 'all'> = ['all', 0, 1, 2, 3];
    const diffOptions: Array<Difficulty | 'all'> = ['all', 'facil', 'normal', 'dificil'];
    const betLabel = (level: BetLevel | 'all'): string =>
      level === 'all' ? 'Todos' : `${BET_VALUES[level]}`;
    const diffLabel = (d: Difficulty | 'all'): string =>
      d === 'all' ? 'Todas' : difficultyLabel(d);

    return [
      h('h2', { attrs: { class: 'modal-title' } }, 'Filtros das salas'),
      h(
        'div',
        { attrs: { class: 'modal-row' } },
        h('span', { attrs: { class: 'modal-label' } }, 'Valendo'),
        h(
          'div',
          { attrs: { class: 'chips' } },
          ...betOptions.map((option) =>
            h(
              'button',
              {
                key: `filter-bet-${option}`,
                attrs: {
                  class: `chip${this.roomFilter.betLevel === option ? ' is-selected' : ''}`,
                  type: 'button',
                },
                on: { click: () => this.setBetFilter(option) },
              },
              betLabel(option),
            ),
          ),
        ),
      ),
      h(
        'div',
        { attrs: { class: 'modal-row' } },
        h('span', { attrs: { class: 'modal-label' } }, 'Dificuldade'),
        h(
          'div',
          { attrs: { class: 'chips' } },
          ...diffOptions.map((option) =>
            h(
              'button',
              {
                key: `filter-diff-${option}`,
                attrs: {
                  class: `chip${this.roomFilter.difficulty === option ? ' is-selected' : ''}`,
                  type: 'button',
                },
                on: { click: () => this.setDiffFilter(option) },
              },
              diffLabel(option),
            ),
          ),
        ),
      ),
      h(
        'button',
        {
          attrs: { class: 'btn btn-primary', type: 'button' },
          on: { click: () => this.closeModal() },
        },
        'VER SALAS',
      ),
      h(
        'button',
        {
          attrs: { class: 'btn btn-ghost', type: 'button' },
          on: { click: () => this.clearFilters() },
        },
        'LIMPAR FILTROS',
      ),
    ];
  }

  private confirmResetModal(): VNode[] {
    return [
      h('h2', { attrs: { class: 'modal-title' } }, 'Zerar estatísticas'),
      h(
        'p',
        { attrs: { class: 'modal-note' } },
        'Tem certeza? Partidas, vitórias e pontos de ranking serão zerados. Coins, nível e nome serão mantidos.',
      ),
      h(
        'div',
        { attrs: { class: 'modal-actions' } },
        h(
          'button',
          {
            attrs: { class: 'btn btn-ghost', type: 'button' },
            on: { click: () => this.closeModal() },
          },
          'CANCELAR',
        ),
        h(
          'button',
          {
            attrs: { class: 'btn btn-danger', type: 'button' },
            on: { click: () => this.resetStats() },
          },
          'ZERAR',
        ),
      ),
    ];
  }

  private exitConfirmModal(): VNode[] {
    return [
      h('h2', { attrs: { class: 'modal-title' } }, 'Sair da partida?'),
      h(
        'p',
        { attrs: { class: 'modal-note' } },
        'O placar atual será salvo. Você poderá continuar depois pelo lobby.',
      ),
      h(
        'div',
        { attrs: { class: 'modal-actions' } },
        h(
          'button',
          {
            attrs: { class: 'btn btn-ghost', type: 'button' },
            on: { click: () => this.closeModal() },
          },
          'FICAR',
        ),
        h(
          'button',
          {
            attrs: { class: 'btn btn-danger', type: 'button' },
            on: { click: () => this.exitToLobby() },
          },
          'SAIR',
        ),
      ),
    ];
  }

  private viewToast(): VNode | null {
    if (this.toast === null) return null;
    return h(
      'div',
      { attrs: { class: 'toast', role: 'status', 'aria-live': 'polite' } },
      this.toast.text,
    );
  }
}