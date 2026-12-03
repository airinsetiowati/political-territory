import type { OpportunityCard, Territory } from '../types/game';

/**
 * Opportunity card codes with the handshake ("Investasi Strategis") icon
 * that require the acting player to own at least 1 claimed territory.
 */
export const STRATEGIC_INVESTMENT_CARD_CODES = new Set([
  'OPP-01',
  'OPP-04',
  'OPP-07',
  'OPP-08',
]);

export const STRATEGIC_INVESTMENT_TERRITORY_ERROR =
  'Opportunity Card tidak dapat digunakan. Anda harus memiliki minimal 1 wilayah yang telah di-claim terlebih dahulu.';

/**
 * Normalize an Opportunity card code for rule comparison.
 */
export function normalizeOpportunityCode(code?: string | null): string {
  return (code || '').trim().toUpperCase();
}

/**
 * Returns true if the given Opportunity card requires at least 1 claimed
 * territory of any category owned by the acting player.
 */
export function requiresAnyClaimedTerritory(
  card: (Pick<OpportunityCard, 'code'> & Partial<Pick<OpportunityCard, 'id'>>) | null | undefined
): boolean {
  if (!card) return false;
  return (
    STRATEGIC_INVESTMENT_CARD_CODES.has(normalizeOpportunityCode(card.code)) ||
    STRATEGIC_INVESTMENT_CARD_CODES.has(normalizeOpportunityCode(card.id))
  );
}

/**
 * Count territories claimed by a specific player.
 */
export function getPlayerClaimedTerritoryCount(
  territories: Pick<Territory, 'ownerId'>[],
  playerId: string
): number {
  if (!playerId) return 0;
  return territories.filter(t => t.ownerId === playerId).length;
}

/**
 * Validate whether a player satisfies the claimed-territory prerequisite
 * for Strategic Investment Opportunity cards (OPP-01, OPP-04, OPP-07, OPP-08).
 */
export function validateStrategicInvestmentPrerequisite(
  card: (Pick<OpportunityCard, 'code'> & Partial<Pick<OpportunityCard, 'id'>>) | null | undefined,
  territories: Pick<Territory, 'ownerId'>[],
  playerId: string
): { valid: boolean; message?: string } {
  if (!requiresAnyClaimedTerritory(card)) {
    return { valid: true };
  }

  const ownedCount = getPlayerClaimedTerritoryCount(territories, playerId);
  if (ownedCount < 1) {
    return {
      valid: false,
      message: STRATEGIC_INVESTMENT_TERRITORY_ERROR,
    };
  }

  return { valid: true };
}
