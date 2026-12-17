import type { Difficulty } from '../ai/ai';
import type { BetLevel, PlayerId } from '../game/types';

export interface Settings {
  sound: boolean;
  animations: boolean;
  difficulty: Difficulty;
}

export interface Profile {
  name: string;
  avatar: string;
  coins: number;
  xp: number;
  rankingPoints: number;
  matches: number;
  wins: number;
  lastDailyClaim: string | null;
  lastNotificationsSeen: string | null;
}

export interface MatchRecord {
  id: string;
  date: string;
  result: 'win' | 'loss';
  playerScore: number;
  aiScore: number;
  difficulty: Difficulty;
  roomName: string;
  coinsEarned: number;
}

export interface SavedMatch {
  human: number;
  ai: number;
  difficulty: Difficulty;
  startBetLevel: BetLevel;
  roomName: string;
}

export const DEFAULT_SETTINGS: Settings = {
  sound: true,
  animations: true,
  difficulty: 'normal',
};

export const DEFAULT_PROFILE: Profile = {
  name: 'Gustavo',
  avatar: '🤠',
  coins: 1250,
  xp: 1150,
  rankingPoints: 1240,
  matches: 0,
  wins: 0,
  lastDailyClaim: null,
  lastNotificationsSeen: null,
};

export const XP_PER_LEVEL = 100;

export function levelFromXp(xp: number): number {
  return Math.max(1, Math.floor(xp / XP_PER_LEVEL) + 1);
}

export function xpProgressPercent(xp: number): number {
  return Math.min(100, Math.max(0, xp % XP_PER_LEVEL));
}

export function dateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const SETTINGS_KEY = 'truco-paulista:settings:v2';
const PROFILE_KEY = 'truco-paulista:profile:v1';
const HISTORY_KEY = 'truco-paulista:history:v1';
const SAVED_MATCH_KEY = 'truco-paulista:saved-match:v1';

function readJSON<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeJSON(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* armazenamento indisponível — ignora */
  }
}

function sanitizeInt(value: unknown, fallback: number, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(value)));
}

function sanitizeDifficulty(value: unknown): Difficulty {
  return value === 'facil' || value === 'dificil' ? value : 'normal';
}

export function loadSettings(): Settings {
  const raw = readJSON<Partial<Settings>>(SETTINGS_KEY);
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_SETTINGS };
  return {
    sound: typeof raw.sound === 'boolean' ? raw.sound : DEFAULT_SETTINGS.sound,
    animations:
      typeof raw.animations === 'boolean' ? raw.animations : DEFAULT_SETTINGS.animations,
    difficulty: sanitizeDifficulty(raw.difficulty),
  };
}

export function saveSettings(settings: Settings): void {
  writeJSON(SETTINGS_KEY, settings);
}

export function loadProfile(): Profile {
  const raw = readJSON<Partial<Profile>>(PROFILE_KEY);
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_PROFILE };
  return {
    name:
      typeof raw.name === 'string' && raw.name.trim().length > 0
        ? raw.name.trim().slice(0, 20)
        : DEFAULT_PROFILE.name,
    avatar: typeof raw.avatar === 'string' && raw.avatar ? raw.avatar : DEFAULT_PROFILE.avatar,
    coins: sanitizeInt(raw.coins, DEFAULT_PROFILE.coins, 0, 9999999),
    xp: sanitizeInt(raw.xp, DEFAULT_PROFILE.xp, 0, 9999999),
    rankingPoints: sanitizeInt(raw.rankingPoints, DEFAULT_PROFILE.rankingPoints, 0, 99999),
    matches: sanitizeInt(raw.matches, DEFAULT_PROFILE.matches, 0, 999999),
    wins: sanitizeInt(raw.wins, DEFAULT_PROFILE.wins, 0, 999999),
    lastDailyClaim: typeof raw.lastDailyClaim === 'string' ? raw.lastDailyClaim : null,
    lastNotificationsSeen:
      typeof raw.lastNotificationsSeen === 'string' ? raw.lastNotificationsSeen : null,
  };
}

export function saveProfile(profile: Profile): void {
  writeJSON(PROFILE_KEY, profile);
}

export function loadHistory(): MatchRecord[] {
  const raw = readJSON<unknown>(HISTORY_KEY);
  if (!Array.isArray(raw)) return [];
  const out: MatchRecord[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Partial<MatchRecord>;
    if (
      typeof r.id !== 'string' ||
      typeof r.date !== 'string' ||
      (r.result !== 'win' && r.result !== 'loss')
    ) {
      continue;
    }
    out.push({
      id: r.id,
      date: r.date,
      result: r.result,
      playerScore: sanitizeInt(r.playerScore, 0, 0, 12),
      aiScore: sanitizeInt(r.aiScore, 0, 0, 12),
      difficulty: sanitizeDifficulty(r.difficulty),
      roomName: typeof r.roomName === 'string' && r.roomName ? r.roomName : 'Partida',
      coinsEarned: sanitizeInt(r.coinsEarned, 0, 0, 9999),
    });
  }
  return out.slice(0, 50);
}

export function saveHistory(history: MatchRecord[]): void {
  writeJSON(HISTORY_KEY, history.slice(0, 50));
}

export function loadSavedMatch(): SavedMatch | null {
  const raw = readJSON<Partial<SavedMatch>>(SAVED_MATCH_KEY);
  if (!raw || typeof raw !== 'object') return null;
  const human = sanitizeInt(raw.human, 0, 0, 11);
  const ai = sanitizeInt(raw.ai, 0, 0, 11);
  const difficulty = sanitizeDifficulty(raw.difficulty);
  const startBetLevel = sanitizeInt(raw.startBetLevel, 0, 0, 4) as BetLevel;
  const roomName =
    typeof raw.roomName === 'string' && raw.roomName ? raw.roomName : 'Partida salva';
  return { human, ai, difficulty, startBetLevel, roomName };
}

export function saveSavedMatch(match: SavedMatch): void {
  writeJSON(SAVED_MATCH_KEY, match);
}

export function clearSavedMatch(): void {
  try {
    window.localStorage.removeItem(SAVED_MATCH_KEY);
  } catch {
    /* ignora */
  }
}

/** Mantido por compatibilidade com versões anteriores. */
export function loadScore(): Record<PlayerId, number> {
  const saved = loadSavedMatch();
  return { human: saved?.human ?? 0, ai: saved?.ai ?? 0 };
}

/** Mantido por compatibilidade com versões anteriores. */
export function saveScore(score: Record<PlayerId, number>): void {
  const saved = loadSavedMatch();
  if (!saved) return;
  saveSavedMatch({ ...saved, human: score.human, ai: score.ai });
}