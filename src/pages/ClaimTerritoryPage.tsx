import React, { useState, useEffect } from 'react';
import { 
  Flag, 
  Search, 
  CheckCircle, 
  AlertTriangle, 
  Coins, 
  Award, 
  TrendingUp, 
  MapPin, 
  QrCode 
} from 'lucide-react';
import { useGame } from '../context/GameContext';
import { Territory } from '../types/game';
import { CategoryLogo } from '../components/CategoryLogo';
import { TerritoryClaimIncomeInfo } from '../components/TerritoryClaimIncomeInfo';
import {
  formatEconomicInterval,
  getTerritoryBaseIncome,
  getTerritoryBasePoints,
  getTerritoryClaimCost,
} from '../utils/incomeFormat';

export const ClaimTerritoryPage: React.FC = () => {
  const { 
    players, 
    territories, 
    activePlayer,
    activePendingClaim,
    pendingClaims,
    diceState,
    devicePlayerId,
    settings,
    economyConfig,
    calculatePlayerIncome,
    claimTerritory
  } = useGame();

  const [selectedClaimId, setSelectedClaimId] = useState(activePendingClaim?.id || pendingClaims[0]?.id || '');
  const [selectedPlayerId, setSelectedPlayerId] = useState(
    activePendingClaim?.playerId || activePlayer?.id || players[0]?.id || ''
  );
  const [selectedTerritoryId, setSelectedTerritoryId] = useState('');
  const [cardCode, setCardCode] = useState('');
  const [statusMessage, setStatusMessage] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  // Keep the chosen dice right valid as new rolls create or resolve claims.
  useEffect(() => {
    if (activePendingClaim?.id) {
      setSelectedClaimId(activePendingClaim.id);
    }
  }, [activePendingClaim?.id]);

  useEffect(() => {
    setSelectedClaimId(prev =>
      pendingClaims.some(c => c.id === prev)
        ? prev
        : (activePendingClaim?.id || pendingClaims[0]?.id || '')
    );
  }, [pendingClaims, activePendingClaim?.id]);

  const selectedClaim = pendingClaims.find(c => c.id === selectedClaimId) || activePendingClaim || null;
  // Legacy saved games may still have a roll without a persisted claim queue.
  const rollerId = selectedClaim?.playerId ||
    (!pendingClaims.length && diceState.hasRolledThisTurn ? diceState.lastRolledByPlayerId : null);
  const hasRolled = Boolean(rollerId);

  // Default the owner to the roller, but allow the host to choose any player.
  useEffect(() => {
    setSelectedPlayerId(rollerId || activePlayer?.id || players[0]?.id || '');
  }, [rollerId, activePlayer?.id]);

  const effectivePlayerId = selectedPlayerId || rollerId || activePlayer?.id || players[0]?.id || '';
  const selectedPlayer = players.find(p => p.id === effectivePlayerId);
  const rollerPlayer = players.find(p => p.id === rollerId);
  const isDeviceAllowed = devicePlayerId === 'all' || devicePlayerId === rollerId;
  const claimDiceValue = selectedClaim?.diceValue ?? (hasRolled ? diceState.currentValue : null);
  const selectedTerritory = territories.find(t => t.id === selectedTerritoryId);
  const unclaimedTerritories = territories.filter(t => t.ownerId === null);
  const intervalLabel = formatEconomicInterval(settings.economicIntervalSeconds);
  const selectedPlayerIncome = selectedPlayer ? calculatePlayerIncome(selectedPlayer).totalIncome : undefined;

  const handleSelectTerritory = (t: Territory) => {
    setSelectedTerritoryId(t.id);
    setCardCode(t.code);
    setStatusMessage(null);
  };

  const handleClaimSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMessage(null);

    if (!effectivePlayerId) {
      setStatusMessage({ type: 'error', text: 'Pilih pemain yang akan mengklaim wilayah.' });
      return;
    }
    if (settings.status !== 'active') {
      setStatusMessage({ type: 'error', text: 'Pertandingan belum aktif.' });
      return;
    }
    if (diceState.isRolling) {
      setStatusMessage({ type: 'error', text: 'Animasi dadu sedang berlangsung.' });
      return;
    }
    if (!hasRolled || !rollerId) {
      setStatusMessage({ type: 'error', text: `${activePlayer?.name || 'Pemain aktif'} harus melempar dadu terlebih dahulu sebelum mengklaim wilayah.` });
      return;
    }
    if (!isDeviceAllowed) {
      setStatusMessage({ type: 'error', text: `Bukan giliran perangkat ini. Hanya ${rollerPlayer?.name || 'pelempar dadu'} atau Meja Bersama yang dapat melakukan klaim.` });
      return;
    }
    if (!selectedTerritoryId) {
      setStatusMessage({ type: 'error', text: 'Pilih wilayah yang belum dikuasai.' });
      return;
    }
    if (!cardCode.trim()) {
      setStatusMessage({ type: 'error', text: 'Masukkan kode kartu fisik.' });
      return;
    }

    const res = claimTerritory(effectivePlayerId, selectedTerritoryId, cardCode, rollerId, selectedClaim?.id);
    if (res.success) {
      setStatusMessage({ type: 'success', text: res.message });
      setSelectedTerritoryId('');
      setCardCode('');
    } else {
      setStatusMessage({ type: 'error', text: res.message });
    }
  };

  return (
    <div className="max-w-7xl mx-auto p-4 md:p-8 space-y-6 md:space-y-8 animate-in fade-in duration-300">
      {/* Header */}
      <div className="bg-white rounded-3xl p-6 md:p-8 border border-[#EAE9E3] shadow-soft-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F8F5EC] text-xs font-extrabold text-[#253451] mb-2 border border-[#EAE9E3]">
            <span>🚩 Sovereign Expansion</span>
          </div>
          <h1 className="text-2xl md:text-3xl font-display font-black text-[#253451] tracking-tight">
            Klaim Wilayah Sovereign
          </h1>
          <p className="text-xs md:text-sm text-[#253451]/70 mt-1">
            Gunakan kartu Policy atau Bebas Pilih fisik untuk menduduki wilayah baru dan memperoleh hak ekonomi.
          </p>
        </div>

        <div className="bg-[#F8F5EC] border border-[#EAE9E3] rounded-2xl px-4 py-2.5 text-center font-mono text-xs">
          <span className="text-[#253451]/60 block text-[10px] font-extrabold uppercase">Wilayah Tersisa</span>
          <span className="text-[#253451] font-black text-base">{unclaimedTerritories.length} / 40</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Form: Claim Configuration */}
        <div className="bg-white border border-[#EAE9E3] rounded-3xl p-6 shadow-soft-sm space-y-5 lg:col-span-1">
          <h2 className="font-display font-black text-base text-[#253451] flex items-center gap-2">
            <Flag className="w-4 h-4 text-[#EF956F]" />
            <span>Formulir Klaim Wilayah</span>
          </h2>

          <form onSubmit={handleClaimSubmit} className="space-y-4">
            {/* Step 1: Select Player */}
            <div>
              <label className="block text-xs font-extrabold text-[#253451]/70 mb-1.5">
                1. Pemilik Wilayah yang Akan Klaim (bisa pemain mana saja):
              </label>
              {rollerId ? (
                <div className="mb-2 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] font-bold text-amber-900">
                  🎲 Hak klaim berasal dari <strong>{rollerPlayer?.name}</strong> (Dadu: {claimDiceValue ?? '-'}). Biaya klaim dibayar oleh pemain yang dipilih di bawah.
                </div>
              ) : (
                <div className="mb-2 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] font-bold text-amber-900">
                  🎲 <strong>{activePlayer?.name}</strong> harus melakukan Roll Dice terlebih dahulu sebelum mengklaim wilayah.
                </div>
              )}
              {pendingClaims.length > 1 && (
                <div className="mb-2">
                  <label className="block text-[10px] font-extrabold uppercase text-[#253451]/60 mb-1">
                    Hak klaim dadu yang digunakan:
                  </label>
                  <select
                    value={selectedClaimId}
                    onChange={e => setSelectedClaimId(e.target.value)}
                    className="w-full bg-white border border-[#EAE9E3] rounded-xl px-3 py-2 text-[11px] font-bold text-[#253451] outline-none"
                  >
                    {pendingClaims.map(claim => {
                      const claimOwner = players.find(p => p.id === claim.playerId);
                      return (
                        <option key={claim.id} value={claim.id}>
                          {claimOwner?.name || claim.playerId} — dadu {claim.diceValue} (Giliran #{claim.turn})
                        </option>
                      );
                    })}
                  </select>
                </div>
              )}
              {hasRolled && !isDeviceAllowed && (
                <div className="mb-2 px-3 py-1.5 rounded-xl bg-red-50 border border-red-200 text-[11px] font-bold text-red-700">
                  Perangkat ini berperan sebagai pemain lain. Hanya {rollerPlayer?.name} atau Meja Bersama yang dapat mengeksekusi klaim.
                </div>
              )}
              <div className="grid grid-cols-2 gap-2">
                {players.map(p => {
                  return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedPlayerId(p.id)}
                    className={`p-2.5 rounded-xl border text-xs font-bold flex items-center justify-between transition ${
                      effectivePlayerId === p.id
                        ? 'bg-[#253451] text-white border-[#253451] shadow-xs'
                        : 'bg-[#F8F5EC] border-[#EAE9E3] text-[#253451] hover:bg-[#EAE9E3]'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 truncate">
                      <span className={`w-2.5 h-2.5 rounded-full ${
                        p.color === 'red' ? 'bg-[#EF4444]' :
                        p.color === 'blue' ? 'bg-[#3B82F6]' :
                        p.color === 'green' ? 'bg-[#10B981]' : 'bg-[#F59E0B]'
                      }`} />
                      <span className="truncate">{p.name}</span>
                    </div>
                    <span className="font-mono text-[10px]">{p.budget} GB</span>
                  </button>
                  );
                })}
              </div>
            </div>

            {/* Step 2: Selected Territory info */}
            <div>
              <label className="block text-xs font-extrabold text-[#253451]/70 mb-1.5">
                2. Wilayah Target:
              </label>
              {selectedTerritory ? (
                <div className="space-y-3">
                  <div className="p-3.5 bg-[#F8F5EC] rounded-2xl border border-[#EAE9E3] flex justify-between items-center text-xs">
                    <div className="flex items-center gap-2.5">
                      <CategoryLogo category={selectedTerritory.category} size="sm" />
                      <div>
                        <div className="font-black text-[#253451]">{selectedTerritory.name}</div>
                        <div className="text-[11px] text-[#253451]/60 capitalize">
                          {selectedTerritory.category} ({selectedTerritory.code})
                        </div>
                      </div>
                    </div>
                    <div className="text-right font-mono font-bold">
                      <div className="text-[#253451]">Biaya: {getTerritoryClaimCost(selectedTerritory, economyConfig)} GB</div>
                      <div className="text-[#73B77A]">+{getTerritoryBaseIncome(selectedTerritory, economyConfig)} GB / {intervalLabel}</div>
                    </div>
                  </div>

                  <TerritoryClaimIncomeInfo
                    territory={selectedTerritory}
                    economyConfig={economyConfig}
                    economicIntervalSeconds={settings.economicIntervalSeconds}
                    selectedPlayer={selectedPlayer}
                    selectedPlayerCurrentIncome={selectedPlayerIncome}
                  />
                </div>
              ) : (
                <div className="p-4 bg-[#F8F5EC] rounded-2xl border border-dashed border-[#EAE9E3] text-center text-xs text-[#253451]/50 italic">
                  Klik salah satu wilayah di daftar sebelah kanan.
                </div>
              )}
            </div>

            {/* Step 3: Card Code Input */}
            <div>
              <label className="block text-xs font-extrabold text-[#253451]/70 mb-1.5">
                3. Kode Kartu Policy (Fisik):
              </label>
              <input
                type="text"
                value={cardCode}
                onChange={e => setCardCode(e.target.value)}
                placeholder="Contoh: POL-01 atau Bebas Pilih SBS-01"
                className="w-full bg-[#F8F5EC] border border-[#EAE9E3] focus:border-[#253451] rounded-2xl px-4 py-2.5 text-xs font-mono uppercase text-[#253451] outline-none font-bold"
              />
            </div>

            {/* Alert Message */}
            {statusMessage && (
              <div className={`p-3 rounded-2xl text-xs font-bold flex items-center gap-2 border ${
                statusMessage.type === 'error'
                  ? 'bg-red-50 border-red-200 text-red-700'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-800'
              }`}>
                {statusMessage.type === 'error' ? (
                  <AlertTriangle className="w-4 h-4 shrink-0 text-red-500" />
                ) : (
                  <CheckCircle className="w-4 h-4 shrink-0 text-emerald-600" />
                )}
                <span>{statusMessage.text}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={!selectedTerritoryId || !hasRolled || diceState.isRolling || !isDeviceAllowed || settings.status !== 'active'}
              className="w-full py-3.5 rounded-2xl bg-[#253451] hover:bg-[#1C273D] text-white font-extrabold text-xs uppercase tracking-wider shadow-soft-sm transition flex items-center justify-center gap-2 disabled:opacity-40 game-press"
            >
              <Flag className="w-4 h-4 text-[#F4CE70]" />
              <span>
                {!hasRolled
                  ? `Roll Dice Terlebih Dahulu (${activePlayer?.name})`
                  : !isDeviceAllowed
                    ? `Menunggu ${rollerPlayer?.name}`
                    : `Eksekusi Klaim Wilayah (${selectedPlayer?.name})`}
              </span>
            </button>
          </form>
        </div>

        {/* Right: Unclaimed Territories Grid */}
        <div className="bg-white border border-[#EAE9E3] rounded-3xl p-6 shadow-soft-sm space-y-4 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-black text-base text-[#253451] flex items-center gap-2">
              <MapPin className="w-4 h-4 text-[#3B82F6]" />
              <span>Daftar Wilayah Belum Dikuasai ({unclaimedTerritories.length})</span>
            </h2>
            <span className="text-xs text-[#253451]/50 font-medium">Klik untuk memilih</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 max-h-[600px] overflow-y-auto pr-1">
            {unclaimedTerritories.map(t => {
              const isSelected = selectedTerritoryId === t.id;
              return (
                <div
                  key={t.id}
                  onClick={() => handleSelectTerritory(t)}
                  className={`p-3.5 rounded-2xl border-2 transition cursor-pointer flex flex-col justify-between space-y-2 card-hover ${
                    isSelected
                      ? 'bg-amber-50/60 border-[#F4CE70] shadow-soft-sm'
                      : 'bg-[#F8F5EC] border-[#EAE9E3] hover:border-[#253451]/30'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <CategoryLogo category={t.category} size="xs" />
                      <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-white text-[#253451] border border-[#EAE9E3]">
                        {t.category}
                      </span>
                    </div>
                    <span className="font-mono text-xs font-bold text-[#EF956F]">{t.code}</span>
                  </div>

                  <div>
                    <h3 className="font-bold text-xs text-[#253451]">{t.name}</h3>
                  </div>

                  <div className="pt-2 border-t border-[#EAE9E3] flex justify-between items-center text-[11px] font-mono font-bold">
                    <span className="text-[#253451]">{getTerritoryClaimCost(t, economyConfig)} GB</span>
                    <span className="text-[#73B77A]">+{getTerritoryBaseIncome(t, economyConfig)} GB / {intervalLabel}</span>
                    <span className="text-[#3B82F6]">+{getTerritoryBasePoints(t, economyConfig)} VP</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
