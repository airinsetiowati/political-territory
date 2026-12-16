import React from 'react';
import { Clock, Coins, MapPin, Sparkles } from 'lucide-react';
import { useGame } from '../context/GameContext';
import { formatEconomicInterval } from '../utils/incomeFormat';
import { ECONOMIC_INTERVAL_SECONDS } from '../data/gameConfig';
import { CATEGORY_NAMES } from '../utils/categoryAssets';

export const EconomicTimerSection: React.FC = () => {
  const {
    settings,
    players,
    activePlayer,
    calculatePlayerIncome
  } = useGame();

  const totalSecs = ECONOMIC_INTERVAL_SECONDS;
  const intervalLabel = formatEconomicInterval(totalSecs);
  const remainingSecs = Math.max(0, settings.timerRemainingSeconds ?? totalSecs);
  const progressPercent = Math.min(100, Math.max(0, ((totalSecs - remainingSecs) / totalSecs) * 100));

  const minutes = Math.floor(remainingSecs / 60);
  const seconds = remainingSecs % 60;
  const formattedTime = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;

  const totalProjectedPayout = players.reduce((sum, p) => sum + calculatePlayerIncome(p).totalIncome, 0);
  const isMatchActive = settings.status === 'active' && !settings.gameTimerExpired;

  const incomePlayer = activePlayer || players[0];
  const incomeBreakdown = incomePlayer ? calculatePlayerIncome(incomePlayer) : null;
  const territoryLines = incomeBreakdown?.territoryIncomeLines ?? [];
  const opportunityLines = incomeBreakdown?.opportunityIncomeLines ?? [];

  return (
    <section id="timer-section" className="bg-white rounded-3xl border border-[#EAE9E3] shadow-soft-sm p-3.5 sm:p-4 flex flex-col gap-2.5">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#EAE9E3]">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-xl bg-[#F4CE70]/20 text-[#253451] flex items-center justify-center shrink-0">
            <Clock className="w-3.5 h-3.5 text-[#D9A732]" />
          </div>
          <div className="min-w-0">
            <h3 className="font-display font-black text-xs sm:text-sm text-[#253451] uppercase tracking-wide truncate">
              Siklus Ekonomi (GB)
            </h3>
            <span className="text-[10px] text-[#253451]/60 font-bold block truncate">
              Pembagian Otomatis Setiap {intervalLabel}
            </span>
          </div>
        </div>

        <span className="text-xs font-mono font-black text-[#253451] bg-[#F8F5EC] px-2.5 py-1 rounded-lg border border-[#EAE9E3] shrink-0">
          Round #{settings.currentRound}
        </span>
      </div>

      {/* Main Countdown Display */}
      <div className="bg-[#F8F5EC] border border-[#EAE9E3] rounded-2xl p-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-baseline gap-1.5">
            <span className={`text-2xl sm:text-3xl font-mono font-black tracking-tight ${
              remainingSecs <= 30 && settings.isTimerRunning ? 'text-[#EF4444] animate-pulse' : 'text-[#253451]'
            }`}>
              {formattedTime}
            </span>
            <span className="text-[11px] font-mono font-bold text-[#253451]/50">
              / {intervalLabel}
            </span>
          </div>
          <div className="text-[10px] text-[#253451]/65 font-bold mt-0.5">
            Estimasi Income (Setiap {intervalLabel}): <span className="text-[#2e6d34] font-mono font-black">+{totalProjectedPayout} GB</span>
          </div>
        </div>

        <div className="flex flex-col items-end gap-1.5 shrink-0 ml-auto">
          <div className="flex items-center gap-1.5 bg-white px-2.5 py-1 rounded-lg border border-[#EAE9E3]">
            <span className={`w-2 h-2 rounded-full ${
              !isMatchActive ? 'bg-red-400' : settings.isTimerRunning ? 'bg-[#10B981] animate-pulse' : 'bg-amber-400'
            }`} />
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#253451]">
              {!isMatchActive ? 'Berakhir' : settings.isTimerRunning ? 'Berjalan' : 'Dijeda'}
            </span>
          </div>
          <div className="flex items-center gap-1 text-[10px] font-bold text-[#253451]/55">
            <Coins className="w-3 h-3 text-[#D9A732]" />
            <span>Otomatis</span>
          </div>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="h-1.5 w-full bg-[#F0ECE1] rounded-full overflow-hidden border border-[#EAE9E3]">
        <div
          className="h-full bg-gradient-to-r from-[#F4CE70] to-[#EF956F] transition-all duration-1000 ease-linear rounded-full"
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      {/* Income Breakdown for Active Player */}
      {incomePlayer && incomeBreakdown && (
        <div className="bg-[#F8F5EC] border border-[#EAE9E3] rounded-2xl p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-[10px] font-display font-black text-[#253451] uppercase tracking-wide">
              Rincian Pendapatan Siklus Berikutnya
            </span>
            <span className="text-[10px] font-bold text-[#253451]/70">
              Pemain: <span className="font-black text-[#253451]">{incomePlayer.name}</span>
            </span>
          </div>

          {/* Base income per owned territory */}
          <div className="bg-white border border-[#EAE9E3] rounded-xl p-2.5 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#253451]/70 flex items-center gap-1">
                <MapPin className="w-3 h-3 text-[#EF956F]" />
                <span>Pendapatan Dasar Wilayah</span>
              </span>
              <span className="font-mono text-[11px] font-black text-[#253451]">
                +{incomeBreakdown.baseIncome} GB
              </span>
            </div>

            {territoryLines.length === 0 ? (
              <div className="text-[10px] font-medium text-[#253451]/55">
                Belum ada wilayah yang dikuasai.
              </div>
            ) : (
              <ul className="space-y-1">
                {territoryLines.map(line => (
                  <li
                    key={line.territoryId}
                    className="flex items-center justify-between gap-2 text-[10px] font-bold text-[#253451]"
                  >
                    <span className="truncate">
                      {line.territoryName}
                      <span className="ml-1 font-mono text-[9px] font-extrabold text-[#253451]/50">
                        {line.territoryCode} • {CATEGORY_NAMES[line.category]}
                      </span>
                    </span>
                    <span className="font-mono text-[10px] font-black text-[#2e6d34] shrink-0">
                      +{line.baseIncome} GB
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Opportunity Buffs */}
          <div className="bg-white border border-[#EAE9E3] rounded-xl p-2.5 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#253451]/70 flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-amber-500" />
                <span>Opportunity Buff</span>
              </span>
              <span className="font-mono text-[11px] font-black text-amber-800">
                +{incomeBreakdown.opportunityIncome} GB
              </span>
            </div>

            {opportunityLines.length === 0 ? (
              <div className="text-[10px] font-medium text-[#253451]/55">
                Tidak ada Opportunity Buff aktif. Pendapatan dasar saja.
              </div>
            ) : (
              <ul className="space-y-1.5">
                {opportunityLines.map(line => (
                  <li
                    key={`${line.source}-${line.id}-${line.code}`}
                    className="flex items-start justify-between gap-2 text-[10px] font-bold text-[#253451]"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1 flex-wrap">
                        <span className="font-mono text-[9px] font-black text-amber-800 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded">
                          {line.code}
                        </span>
                        <span className="truncate">{line.title}</span>
                      </div>
                      <div className="text-[9px] font-bold text-[#253451]/55 mt-0.5">
                        {line.source === 'territory' && line.targetTerritoryName
                          ? `Wilayah: ${line.targetTerritoryName}`
                          : 'Skala umum'}
                        {' • '}
                        {line.isPermanent
                          ? 'Permanen'
                          : `${line.remainingCycles ?? 0} siklus tersisa`}
                      </div>
                    </div>
                    <span className="font-mono text-[10px] font-black text-amber-800 shrink-0">
                      +{line.incomeBonus} GB
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Next Cycle Total */}
          <div className="flex items-center justify-between gap-2 bg-[#253451] text-white rounded-xl px-3 py-2">
            <span className="text-[10px] font-extrabold uppercase tracking-wider">
              Total Pendapatan Siklus Berikutnya
            </span>
            <span className="font-mono text-sm font-black text-[#F4CE70] shrink-0">
              +{incomeBreakdown.totalIncome} GB
            </span>
          </div>
        </div>
      )}
    </section>
  );
};
