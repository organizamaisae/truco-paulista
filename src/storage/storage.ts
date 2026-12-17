import type { PlayerId } from '../game/types';
import type { Difficulty } from '../ai/ai';

export interface Settings {
  sound: boolean;
  animations: boolean;
  difficulty: Difficulty;
}

export const DEFAULT_SETTINGS: Settings = {
  sound: true,
  animations: true,
  difficulty: 'normal',
};

const SETTINGS_KEY = 'truco-paulista:settings:v1';
const SCORE_KEY = 'truco-paulista:score:v1';

function safeGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* armazenamento indisponível — ignora */
  }
}

export function loadSettings(): Settings {
  const raw = safeGet(SETTINGS_KEY);
  if (!raw) return { ...DEFAULT_SETTINGS };
  try {
    const parsed = JSON.parse(raw) as Partial<Settings>;
    return {
      sound: typeof parsed.sound === 'boolean' ? parsed.sound : DEFAULT_SETTINGS.sound,
      animations:
        typeof parsed.animations === 'boolean' ? parsed.animations : DEFAULT_SETTINGS.animations,
      difficulty:
        parsed.difficulty === 'facil' ||
        parsed.difficulty === 'normal' ||
        parsed.difficulty === 'dificil'
          ? parsed.difficulty
          : DEFAULT_SETTINGS.difficulty,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: Settings): void {
  safeSet(SETTINGS_KEY, JSON.stringify(settings));
}

function clampScore(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.min(11, Math.max(0, Math.floor(value)));
}

export function loadScore(): Record<PlayerId, number> {
  const raw = safeGet(SCORE_KEY);
  if (!raw) return { human: 0, ai: 0 };
  try {
    const parsed = JSON.parse(raw) as Partial<Record<PlayerId, number>>;
    return {
      human: clampScore(parsed.human),
      ai: clampScore(parsed.ai),
    };
  } catch {
    return { human: 0, ai: 0 };
  }
}

export function saveScore(score: Record<PlayerId, number>): void {
  safeSet(SCORE_KEY, JSON.stringify(score));
}