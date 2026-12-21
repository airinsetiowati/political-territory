import { Player, PlayerColor } from '../types/game';

/**
 * Fixed match configuration.
 *
 * Starting GB and the economic cycle are fixed for every session.
 * Match duration is selectable in Game Setup:
 * - Fast Mode: 30 minutes
 * - Normal Mode: 45 minutes
 * - Long Mode: 60 minutes
 */
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 4;
export const STARTING_GB = 25;
export const ECONOMIC_INTERVAL_SECONDS = 180; // 3 minutes
export const FAST_GAME_DURATION_MINUTES = 30;
export const NORMAL_GAME_DURATION_MINUTES = 45;
export const LONG_GAME_DURATION_MINUTES = 60;
export const DEFAULT_GAME_DURATION_MINUTES = NORMAL_GAME_DURATION_MINUTES;
export const GAME_DURATION_OPTIONS = [
  FAST_GAME_DURATION_MINUTES,
  NORMAL_GAME_DURATION_MINUTES,
  LONG_GAME_DURATION_MINUTES,
] as const;
export type GameDurationMinutes = typeof GAME_DURATION_OPTIONS[number];

export interface GameDurationModeInfo {
  minutes: GameDurationMinutes;
  name: string;
  label: string;
  shortLabel: string;
  badge: string;
  subtitle: string;
}

export const GAME_DURATION_MODES: readonly GameDurationModeInfo[] = [
  {
    minutes: FAST_GAME_DURATION_MINUTES,
    name: 'Fast Mode',
    label: 'Fast Mode — 30 Minutes',
    shortLabel: 'Fast 30:00',
    badge: '30:00',
    subtitle: 'Mode cepat dan kompetitif',
  },
  {
    minutes: NORMAL_GAME_DURATION_MINUTES,
    name: 'Normal Mode',
    label: 'Normal Mode — 45 Minutes',
    shortLabel: 'Normal 45:00',
    badge: '45:00',
    subtitle: 'Mode seimbang dan taktis',
  },
  {
    minutes: LONG_GAME_DURATION_MINUTES,
    name: 'Long Mode',
    label: 'Long Mode — 60 Minutes',
    shortLabel: 'Long 60:00',
    badge: '60:00',
    subtitle: 'Mode lebih panjang dan strategis',
  },
] as const;

export const GAME_DURATION_MINUTES = DEFAULT_GAME_DURATION_MINUTES; // default/compat
export const GAME_DURATION_SECONDS = GAME_DURATION_MINUTES * 60;

export const PLAYER_COLORS: PlayerColor[] = ['red', 'blue', 'green', 'yellow'];

export function clampGameDurationMinutes(minutes: number): GameDurationMinutes {
  if (minutes === FAST_GAME_DURATION_MINUTES) return FAST_GAME_DURATION_MINUTES;
  if (minutes === NORMAL_GAME_DURATION_MINUTES) return NORMAL_GAME_DURATION_MINUTES;
  if (minutes === LONG_GAME_DURATION_MINUTES) return LONG_GAME_DURATION_MINUTES;
  return DEFAULT_GAME_DURATION_MINUTES;
}

export function getGameDurationSeconds(minutes: number): number {
  return clampGameDurationMinutes(minutes) * 60;
}

export function getGameDurationModeInfo(minutes: number): GameDurationModeInfo {
  const clamped = clampGameDurationMinutes(minutes);
  return GAME_DURATION_MODES.find(mode => mode.minutes === clamped) || GAME_DURATION_MODES[1];
}

export function clampPlayerCount(count: number): number {
  const numeric = Number.isFinite(count) ? Math.floor(count) : MIN_PLAYERS;
  return Math.min(MAX_PLAYERS, Math.max(MIN_PLAYERS, numeric));
}

/**
 * Builds a clean player roster for the selected player count. Every player
 * starts with the same amount of GB and a unique pawn color.
 */
export function createPlayersForCount(count: number): Player[] {
  const total = clampPlayerCount(count);

  return PLAYER_COLORS.slice(0, total).map((color, index) => ({
    id: color,
    name: `Player ${index + 1}`,
    color,
    budget: STARTING_GB,
    victoryPoints: 0,
    territoryIds: [],
    activeOpportunities: [],
    activeMissions: [],
  }));
}

/**
 * Normalizes an existing roster to exactly `count` players without adding
 * extra pawns beyond the selected amount. Names are preserved when possible.
 */
export function normalizePlayersForCount(players: Player[], count: number): Player[] {
  const total = clampPlayerCount(count);

  return PLAYER_COLORS.slice(0, total).map((color, index) => {
    const existing = players.find(player => player.color === color) || players[index];

    return {
      id: color,
      name: existing?.name?.trim() || `Player ${index + 1}`,
      color,
      budget: STARTING_GB,
      victoryPoints: 0,
      territoryIds: [],
      activeOpportunities: [],
      activeMissions: [],
    };
  });
}
