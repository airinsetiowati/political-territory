import React, { useEffect, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { useGame } from '../context/GameContext';
import {
  formatEconomicInterval,
  getTerritoryBaseIncome,
  getTerritoryBasePoints,
  getTerritoryClaimCost
} from '../utils/incomeFormat';

export const TerritoryDetailModal: React.FC = () => {
  const {
    activeModal,
    activeModalData,
    closeModal,
    openModal,
    territories,
    players,
    claimTurnPlayer,
    activePlayer,
    claimTerritory,
    settings,
    economyConfig,
  } = useGame();
  const [code, setCode] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    setCode('');
    setError('');
  }, [activeModal, activeModalData?.territoryId]);

  if (activeModal !== 'TERRITORY_DETAIL' || !activeModalData?.territoryId) return null;

  const territory = territories.find(t => t.id === activeModalData.territoryId);
  if (!territory) return null;

  const owner = territory.ownerId ? players.find(p => p.id === territory.ownerId) : null;
  const isClaimForm = Boolean(activeModalData.claimMode);
  const playerId =
    activeModalData.rollerId ||
    activeModalData.playerId ||
    claimTurnPlayer?.id ||
    activePlayer?.id ||
    '';

  // Mirror the exact values used by claimTerritory so the preview always
  // matches what is deducted / rewarded when the claim succeeds.
  const claimPlayer = players.find(p => p.id === playerId);
  const claimCost = getTerritoryClaimCost(territory, economyConfig);
  const basePoints = getTerritoryBasePoints(territory, economyConfig);
  const baseIncome = getTerritoryBaseIncome(territory, economyConfig);
  const intervalLabel = formatEconomicInterval(settings.economicIntervalSeconds);
  const currentBudget = claimPlayer?.budget ?? 0;
  const hasEnoughBudget = Boolean(claimPlayer) && currentBudget >= claimCost;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!hasEnoughBudget) {
      // Balance warning is already shown above; keep the popup open.
      return;
    }

    if (!code.trim()) {
      setError('Kode kartu tidak valid. Silakan masukkan kode Policy Card.');
      return;
    }

    const result = claimTerritory(
      playerId,
      territory.id,
      code,
      playerId,
      activeModalData.claimId
    );

    if (result.success) {
      // Close immediately after a successful claim so the map updates at once.
      closeModal();
    } else {
      // Keep the popup open so the player can fix the card code.
      setError(result.message);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#253451]/60 backdrop-blur-sm flex items-center justify-center p-3"
      onMouseDown={e => {
        if (e.target === e.currentTarget) closeModal();
      }}
    >
      <div className="bg-white border border-[#EAE9E3] rounded-3xl max-w-md w-full p-6 shadow-soft-lg relative">
        <button
          type="button"
          onClick={closeModal}
          aria-label="Close"
          className="absolute top-4 right-4 text-[#253451]/60 hover:text-[#253451] p-1"
        >
          <X className="w-5 h-5" />
        </button>

        {isClaimForm ? (
          <>
            <h2 className="text-xl font-black text-[#253451] uppercase pr-8">Claim Territory</h2>

            <div className="mt-4 text-xs font-bold text-[#253451]/70">Nama Wilayah</div>
            <div className="text-sm font-bold text-[#253451]">{territory.name}</div>

            <div className="mt-3 text-xs font-bold text-[#253451]/70">Kategori Wilayah</div>
            <div className="text-sm font-bold text-[#253451] capitalize">{territory.category}</div>

            {/* Claim Preview: cost, points reward, and projected economic income */}
            <div className="mt-4 bg-[#F8F5EC] border border-[#EAE9E3] rounded-2xl p-3 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-[#253451]/70">Claim Cost</span>
                <span className="font-mono font-black text-[#EF4444]">{claimCost} GB</span>
              </div>
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-[#253451]/70">Points Reward</span>
                <span className="font-mono font-black text-[#3B82F6]">+{basePoints} Points</span>
              </div>
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-[#253451]/70">Income per {intervalLabel}</span>
                <span className="font-mono font-black text-[#2e6d34]">+{baseIncome} GB</span>
              </div>
              <p className="pt-1 border-t border-[#EAE9E3] text-[10px] leading-snug text-[#253451]/60 font-medium">
                Pratinjau pendapatan wilayah. Income +{baseIncome} GB baru masuk pada siklus ekonomi
                berikutnya (setiap {intervalLabel}), bukan saat klaim.
              </p>
            </div>

            <div className="mt-3 flex items-center justify-between gap-2 text-[11px] font-bold">
              <span className="text-[#253451]/70">
                Saldo {claimPlayer?.name || 'Pemain'}
              </span>
              <span className={hasEnoughBudget ? 'font-mono text-[#2e6d34]' : 'font-mono text-[#EF4444]'}>
                {currentBudget} GB
              </span>
            </div>

            {!hasEnoughBudget && (
              <div
                role="alert"
                className="mt-2 p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex gap-2"
              >
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  Saldo Government Budget tidak mencukupi untuk mengklaim wilayah ini (butuh {claimCost} GB).
                </span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              <label className="block text-xs font-bold text-[#253451]">
                Kode Policy Card
                <input
                  autoFocus
                  autoComplete="off"
                  value={code}
                  onChange={e => {
                    setCode(e.target.value.toUpperCase());
                    setError('');
                  }}
                  placeholder="Masukkan kode kartu"
                  className="mt-1 w-full bg-[#F8F5EC] border border-[#EAE9E3] focus:border-[#253451] rounded-xl px-3.5 py-3 text-sm font-mono uppercase outline-none"
                />
              </label>

              {error && (
                <div
                  role="alert"
                  className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex gap-2"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="submit"
                  disabled={!hasEnoughBudget}
                  className="py-3 rounded-xl bg-[#253451] hover:bg-[#1C273D] text-white text-xs font-extrabold uppercase transition disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-[#253451]"
                >
                  Confirm Claim
                </button>
                <button
                  type="button"
                  onClick={closeModal}
                  className="py-3 rounded-xl bg-[#F8F5EC] hover:bg-[#EAE9E3] text-[#253451] border border-[#EAE9E3] text-xs font-extrabold uppercase transition"
                >
                  Cancel
                </button>
              </div>
            </form>
          </>
        ) : (
          <>
            <h2 className="text-xl font-black text-[#253451] uppercase pr-8">Informasi Wilayah</h2>

            <div className="mt-4 text-xs font-bold text-[#253451]/70">Nama Tempat</div>
            <div className="text-sm font-bold text-[#253451]">{territory.name}</div>

            <div className="mt-4 text-xs uppercase tracking-wider font-extrabold text-[#253451]/60">
              Status Kepemilikan
            </div>
            <div className="mt-1 text-sm font-bold text-[#253451]">
              {owner ? 'OWNED / Sudah Dikuasai' : 'AVAILABLE / Belum Dikuasai'}
            </div>
            {owner && (
              <div className="mt-2 flex items-center gap-2 text-sm font-bold text-[#253451]">
                <span
                  className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                    owner.color === 'red'
                      ? 'bg-[#EF4444]'
                      : owner.color === 'blue'
                        ? 'bg-[#3B82F6]'
                        : owner.color === 'green'
                          ? 'bg-[#10B981]'
                          : 'bg-[#F59E0B]'
                  }`}
                />
                <span className="text-xs font-extrabold uppercase tracking-wider text-[#253451]/60">
                  Pemilik:
                </span>
                <span>{owner.name}</span>
              </div>
            )}

            {!owner && settings.status === 'active' && (
              <button
                type="button"
                onClick={() => openModal('TERRITORY_DETAIL', { ...activeModalData, claimMode: true })}
                className="mt-5 w-full py-3 rounded-xl bg-[#253451] hover:bg-[#1C273D] text-white text-xs font-extrabold uppercase transition"
              >
                Claim Territory
              </button>
            )}
            <button
              type="button"
              onClick={closeModal}
              className="mt-2 w-full py-3 rounded-xl bg-[#F8F5EC] hover:bg-[#EAE9E3] text-[#253451] border border-[#EAE9E3] text-xs font-extrabold uppercase transition"
            >
              Close
            </button>
          </>
        )}
      </div>
    </div>
  );
};
