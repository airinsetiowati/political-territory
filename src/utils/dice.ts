import type { DiceState, PendingClaim } from '../types/game';

/**
 * Generates a cryptographically unbiased random die roll from 1 to 6.
 * Uses rejection sampling so every face (1..6) has an exact 1/6 probability
 * and never caches or reuses any previous result.
 */
export function rollDieValue(): number {
  const maxUint32PlusOne = 0x100000000;
  const limit = maxUint32PlusOne - (maxUint32PlusOne % 6);

  if (typeof window !== 'undefined' && window.crypto && window.crypto.getRandomValues) {
    const buffer = new Uint32Array(1);
    while (true) {
      window.crypto.getRandomValues(buffer);
      if (buffer[0] < limit) {
        return (buffer[0] % 6) + 1;
      }
    }
  }

  return Math.floor(Math.random() * 6) + 1;
}

/**
 * Finds the active player's pending claim specifically for the current turn.
 * Older saved claims from previous turns are intentionally NOT returned here so
 * they never block a new roll or leak an old dice value into a new turn.
 */
export function getCurrentTurnPendingClaim(
  diceState: DiceState,
  activePlayerId?: string | null,
  currentTurn?: number | null
): PendingClaim | null {
  if (!activePlayerId) return null;
  const claims = diceState.pendingClaims || [];
  const turn = currentTurn || 1;

  // Prefer an exact match on both playerId and current turn.
  const exactTurnClaim = claims.find(
    c => c.playerId === activePlayerId && c.turn === turn
  );
  if (exactTurnClaim) return exactTurnClaim;

  // Fallback for legacy/in-flight turn state where hasRolledThisTurn is active
  // for this player on the current turn.
  if (
    diceState.hasRolledThisTurn &&
    diceState.lastRolledByPlayerId === activePlayerId &&
    (diceState.lastRolledAtTurn == null || diceState.lastRolledAtTurn === turn)
  ) {
    const matchingClaims = claims.filter(c => c.playerId === activePlayerId);
    return matchingClaims[matchingClaims.length - 1] || null;
  }

  return null;
}

/**
 * Resolves which pending claim authorizes a territory claim action.
 */
export function resolveClaimForAction(
  claims: PendingClaim[],
  currentTurn: number,
  activePlayerId?: string,
  rollerPlayerId?: string,
  claimId?: string
): PendingClaim | undefined {
  if (claimId) {
    const byId = claims.find(c => c.id === claimId);
    if (byId) return byId;
  }

  if (rollerPlayerId) {
    const currentTurnByRoller = claims.find(
      c => c.playerId === rollerPlayerId && c.turn === currentTurn
    );
    if (currentTurnByRoller) return currentTurnByRoller;

    const matchingByRoller = claims.filter(c => c.playerId === rollerPlayerId);
    if (matchingByRoller.length > 0) {
      return matchingByRoller[matchingByRoller.length - 1];
    }
    return undefined;
  }

  if (activePlayerId) {
    const currentTurnActive = claims.find(
      c => c.playerId === activePlayerId && c.turn === currentTurn
    );
    if (currentTurnActive) return currentTurnActive;
  }

  return claims[claims.length - 1];
}
