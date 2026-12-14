import { EconomyConfig, Player, Territory } from '../types/game';

const DEFAULT_INTERVAL_SECONDS = 300;

/**
 * Formats an economic interval (in seconds) into a human-readable Indonesian
 * duration string such as "1 menit", "3 menit", "30 detik", or "1.5 menit".
 */
export function formatEconomicInterval(seconds?: number | null): string {
  const safeSeconds =
    typeof seconds === 'number' && Number.isFinite(seconds) && seconds > 0
      ? Math.round(seconds)
      : DEFAULT_INTERVAL_SECONDS;

  if (safeSeconds < 60) {
    return `${safeSeconds} detik`;
  }

  if (safeSeconds % 60 === 0) {
    return `${safeSeconds / 60} menit`;
  }

  // Exact half-minute or tenth-minute values (e.g. 90s -> "1.5 menit")
  if (safeSeconds % 6 === 0) {
    const minutes = Number((safeSeconds / 60).toFixed(1));
    return `${minutes} menit`;
  }

  const mins = Math.floor(safeSeconds / 60);
  const remSecs = safeSeconds % 60;
  return `${mins} menit ${remSecs} detik`;
}

/**
 * Compact interval label for dense badges and matrix cells.
 */
export function formatEconomicIntervalCompact(seconds?: number | null): string {
  const safeSeconds =
    typeof seconds === 'number' && Number.isFinite(seconds) && seconds > 0
      ? Math.round(seconds)
      : DEFAULT_INTERVAL_SECONDS;

  if (safeSeconds < 60) {
    return `${safeSeconds} dtk`;
  }

  if (safeSeconds % 60 === 0) {
    return `${safeSeconds / 60} menit`;
  }

  if (safeSeconds % 6 === 0) {
    const minutes = Number((safeSeconds / 60).toFixed(1));
    return `${minutes} mnt`;
  }

  return `${Math.floor(safeSeconds / 60)}m ${safeSeconds % 60}d`;
}

export function getTerritoryBaseIncome(
  territory: Territory,
  economyConfig?: EconomyConfig
): number {
  const catConfig = economyConfig?.[territory.category];
  return catConfig ? catConfig.baseIncome : territory.baseIncome;
}

export function getTerritoryClaimCost(
  territory: Territory,
  economyConfig?: EconomyConfig
): number {
  const catConfig = economyConfig?.[territory.category];
  return catConfig ? catConfig.claimCost : territory.claimCost;
}

export function getTerritoryBasePoints(
  territory: Territory,
  economyConfig?: EconomyConfig
): number {
  const catConfig = economyConfig?.[territory.category];
  return catConfig ? catConfig.basePoints : territory.basePoints;
}

export interface PlayerIncomeBreakdown {
  baseIncome: number;
  territoryBonusIncome: number;
  opportunityIncome: number;
  totalIncome: number;
}

/**
 * Pure income calculation for a single player across all territories owned
 * strictly by `t.ownerId === player.id` plus active Opportunity bonuses.
 */
export function computePlayerIncome(
  player: Player,
  territories: Territory[],
  economyConfig: EconomyConfig
): PlayerIncomeBreakdown {
  const ownedTerrs = territories.filter(t => t.ownerId === player.id);
  let baseIncome = 0;
  let territoryBonusIncome = 0;

  ownedTerrs.forEach(t => {
    baseIncome += getTerritoryBaseIncome(t, economyConfig);
    const bonusSum = (t.activeBonuses || []).reduce(
      (bSum, b) => bSum + (b.incomeBonus || 0),
      0
    );
    territoryBonusIncome += bonusSum;
  });

  // Only non-territory Opportunities are summed here because territory-targeted
  // Opportunities are already stored in `territory.activeBonuses`.
  const generalOpportunityIncome = (player.activeOpportunities || []).reduce(
    (sum, opp) => {
      if (opp.targetTerritoryId) return sum;
      return sum + (opp.recurringGB || 0);
    },
    0
  );

  const totalOpportunityIncome = territoryBonusIncome + generalOpportunityIncome;
  const totalIncome = baseIncome + totalOpportunityIncome;

  return {
    baseIncome,
    territoryBonusIncome,
    opportunityIncome: totalOpportunityIncome,
    totalIncome,
  };
}
