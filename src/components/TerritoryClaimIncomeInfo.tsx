import React from 'react';
import { TrendingUp, Clock, Coins } from 'lucide-react';
import { EconomyConfig, Player, Territory } from '../types/game';
import { CATEGORY_NAMES } from '../utils/categoryAssets';
import {
  formatEconomicInterval,
  getTerritoryBaseIncome,
} from '../utils/incomeFormat';

interface TerritoryClaimIncomeInfoProps {
  territory: Territory;
  economyConfig: EconomyConfig;
  economicIntervalSeconds: number;
  selectedPlayer?: Player | null;
  selectedPlayerCurrentIncome?: number;
}

/**
 * Displays pre-claim territory income and interval details before a player
 * confirms claiming a territory.
 */
export const TerritoryClaimIncomeInfo: React.FC<TerritoryClaimIncomeInfoProps> = ({
  territory,
  economyConfig,
  economicIntervalSeconds,
  selectedPlayer,
  selectedPlayerCurrentIncome,
}) => {
  const baseIncome = getTerritoryBaseIncome(territory, economyConfig);
  const existingBonusIncome = (territory.activeBonuses || []).reduce(
    (sum, bonus) => sum + (bonus.incomeBonus || 0),
    0
  );
  const territoryIncome = baseIncome + existingBonusIncome;
  const intervalLabel = formatEconomicInterval(economicIntervalSeconds);
  const categoryName = CATEGORY_NAMES[territory.category] || territory.category;

  const projectedPlayerIncome =
    typeof selectedPlayerCurrentIncome === 'number'
      ? selectedPlayerCurrentIncome + territoryIncome
      : null;

  return (
    <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-3.5 space-y-2.5 text-xs">
      <div className="flex items-center justify-between gap-2 border-b border-emerald-200/80 pb-2">
        <div className="flex items-center gap-1.5 font-extrabold uppercase tracking-wider text-[11px] text-[#253451]">
          <TrendingUp className="w-3.5 h-3.5 text-[#2e6d34] shrink-0" />
          <span>Informasi Penghasilan Wilayah</span>
        </div>
        <span className="inline-flex items-center gap-1 text-[10px] font-mono font-extrabold px-2 py-0.5 rounded-full bg-white text-[#2e6d34] border border-emerald-200 shrink-0">
          <Clock className="w-3 h-3" />
          <span>Setiap {intervalLabel}</span>
        </span>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[#253451]/70 font-semibold">Nama Wilayah</span>
          <span className="font-bold text-[#253451] text-right">
            {territory.name}{' '}
            <span className="text-[11px] font-semibold text-[#253451]/65">
              ({categoryName})
            </span>
          </span>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-[#253451]/70 font-semibold">Penghasilan</span>
          <span className="font-mono font-extrabold text-[#2e6d34]">
            +{territoryIncome} GB
          </span>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-[#253451]/70 font-semibold">Interval Penghasilan</span>
          <span className="font-bold text-[#253451]">Setiap {intervalLabel}</span>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-emerald-200/80">
          <span className="font-extrabold text-[#253451] flex items-center gap-1">
            <Coins className="w-3.5 h-3.5 text-[#F4CE70] shrink-0" />
            <span>Total Penghasilan</span>
          </span>
          <span className="font-mono font-black text-sm text-[#2e6d34] bg-white px-2.5 py-0.5 rounded-lg border border-emerald-200">
            +{territoryIncome} GB / {intervalLabel}
          </span>
        </div>
      </div>

      {selectedPlayer && projectedPlayerIncome !== null && (
        <div className="pt-1.5 border-t border-emerald-200/60 flex items-center justify-between gap-2 text-[11px] text-[#253451]/75">
          <span className="font-medium truncate">
            Estimasi total income <strong>{selectedPlayer.name}</strong> setelah klaim:
          </span>
          <span className="font-mono font-extrabold text-[#253451] shrink-0">
            +{projectedPlayerIncome} GB / {intervalLabel}
          </span>
        </div>
      )}
    </div>
  );
};
