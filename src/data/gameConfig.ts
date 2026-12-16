import { Player, PlayerColor } from '../types/game';

/**
 * Fixed match configuration.
 *
 * Starting GB and the economic cycle are fixed for every session.
 * Match duration is selectable in Game Setup: Fast = 45 minutes, Slow = 60 minutes.
 */
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 4;
export const STARTING_GB = 25;
export const ECONOMIC_INTERVAL_SECONDS = 180; // 3 minutes
export const DEFAULT_GAME_DURATION_MINUTES = 60;
export const FAST_GAME_DURATION_MINUTES = 45;
export const SLOW_GAME_DURATION_MINUTES = 60;
export const GAME_DURATION_OPTIONS = [FAST_GAME_DURATION_MINUTES, SLOW_GAME_DURATION_MINUTES] as const;
export type GameDurationMinutes = typeof GAME_DURATION_OPTIONS[number];

export const GAME_DURATION_MINUTES = DEFAULT_GAME_DURATION_MINUTES; // default/compat
export const GAME_DURATION_SECONDS = GAME_DURATION_MINUTES * 60;

export const PLAYER_COLORS: PlayerColor[] = ['red', 'blue', 'green', 'yellow'];

export function clampGameDurationMinutes(minutes: number): GameDurationMinutes {
  return minutes === FAST_GAME_DURATION_MINUTES ? FAST_GAME_DURATION_MINUTES : SLOW_GAME_DURATION_MINUTES;
}

export function getGameDurationSeconds(minutes: number): number {
  return clampGameDurationMinutes(minutes) * 60;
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
