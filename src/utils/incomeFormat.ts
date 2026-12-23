import { EconomyConfig, Player, Territory, TerritoryCategory } from '../types/game';
import { ECONOMIC_INTERVAL_SECONDS } from '../data/gameConfig';

const DEFAULT_INTERVAL_SECONDS = ECONOMIC_INTERVAL_SECONDS;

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

export interface TerritoryIncomeLine {
  territoryId: string;
  territoryCode: string;
  territoryName: string;
  category: TerritoryCategory;
  baseIncome: number;
}

export interface OpportunityIncomeLine {
  id: string;
  code: string;
  title: string;
  incomeBonus: number;
  source: 'territory' | 'general';
  targetTerritoryId?: string;
  targetTerritoryName?: string;
  targetCategory?: TerritoryCategory;
  remainingCycles?: number;
  isPermanent?: boolean;
}

export interface PlayerIncomeBreakdown {
  baseIncome: number;
  territoryBonusIncome: number;
  opportunityIncome: number;
  totalIncome: number;
  territoryIncomeLines: TerritoryIncomeLine[];
  opportunityIncomeLines: OpportunityIncomeLine[];
}

function opportunityDedupeKey(code?: string, title?: string): string {
  return (code || title || '').trim().toUpperCase();
}

function isBonusStillActive(bonus: {
  isPermanent?: boolean;
  remainingCycles?: number;
}): boolean {
  return Boolean(
    bonus.isPermanent ||
    bonus.remainingCycles === undefined ||
    bonus.remainingCycles > 0
  );
}

/**
 * Pure income calculation for a single player across all territories owned
 * strictly by `t.ownerId === player.id` plus active Opportunity bonuses.
 *
 * Returns both totals and a detailed breakdown (per territory base income and
 * individual Opportunity buffs) for the Economy Cycle information panel.
 */
export function computePlayerIncome(
  player: Player,
  territories: Territory[],
  economyConfig: EconomyConfig,
  cycleTimestamp?: number
): PlayerIncomeBreakdown {
  const ownedTerrs = territories.filter(t => t.ownerId === player.id &&
    (cycleTimestamp === undefined || t.claimedAtTimestamp === undefined || t.claimedAtTimestamp <= cycleTimestamp));
  const seenOpportunityKeys = new Set<string>();

  const territoryIncomeLines: TerritoryIncomeLine[] = ownedTerrs.map(t => ({
    territoryId: t.id,
    territoryCode: t.code,
    territoryName: t.name,
    category: t.category,
    baseIncome: getTerritoryBaseIncome(t, economyConfig),
  }));
  const baseIncome = territoryIncomeLines.reduce((sum, line) => sum + line.baseIncome, 0);

  const opportunityIncomeLines: OpportunityIncomeLine[] = [];
  let territoryBonusIncome = 0;

  // Territory-targeted Opportunities are stored on the target territory's
  // activeBonuses. Deduplicate by card code so the same buff can never count
  // twice, even if legacy/duplicated records exist.
  ownedTerrs.forEach(t => {
    (t.activeBonuses || []).forEach(bonus => {
      const incomeBonus = Number(bonus.incomeBonus) || 0;
      if (incomeBonus <= 0 || !isBonusStillActive(bonus)) return;

      const dedupeKey = opportunityDedupeKey(bonus.sourceCardCode, bonus.sourceTitle);
      if (dedupeKey && seenOpportunityKeys.has(dedupeKey)) return;
      if (dedupeKey) seenOpportunityKeys.add(dedupeKey);

      opportunityIncomeLines.push({
        id: bonus.id,
        code: bonus.sourceCardCode || '-',
        title: bonus.sourceTitle || 'Opportunity Buff',
        incomeBonus,
        source: 'territory',
        targetTerritoryId: t.id,
        targetTerritoryName: t.name,
        targetCategory: t.category,
        remainingCycles: bonus.remainingCycles,
        isPermanent: bonus.isPermanent,
      });
      territoryBonusIncome += incomeBonus;
    });
  });

  // General-scope Opportunities live on the player. Territory-targeted
  // Opportunities are intentionally skipped here because they are already
  // represented by the target territory's activeBonuses above.
  let generalOpportunityIncome = 0;
  (player.activeOpportunities || []).forEach(opp => {
    if (opp.targetTerritoryId) return;
    const recurringGB = Number(opp.recurringGB) || 0;
    if (recurringGB <= 0 || !isBonusStillActive(opp)) return;

    const dedupeKey = opportunityDedupeKey(opp.code, opp.title);
    if (dedupeKey && seenOpportunityKeys.has(dedupeKey)) return;
    if (dedupeKey) seenOpportunityKeys.add(dedupeKey);

    opportunityIncomeLines.push({
      id: opp.id,
      code: opp.code,
      title: opp.title,
      incomeBonus: recurringGB,
      source: 'general',
      targetCategory: opp.targetCategory,
      remainingCycles: opp.remainingCycles,
      isPermanent: opp.isPermanent,
    });
    generalOpportunityIncome += recurringGB;
  });

  const totalOpportunityIncome = territoryBonusIncome + generalOpportunityIncome;
  const totalIncome = baseIncome + totalOpportunityIncome;

  return {
    baseIncome,
    territoryBonusIncome,
    opportunityIncome: totalOpportunityIncome,
    totalIncome,
    territoryIncomeLines,
    opportunityIncomeLines,
  };
}
