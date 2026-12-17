import type { Difficulty } from '../ai/ai';
import { BET_VALUES } from '../game/rules';
import type { BetLevel, Card, Rank, Suit } from '../game/types';
import {
  dateKey,
  levelFromXp,
  xpProgressPercent,
  type MatchRecord,
  type Profile,
  type SavedMatch,
  type Settings,
} from '../storage/storage';
import { cardView } from './cards';
import { h, type VNode } from './dom';

export type LobbyTab = 'home' | 'ranking' | 'friends' | 'history' | 'profile';

export interface RoomInfo {
  id: string;
  name: string;
  difficulty: Difficulty;
  startBetLevel: BetLevel;
  cards: Card[];
}

export interface FriendInfo {
  id: string;
  name: string;
  avatar: string;
  level: number;
  difficulty: Difficulty;
  startBetLevel: BetLevel;
  tagline: string;
}

export interface RankingEntry {
  id: string;
  name: string;
  avatar: string;
  level: number;
  points: number;
  isUser: boolean;
}

export interface LobbyCallbacks {
  onTab(tab: LobbyTab): void;
  onCreateRoom(): void;
  onJoinRoom(): void;
  onEnterRoom(room: RoomInfo): void;
  onRefreshRooms(): void;
  onOpenFilters(): void;
  onOpenStore(): void;
  onOpenNotifications(): void;
  onOpenSettings(): void;
  onResumeMatch(): void;
  onClaimDaily(): void;
  onUpdateName(name: string): void;
  onUpdateAvatar(avatar: string): void;
  onToggleSound(): void;
  onToggleAnimations(): void;
  onSetDifficulty(d: Difficulty): void;
  onOpenResetConfirm(): void;
  onChallengeFriend(friend: FriendInfo): void;
}

export interface LobbyViewProps {
  tab: LobbyTab;
  profile: Profile;
  settings: Settings;
  rooms: RoomInfo[];
  savedMatch: SavedMatch | null;
  history: MatchRecord[];
  notificationCount: number;
  callbacks: LobbyCallbacks;
}

const ROOM_NAMES: readonly string[] = [
  'Sala do Zé',
  'Truco Animado',
  'Mata-Mata BR',
  'Sala do João',
  'Desafio do Zico',
  'Esquenta Truco',
  'Mesa dos Cria',
  'Truco & Café',
  'Sala da Vitória',
  'Roleta do Truco',
  'Arena Paulista',
  'Clube do Truco',
  'Sala do Bento',
  'Truco na Laje',
  'Mesa Quente',
];

const BET_SEQUENCE: readonly BetLevel[] = [0, 1, 2, 1, 0, 2, 1, 0, 2, 3, 1, 0];
const DIFF_SEQUENCE: readonly Difficulty[] = [
  'normal',
  'facil',
  'normal',
  'dificil',
  'facil',
  'normal',
  'dificil',
  'normal',
  'facil',
  'normal',
  'dificil',
  'normal',
];

const MOCK_RANKS: readonly Rank[] = [1, 2, 3, 4, 5, 6, 7, 11, 12, 13];
const MOCK_SUITS: readonly Suit[] = ['ouros', 'espadas', 'copas', 'paus'];

function shuffleArray<T>(source: readonly T[]): T[] {
  const out = [...source];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

function randomRoomCard(roomIndex: number, slot: number): Card {
  const rank = MOCK_RANKS[Math.floor(Math.random() * MOCK_RANKS.length)] ?? 1;
  const suit = MOCK_SUITS[Math.floor(Math.random() * MOCK_SUITS.length)] ?? 'paus';
  return {
    id: `room-${roomIndex}-${slot}-${rank}-${suit}-${Math.random().toString(36).slice(2, 6)}`,
    rank,
    suit,
  };
}

export function generateRooms(count = 12): RoomInfo[] {
  const names = shuffleArray(ROOM_NAMES);
  const bets = shuffleArray(BET_SEQUENCE);
  const diffs = shuffleArray(DIFF_SEQUENCE);
  const stamp = Date.now().toString(36);
  const rooms: RoomInfo[] = [];
  for (let i = 0; i < count; i += 1) {
    rooms.push({
      id: `room-${stamp}-${i}`,
      name: names[i % names.length] ?? `Sala ${i + 1}`,
      difficulty: diffs[i % diffs.length] ?? 'normal',
      startBetLevel: bets[i % bets.length] ?? 0,
      cards: [randomRoomCard(i, 0), randomRoomCard(i, 1), randomRoomCard(i, 2)],
    });
  }
  return rooms;
}

interface BotRanking {
  id: string;
  name: string;
  avatar: string;
  level: number;
  points: number;
}

const BOT_RANKING: readonly BotRanking[] = [
  { id: 'b1', name: 'Zé do Truco', avatar: '🤠', level: 14, points: 1585 },
  { id: 'b2', name: 'Dona Maria', avatar: '👵', level: 13, points: 1510 },
  { id: 'b3', name: 'Rei de Copas', avatar: '🤴', level: 15, points: 1460 },
  { id: 'b4', name: 'Ana Carteada', avatar: '👩', level: 11, points: 1402 },
  { id: 'b5', name: 'Professor Truco', avatar: '🧔', level: 12, points: 1360 },
  { id: 'b6', name: 'Mestre das Manilhas', avatar: '🧙', level: 13, points: 1310 },
  { id: 'b7', name: 'Beto Baraio', avatar: '😎', level: 10, points: 1275 },
  { id: 'b8', name: 'Paty Truco', avatar: '👧', level: 9, points: 1210 },
  { id: 'b9', name: 'Seu Bento', avatar: '👴', level: 8, points: 1165 },
  { id: 'b10', name: 'Tia da Mesa', avatar: '👩‍🦰', level: 7, points: 1120 },
];

function buildRanking(profile: Profile): RankingEntry[] {
  const entries: RankingEntry[] = BOT_RANKING.map((b) => ({ ...b, isUser: false }));
  entries.push({
    id: 'user',
    name: profile.name,
    avatar: profile.avatar,
    level: levelFromXp(profile.xp),
    points: profile.rankingPoints,
    isUser: true,
  });
  entries.sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));
  return entries;
}

export const FRIENDS: readonly FriendInfo[] = [
  {
    id: 'f1',
    name: 'Zé do Truco',
    avatar: '🤠',
    level: 14,
    difficulty: 'dificil',
    startBetLevel: 1,
    tagline: 'Difícil • Valendo 3',
  },
  {
    id: 'f2',
    name: 'Ana Carteada',
    avatar: '👩',
    level: 11,
    difficulty: 'normal',
    startBetLevel: 0,
    tagline: 'Normal • Valendo 1',
  },
  {
    id: 'f3',
    name: 'Professor Truco',
    avatar: '🧔',
    level: 12,
    difficulty: 'facil',
    startBetLevel: 0,
    tagline: 'Fácil • Valendo 1',
  },
  {
    id: 'f4',
    name: 'Dona Maria',
    avatar: '👵',
    level: 13,
    difficulty: 'normal',
    startBetLevel: 1,
    tagline: 'Normal • Valendo 3',
  },
  {
    id: 'f5',
    name: 'Rei de Copas',
    avatar: '🤴',
    level: 15,
    difficulty: 'dificil',
    startBetLevel: 2,
    tagline: 'Difícil • Valendo 6',
  },
];

export function difficultyLabel(d: Difficulty): string {
  if (d === 'facil') return 'Fácil';
  if (d === 'dificil') return 'Difícil';
  return 'Normal';
}

function formatNumber(n: number): string {
  return String(Math.floor(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm} ${hh}:${min}`;
}

const TABS: readonly { id: LobbyTab; label: string; icon: string }[] = [
  { id: 'home', label: 'Início', icon: '🏠' },
  { id: 'ranking', label: 'Ranking', icon: '🏆' },
  { id: 'friends', label: 'Amigos', icon: '👥' },
  { id: 'history', label: 'Histórico', icon: '🕘' },
  { id: 'profile', label: 'Perfil', icon: '👤' },
];

const AVATARS: readonly string[] = ['🤠', '😎', '🧑‍🌾', '👩', '🦊', '🐯', '🤖', '👑', '🐼', '🎩'];

export function renderLobby(props: LobbyViewProps): VNode {
  return h(
    'div',
    { key: 'screen-lobby', attrs: { class: 'lobby' } },
    renderHeader(props),
    h(
      'main',
      { key: `lobby-content-${props.tab}`, attrs: { class: 'lobby-content' } },
      renderTab(props),
    ),
    renderBottomNav(props),
  );
}

function renderHeader(props: LobbyViewProps): VNode {
  const { profile, callbacks, notificationCount } = props;
  const level = levelFromXp(profile.xp);
  const pct = xpProgressPercent(profile.xp);
  return h(
    'header',
    { attrs: { class: 'lobby-header' } },
    h(
      'div',
      {
        attrs: { class: 'profile-mini', role: 'button', tabindex: 0 },
        on: {
          click: () => callbacks.onTab('profile'),
          keydown: (ev) => {
            const kev = ev as KeyboardEvent;
            if (kev.key === 'Enter' || kev.key === ' ') {
              kev.preventDefault();
              callbacks.onTab('profile');
            }
          },
        },
      },
      h(
        'div',
        { attrs: { class: 'avatar' } },
        h('span', { attrs: { class: 'avatar-emoji' } }, profile.avatar),
        h('i', { attrs: { class: 'online-dot' } }),
      ),
      h(
        'div',
        { attrs: { class: 'profile-meta' } },
        h('div', { attrs: { class: 'profile-name' } }, profile.name),
        h('div', { attrs: { class: 'profile-level' } }, `Nível ${level}`),
        h(
          'div',
          { attrs: { class: 'xp-bar' } },
          h('i', { attrs: { class: 'xp-fill', style: `width:${pct}%` } }),
        ),
      ),
    ),
    h(
      'div',
      { attrs: { class: 'header-right' } },
      h(
        'div',
        { attrs: { class: 'coins-pill' } },
        h('span', { attrs: { class: 'coin-icon' } }, '★'),
        h('b', { attrs: { class: 'coins-value' } }, formatNumber(profile.coins)),
        h(
          'button',
          {
            attrs: { class: 'coin-plus', type: 'button', 'aria-label': 'Loja de moedas' },
            on: { click: () => callbacks.onOpenStore() },
          },
          '+',
        ),
      ),
      h(
        'button',
        {
          attrs: { class: 'icon-btn bell', type: 'button', 'aria-label': 'Notificações' },
          on: { click: () => callbacks.onOpenNotifications() },
        },
        h('span', { attrs: { class: 'gold-icon' } }, '🔔'),
        notificationCount > 0
          ? h('span', { attrs: { class: 'badge' } }, String(notificationCount))
          : null,
      ),
      h(
        'button',
        {
          attrs: { class: 'icon-btn gear', type: 'button', 'aria-label': 'Ajustes' },
          on: { click: () => callbacks.onOpenSettings() },
        },
        h('span', { attrs: { class: 'gold-icon' } }, '⚙️'),
      ),
    ),
  );
}

function renderTab(props: LobbyViewProps): VNode {
  switch (props.tab) {
    case 'home':
      return renderHome(props);
    case 'ranking':
      return renderRanking(props);
    case 'friends':
      return renderFriends(props);
    case 'history':
      return renderHistory(props);
    case 'profile':
      return renderProfile(props);
  }
}

function renderHome(props: LobbyViewProps): VNode {
  const { profile, rooms, savedMatch, callbacks } = props;
  const resumePoints = savedMatch ? savedMatch.human + savedMatch.ai : 0;

  const resumeBanner =
    savedMatch && resumePoints > 0
      ? h(
          'div',
          { attrs: { class: 'resume-banner' } },
          h(
            'div',
            { attrs: { class: 'resume-info' } },
            h('div', { attrs: { class: 'resume-title' } }, 'Partida em andamento'),
            h(
              'div',
              { attrs: { class: 'resume-sub' } },
              `${savedMatch.roomName} • Você ${savedMatch.human} × ${savedMatch.ai} IA`,
            ),
          ),
          h(
            'button',
            {
              attrs: { class: 'btn-resume', type: 'button' },
              on: { click: () => callbacks.onResumeMatch() },
            },
            'CONTINUAR',
          ),
        )
      : null;

  const logoCards: Card[] = [
    { id: 'logo-3-copas', rank: 3, suit: 'copas' },
    { id: 'logo-13-espadas', rank: 13, suit: 'espadas' },
    { id: 'logo-2-paus', rank: 2, suit: 'paus' },
  ];

  const roomNodes: VNode[] =
    rooms.length > 0
      ? rooms.map((room) => renderRoomCard(room, callbacks))
      : [
          h(
            'p',
            { attrs: { class: 'rooms-empty' } },
            'Nenhuma sala com esses filtros. Ajuste os filtros ou atualize a lista.',
          ),
        ];

  return h(
    'div',
    { attrs: { class: 'lobby-home' } },
    resumeBanner,
    h(
      'div',
      { attrs: { class: 'logo-wrap' } },
      h(
        'div',
        { attrs: { class: 'logo-badge' } },
        h(
          'div',
          { attrs: { class: 'logo-cards' } },
          ...logoCards.map((card, i) =>
            cardView(card, {
              key: `logo-card-${i}`,
              tiny: true,
              className: 'logo-card',
            }),
          ),
        ),
        h(
          'div',
          { attrs: { class: 'logo-text' } },
          h('span', { attrs: { class: 'logo-truco' } }, 'Truco'),
          h('span', { attrs: { class: 'logo-br' } }, 'BR'),
        ),
        h('div', { attrs: { class: 'logo-spade' } }, '♠'),
      ),
    ),
    h(
      'div',
      { attrs: { class: 'lobby-actions' } },
      h(
        'button',
        {
          attrs: { class: 'lobby-big-btn btn-create', type: 'button' },
          on: { click: () => callbacks.onCreateRoom() },
        },
        h('span', { attrs: { class: 'big-btn-icon' } }, '+'),
        h(
          'span',
          { attrs: { class: 'big-btn-text' } },
          h('span', { attrs: { class: 'big-btn-title' } }, 'CRIAR SALA'),
          h('span', { attrs: { class: 'big-btn-sub' } }, 'Crie sua própria sala'),
        ),
      ),
      h(
        'button',
        {
          attrs: { class: 'lobby-big-btn btn-join', type: 'button' },
          on: { click: () => callbacks.onJoinRoom() },
        },
        h('span', { attrs: { class: 'big-btn-icon' } }, '🔍'),
        h(
          'span',
          { attrs: { class: 'big-btn-text' } },
          h('span', { attrs: { class: 'big-btn-title' } }, 'ENTRAR EM SALA'),
          h('span', { attrs: { class: 'big-btn-sub' } }, 'Entre em uma sala existente'),
        ),
      ),
    ),
    h(
      'div',
      { attrs: { class: 'quick-row' } },
      h(
        'button',
        {
          attrs: { class: 'quick-card', type: 'button' },
          on: { click: () => callbacks.onTab('ranking') },
        },
        h('span', { attrs: { class: 'quick-icon gold-icon' } }, '🏆'),
        h(
          'span',
          { attrs: { class: 'quick-text' } },
          h('span', { attrs: { class: 'quick-title' } }, 'RANQUEADO'),
          h('span', { attrs: { class: 'quick-sub' } }, 'Suba no ranking'),
        ),
        h('span', { attrs: { class: 'quick-arrow' } }, '›'),
      ),
      h(
        'button',
        {
          attrs: { class: 'quick-card', type: 'button' },
          on: { click: () => callbacks.onTab('friends') },
        },
        h('span', { attrs: { class: 'quick-icon gold-icon' } }, '👥'),
        h(
          'span',
          { attrs: { class: 'quick-text' } },
          h('span', { attrs: { class: 'quick-title' } }, 'AMIGOS'),
          h('span', { attrs: { class: 'quick-sub' } }, 'Jogue com seus amigos'),
        ),
        h('span', { attrs: { class: 'quick-arrow' } }, '›'),
      ),
    ),
    h(
      'section',
      { attrs: { class: 'rooms-section' } },
      h(
        'div',
        { attrs: { class: 'rooms-head' } },
        h('h2', { attrs: { class: 'rooms-title' } }, 'Salas Públicas'),
        h(
          'div',
          { attrs: { class: 'rooms-tools' } },
          h(
            'button',
            {
              attrs: { class: 'filter-btn', type: 'button' },
              on: { click: () => callbacks.onOpenFilters() },
            },
            'Filtros ▾',
          ),
          h(
            'button',
            {
              attrs: { class: 'refresh-btn', type: 'button', 'aria-label': 'Atualizar salas' },
              on: { click: () => callbacks.onRefreshRooms() },
            },
            '⟳',
          ),
        ),
      ),
      h('div', { attrs: { class: 'rooms-list' } }, ...roomNodes),
      h(
        'p',
        { attrs: { class: 'rooms-footer' } },
        `${rooms.length} sala${rooms.length === 1 ? '' : 's'} disponível${
          rooms.length === 1 ? '' : 'is'
        }`,
      ),
      h(
        'p',
        { attrs: { class: 'rooms-footer rooms-footer-note' } },
        `${profile.name}, as salas são contra a IA no modo offline.`,
      ),
    ),
  );
}

function renderRoomCard(room: RoomInfo, callbacks: LobbyCallbacks): VNode {
  return h(
    'div',
    { key: room.id, attrs: { class: 'room-card' } },
    h(
      'div',
      { attrs: { class: 'room-cards' } },
      ...room.cards.map((card, i) =>
        cardView(card, { key: `${room.id}-card-${i}`, tiny: true }),
      ),
    ),
    h(
      'div',
      { attrs: { class: 'room-info' } },
      h('div', { attrs: { class: 'room-name' } }, room.name),
      h(
        'div',
        { attrs: { class: 'room-tags' } },
        h(
          'span',
          { attrs: { class: 'tag' } },
          `◎ Valendo ${BET_VALUES[room.startBetLevel]}`,
        ),
        h('span', { attrs: { class: 'tag' } }, `🤖 ${difficultyLabel(room.difficulty)}`),
      ),
    ),
    h('div', { attrs: { class: 'room-players' } }, 'VS IA'),
    h(
      'button',
      {
        attrs: { class: 'room-enter', type: 'button', 'aria-label': `Entrar em ${room.name}` },
        on: { click: () => callbacks.onEnterRoom(room) },
      },
      'Entrar',
    ),
  );
}

function renderRanking(props: LobbyViewProps): VNode {
  const ranking = buildRanking(props.profile);
  return h(
    'div',
    { attrs: { class: 'tab-page' } },
    h('h2', { attrs: { class: 'tab-title' } }, 'Ranking'),
    h(
      'p',
      { attrs: { class: 'tab-sub' } },
      'Ranking offline — ganhe pontos vencendo partidas. Derrotas reduzem 10 pontos.',
    ),
    h(
      'div',
      { attrs: { class: 'rank-list' } },
      ...ranking.map((entry, index) =>
        h(
          'div',
          {
            key: `rank-${entry.id}`,
            attrs: { class: `rank-row${entry.isUser ? ' is-user' : ''}` },
          },
          h('span', { attrs: { class: 'rank-pos' } }, `${index + 1}º`),
          h('span', { attrs: { class: 'rank-avatar' } }, entry.avatar),
          h(
            'div',
            { attrs: { class: 'rank-meta' } },
            h(
              'div',
              { attrs: { class: 'rank-name' } },
              entry.name,
              entry.isUser
                ? h('span', { attrs: { class: 'rank-you' } }, 'VOCÊ')
                : null,
            ),
            h('div', { attrs: { class: 'rank-level' } }, `Nível ${entry.level}`),
          ),
          h('div', { attrs: { class: 'rank-points' } }, formatNumber(entry.points)),
        ),
      ),
    ),
  );
}

function renderFriends(props: LobbyViewProps): VNode {
  const { callbacks } = props;
  return h(
    'div',
    { attrs: { class: 'tab-page' } },
    h('h2', { attrs: { class: 'tab-title' } }, 'Amigos'),
    h(
      'p',
      { attrs: { class: 'tab-sub' } },
      'Modo offline: desafie amigos simulados (IA) em partidas amistosas.',
    ),
    h(
      'div',
      { attrs: { class: 'notice-box' } },
      'Convites online não estão disponíveis no modo offline. Escolha um amigo abaixo para jogar contra a IA no estilo dele.',
    ),
    h(
      'div',
      { attrs: { class: 'friends-list' } },
      ...FRIENDS.map((friend) =>
        h(
          'div',
          { key: friend.id, attrs: { class: 'friend-row' } },
          h('span', { attrs: { class: 'friend-avatar' } }, friend.avatar),
          h(
            'div',
            { attrs: { class: 'friend-meta' } },
            h('div', { attrs: { class: 'friend-name' } }, friend.name),
            h(
              'div',
              { attrs: { class: 'friend-level' } },
              `Nível ${friend.level}`,
            ),
            h('div', { attrs: { class: 'friend-tagline' } }, friend.tagline),
          ),
          h(
            'button',
            {
              attrs: { class: 'btn btn-small btn-green friend-btn', type: 'button' },
              on: { click: () => callbacks.onChallengeFriend(friend) },
            },
            'DESAFIAR',
          ),
        ),
      ),
    ),
  );
}

function renderHistory(props: LobbyViewProps): VNode {
  const { history, callbacks } = props;
  if (history.length === 0) {
    return h(
      'div',
      { attrs: { class: 'tab-page' } },
      h('h2', { attrs: { class: 'tab-title' } }, 'Histórico'),
      h('p', { attrs: { class: 'tab-sub' } }, 'Suas últimas partidas finalizadas.'),
      h(
        'div',
        { attrs: { class: 'empty-state' } },
        h('div', { attrs: { class: 'empty-icon' } }, '🃏'),
        h(
          'p',
          { attrs: { class: 'empty-text' } },
          'Nenhuma partida finalizada ainda. Jogue sua primeira partida para começar seu histórico!',
        ),
        h(
          'button',
          {
            attrs: { class: 'btn btn-primary', type: 'button' },
            on: { click: () => callbacks.onCreateRoom() },
          },
          'JOGAR AGORA',
        ),
      ),
    );
  }

  return h(
    'div',
    { attrs: { class: 'tab-page' } },
    h('h2', { attrs: { class: 'tab-title' } }, 'Histórico'),
    h('p', { attrs: { class: 'tab-sub' } }, 'Suas últimas partidas finalizadas.'),
    h(
      'div',
      { attrs: { class: 'history-list' } },
      ...history.map((record) =>
        h(
          'div',
          { key: record.id, attrs: { class: 'history-row' } },
          h(
            'span',
            {
              attrs: {
                class: `history-result ${
                  record.result === 'win' ? 'is-win' : 'is-loss'
                }`,
              },
            },
            record.result === 'win' ? 'VITÓRIA' : 'DERROTA',
          ),
          h(
            'div',
            { attrs: { class: 'history-info' } },
            h(
              'div',
              { attrs: { class: 'history-score' } },
              `Você ${record.playerScore} × ${record.aiScore} IA`,
            ),
            h(
              'div',
              { attrs: { class: 'history-meta' } },
              `${record.roomName} • ${difficultyLabel(record.difficulty)} • ${formatDateTime(
                record.date,
              )}`,
            ),
          ),
          record.coinsEarned > 0
            ? h(
                'span',
                { attrs: { class: 'history-coins' } },
                `+${record.coinsEarned}`,
              )
            : null,
        ),
      ),
    ),
  );
}

function renderProfile(props: LobbyViewProps): VNode {
  const { profile, settings, callbacks } = props;
  const level = levelFromXp(profile.xp);
  const pct = xpProgressPercent(profile.xp);
  const winRate =
    profile.matches > 0 ? Math.round((profile.wins / profile.matches) * 100) : 0;
  const dailyAvailable = profile.lastDailyClaim !== dateKey();

  const difficultyChips = (['facil', 'normal', 'dificil'] as Difficulty[]).map((d) =>
    h(
      'button',
      {
        key: `profile-diff-${d}`,
        attrs: {
          class: `chip${settings.difficulty === d ? ' is-selected' : ''}`,
          type: 'button',
        },
        on: { click: () => callbacks.onSetDifficulty(d) },
      },
      difficultyLabel(d),
    ),
  );

  return h(
    'div',
    { attrs: { class: 'tab-page' } },
    h('h2', { attrs: { class: 'tab-title' } }, 'Perfil'),
    h(
      'div',
      { attrs: { class: 'profile-page-card' } },
      h(
        'div',
        { attrs: { class: 'profile-top' } },
        h('span', { attrs: { class: 'profile-avatar-big' } }, profile.avatar),
        h(
          'div',
          { attrs: { class: 'profile-edit' } },
          h(
            'input',
            {
              attrs: {
                class: 'text-input',
                type: 'text',
                maxlength: 20,
                value: profile.name,
                'aria-label': 'Nome do jogador',
                placeholder: 'Seu nome',
              },
              on: {
                change: (ev) => callbacks.onUpdateName((ev.target as HTMLInputElement).value),
              },
            },
          ),
          h(
            'div',
            { attrs: { class: 'profile-level-line' } },
            h('span', {}, `Nível ${level}`),
            h('span', {}, `${pct}% para o próximo nível`),
          ),
          h(
            'div',
            { attrs: { class: 'xp-bar xp-bar-big' } },
            h('i', { attrs: { class: 'xp-fill', style: `width:${pct}%` } }),
          ),
        ),
      ),
      h(
        'div',
        { attrs: { class: 'avatar-picker' } },
        ...AVATARS.map((avatar) =>
          h(
            'button',
            {
              key: `avatar-${avatar}`,
              attrs: {
                class: `avatar-option${profile.avatar === avatar ? ' is-selected' : ''}`,
                type: 'button',
                'aria-label': `Escolher avatar ${avatar}`,
              },
              on: { click: () => callbacks.onUpdateAvatar(avatar) },
            },
            avatar,
          ),
        ),
      ),
    ),
    dailyAvailable
      ? h(
          'div',
          { attrs: { class: 'bonus-card' } },
          h(
            'div',
            { attrs: { class: 'bonus-info' } },
            h('div', { attrs: { class: 'bonus-title' } }, 'Bônus diário disponível'),
            h('div', { attrs: { class: 'bonus-text' } }, 'Resgate +100 moedas grátis hoje.'),
          ),
          h(
            'button',
            {
              attrs: { class: 'btn btn-small btn-green', type: 'button' },
              on: { click: () => callbacks.onClaimDaily() },
            },
            'RESGATAR',
          ),
        )
      : null,
    h(
      'div',
      { attrs: { class: 'stats-grid' } },
      h(
        'div',
        { attrs: { class: 'stat-box' } },
        h('span', { attrs: { class: 'stat-value' } }, String(profile.matches)),
        h('span', { attrs: { class: 'stat-label' } }, 'PARTIDAS'),
      ),
      h(
        'div',
        { attrs: { class: 'stat-box' } },
        h('span', { attrs: { class: 'stat-value' } }, String(profile.wins)),
        h('span', { attrs: { class: 'stat-label' } }, 'VITÓRIAS'),
      ),
      h(
        'div',
        { attrs: { class: 'stat-box' } },
        h('span', { attrs: { class: 'stat-value' } }, `${winRate}%`),
        h('span', { attrs: { class: 'stat-label' } }, 'APROVEITAMENTO'),
      ),
      h(
        'div',
        { attrs: { class: 'stat-box' } },
        h('span', { attrs: { class: 'stat-value' } }, formatNumber(profile.coins)),
        h('span', { attrs: { class: 'stat-label' } }, 'MOEDAS'),
      ),
      h(
        'div',
        { attrs: { class: 'stat-box' } },
        h('span', { attrs: { class: 'stat-value' } }, String(level)),
        h('span', { attrs: { class: 'stat-label' } }, 'NÍVEL'),
      ),
      h(
        'div',
        { attrs: { class: 'stat-box' } },
        h('span', { attrs: { class: 'stat-value' } }, formatNumber(profile.rankingPoints)),
        h('span', { attrs: { class: 'stat-label' } }, 'RANKING'),
      ),
    ),
    h(
      'div',
      { attrs: { class: 'settings-panel' } },
      h(
        'button',
        {
          attrs: {
            class: 'toggle-row',
            type: 'button',
            'aria-pressed': settings.sound ? 'true' : 'false',
          },
          on: { click: () => callbacks.onToggleSound() },
        },
        h('span', { attrs: { class: 'modal-label' } }, 'Som'),
        h(
          'span',
          { attrs: { class: `switch${settings.sound ? ' is-on' : ''}` } },
          settings.sound ? 'ON' : 'OFF',
        ),
      ),
      h(
        'button',
        {
          attrs: {
            class: 'toggle-row',
            type: 'button',
            'aria-pressed': settings.animations ? 'true' : 'false',
          },
          on: { click: () => callbacks.onToggleAnimations() },
        },
        h('span', { attrs: { class: 'modal-label' } }, 'Animações'),
        h(
          'span',
          { attrs: { class: `switch${settings.animations ? ' is-on' : ''}` } },
          settings.animations ? 'ON' : 'OFF',
        ),
      ),
      h(
        'div',
        { attrs: { class: 'modal-row' } },
        h('span', { attrs: { class: 'modal-label' } }, 'Dificuldade padrão da IA'),
        h('div', { attrs: { class: 'chips' } }, ...difficultyChips),
      ),
    ),
    h(
      'button',
      {
        attrs: { class: 'btn btn-danger', type: 'button' },
        on: { click: () => callbacks.onOpenResetConfirm() },
      },
      'ZERAR ESTATÍSTICAS',
    ),
  );
}

function renderBottomNav(props: LobbyViewProps): VNode {
  const { tab, callbacks } = props;
  return h(
    'nav',
    { attrs: { class: 'bottom-nav', 'aria-label': 'Navegação principal' } },
    ...TABS.map((item) =>
      h(
        'button',
        {
          key: `nav-${item.id}`,
          attrs: {
            class: `nav-btn${tab === item.id ? ' active' : ''}`,
            type: 'button',
            'aria-current': tab === item.id ? 'page' : undefined,
          },
          on: { click: () => callbacks.onTab(item.id) },
        },
        h('span', { attrs: { class: 'nav-icon gold-icon' } }, item.icon),
        h('span', { attrs: { class: 'nav-label' } }, item.label),
      ),
    ),
  );
}