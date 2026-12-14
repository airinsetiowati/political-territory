import React, { useState, useEffect } from 'react';
import { 
  X, 
  QrCode, 
  Search, 
  CheckCircle, 
  AlertTriangle, 
  MapPin,
  ArrowRight
} from 'lucide-react';
import { useGame } from '../context/GameContext';
import { PolicyCard } from '../types/game';
import { getCardAsset, EVENT_CARD_BACK, POLICY_CARD_BACK } from '../utils/cardAssets';
import { CATEGORY_NAMES } from '../utils/categoryAssets';
import { resolveClaimForAction } from '../utils/dice';

export const QuickCardEntryModal: React.FC = () => {
  const { 
    activeModal, 
    activeModalData,
    closeModal, 
    verifyCardCode, 
    players, 
    territories, 
    activePlayer,
    claimTurnPlayer,
    activePendingClaim,
    pendingClaims,
    diceState,
    devicePlayerId,
    settings,
    setActivePolicySelection,
    openModal
  } = useGame();

  // A saved claim strip can explicitly name its roller; otherwise fall back
  // to the claim associated with the current turn.
  const rollerId = activeModalData?.rollerId || claimTurnPlayer?.id || null;
  const defaultPlayerId = rollerId || activeModalData?.playerId || activePlayer?.id || players[0]?.id || '';
  const isEventOnlyMode = activeModalData?.mode === 'event';

  const [inputCode, setInputCode] = useState('');
  const [selectedPlayerId, setSelectedPlayerId] = useState(defaultPlayerId);
  const [verificationResult, setVerificationResult] = useState<any>(null);
  const [statusMessage, setStatusMessage] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  const evaluateCode = (rawCode: string) => {
    const res = verifyCardCode(rawCode);
    if (res.type === 'not_found') {
      setVerificationResult(null);
      setStatusMessage({
        type: 'error',
        text: `Kode kartu "${rawCode.trim().toUpperCase()}" tidak ditemukan. Periksa ejaan atau periksa daftar kartu.`
      });
      return;
    }

    if (isEventOnlyMode && res.type === 'policy') {
      setVerificationResult(null);
      setStatusMessage({
        type: 'error',
        text: 'Event Card Center hanya untuk Crisis, Mission, dan Opportunity Card. Gunakan Input Kartu di Navbar atau tombol Klaim di Dice System untuk Policy Card.'
      });
      return;
    }

    setVerificationResult(res);
    if (res.type === 'policy') {
      const pol = res.card as PolicyCard;
      if (pol.isUsed && !pol.isReusable) {
        const usedBy = pol.usedByPlayerId ? players.find(p => p.id === pol.usedByPlayerId) : null;
        setStatusMessage({
          type: 'error',
          text: `Kartu Policy "${pol.code}" sudah digunakan${usedBy ? ` oleh ${usedBy.name}` : ''} dan tidak dapat dipakai lagi!`
        });
      }
    }
  };

  useEffect(() => {
    if (activeModal === 'QUICK_CARD_ENTRY') {
      setSelectedPlayerId(rollerId || activeModalData?.playerId || activePlayer?.id || players[0]?.id || '');
      const initialCode = typeof activeModalData?.cardCode === 'string' ? activeModalData.cardCode : '';
      setInputCode(initialCode);
      setStatusMessage(null);

      if (initialCode.trim()) {
        evaluateCode(initialCode);
      } else {
        setVerificationResult(null);
      }
    }
  }, [activeModal, activeModalData?.playerId, activeModalData?.rollerId, activeModalData?.cardCode, activeModalData?.mode, rollerId, activePlayer?.id]);

  if (activeModal !== 'QUICK_CARD_ENTRY') return null;

  const hasRolled = Boolean(rollerId);
  const rollerPlayer = players.find(p => p.id === rollerId);
  // Policy Card claims must always belong strictly to the active claiming player
  const effectivePolicyPlayerId = rollerId || activePlayer?.id || players[0]?.id || '';
  const effectivePolicyPlayer = players.find(p => p.id === effectivePolicyPlayerId) || activePlayer;
  const isPolicyDeviceAllowed = devicePlayerId === 'all' || !hasRolled || devicePlayerId === rollerId;
  const targetedClaim = hasRolled && rollerId
    ? (resolveClaimForAction(
        pendingClaims,
        settings.currentTurn || 1,
        activePlayer?.id,
        rollerId,
        activeModalData?.claimId
      ) || activePendingClaim)
    : null;
  const claimDiceValue = targetedClaim?.diceValue ?? (hasRolled ? diceState.currentValue : null);

  const verifiedPolicyCard = verificationResult?.type === 'policy'
    ? (verificationResult.card as PolicyCard)
    : null;
  const isPolicyCardUsed = verifiedPolicyCard ? (verifiedPolicyCard.isUsed && !verifiedPolicyCard.isReusable) : false;
  const eligibleTerritories = verifiedPolicyCard
    ? territories.filter(
        t =>
          t.ownerId === null &&
          (verifiedPolicyCard.isFreeChoice ||
            verifiedPolicyCard.category === 'free_choice' ||
            t.category === verifiedPolicyCard.category)
      )
    : [];

  const handleVerify = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setStatusMessage(null);
    if (!inputCode.trim()) {
      setStatusMessage({ type: 'error', text: 'Silakan masukkan kode kartu fisik.' });
      return;
    }
    evaluateCode(inputCode);
  };

  const handleSelectTerritoryOnMap = () => {
    if (!verifiedPolicyCard || isPolicyCardUsed || eligibleTerritories.length === 0) return;
    if (!isPolicyDeviceAllowed) {
      setStatusMessage({
        type: 'error',
        text: `Bukan giliran perangkat ini. Klaim hanya dapat dilakukan oleh ${rollerPlayer?.name || 'pelempar dadu'}.`
      });
      return;
    }

    setActivePolicySelection({
      cardCode: verifiedPolicyCard.code,
      rollerId: rollerId || null,
      claimId: targetedClaim?.id || null,
      playerId: effectivePolicyPlayerId || null,
    });
    closeModal();

    const mapEl = document.getElementById('map-section');
    if (mapEl) {
      mapEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleOpenSpecificModal = () => {
    if (!verificationResult) return;
    closeModal();
    if (verificationResult.type === 'crisis') {
      openModal('CRISIS_DETAIL', { card: verificationResult.card, playerId: selectedPlayerId });
    } else if (verificationResult.type === 'mission') {
      openModal('MISSION_DETAIL', { card: verificationResult.card, playerId: selectedPlayerId });
    } else if (verificationResult.type === 'opportunity') {
      openModal('OPPORTUNITY_DETAIL', { card: verificationResult.card, playerId: selectedPlayerId });
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#253451]/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
      <div className="bg-white border border-[#EAE9E3] rounded-3xl max-w-2xl w-full p-6 md:p-7 shadow-soft-lg relative max-h-[90vh] overflow-y-auto">
        <button
          onClick={closeModal}
          className="absolute top-4 right-4 text-[#253451]/60 hover:text-[#253451] p-1.5 rounded-xl hover:bg-[#F8F5EC] transition"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-3 mb-5">
          <div className="w-12 h-12 rounded-2xl bg-[#F8F5EC] text-[#253451] flex items-center justify-center border border-[#EAE9E3] shadow-xs">
            <QrCode className="w-6 h-6 text-[#EF956F]" />
          </div>
          <div>
            <h2 className="text-xl font-display font-black text-[#253451] tracking-tight">
              Input & Validasi Kartu Fisik
            </h2>
            <p className="text-xs text-[#253451]/70">
              Masukkan kode alfanumerik yang tertera pada kartu fisik board game Anda.
            </p>
          </div>
        </div>

        {/* Code Input Form */}
        <form onSubmit={handleVerify} className="flex gap-2 mb-4">
          <div className="relative flex-1">
            <input
              type="text"
              value={inputCode}
              onChange={e => {
                setInputCode(e.target.value);
                setVerificationResult(null);
                setStatusMessage(null);
              }}
              placeholder="Contoh: POL-01, CRS-01, MIS-01, OPP-01, SBS-01"
              className="w-full bg-[#F8F5EC] border border-[#EAE9E3] focus:border-[#253451] rounded-2xl px-4 py-3 text-sm font-mono tracking-wider text-[#253451] placeholder-[#253451]/40 uppercase outline-none font-bold transition"
              autoFocus
            />
          </div>
          <button
            type="submit"
            className="px-6 py-3 rounded-2xl bg-[#253451] hover:bg-[#1C273D] text-white font-extrabold text-sm tracking-wide shadow-soft-sm transition flex items-center gap-2 shrink-0 game-press"
          >
            <Search className="w-4 h-4 text-[#F4CE70]" />
            <span>Periksa</span>
          </button>
        </form>

        {/* Status Message Alert */}
        {statusMessage && (
          <div className={`p-3.5 rounded-2xl mb-4 text-xs font-bold flex items-center gap-2.5 border ${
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

        {/* Verification Result Display */}
        {verificationResult && verificationResult.card && (
          <div className="bg-[#F8F5EC] border border-[#EAE9E3] rounded-3xl p-5 mt-2 space-y-4">
            <div className="flex flex-col sm:flex-row gap-5">
              {/* Card Image Display */}
              <div className="w-full sm:w-44 h-56 bg-white rounded-2xl overflow-hidden border border-[#EAE9E3] flex items-center justify-center shrink-0 shadow-xs p-2">
                <img
                  src={getCardAsset(
                    verificationResult.card.image,
                    verificationResult.type === 'policy' ? POLICY_CARD_BACK : EVENT_CARD_BACK
                  )}
                  alt={verificationResult.card.title || verificationResult.card.name}
                  className="w-full h-full object-contain rounded-xl"
                  onError={(e) => {
                    (e.target as HTMLImageElement).src =
                      verificationResult.type === 'policy' ? POLICY_CARD_BACK : EVENT_CARD_BACK;
                  }}
                />
              </div>

              {/* Card Info & Details */}
              <div className="flex-1 flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                      verificationResult.type === 'policy' ? 'bg-blue-100 text-blue-800 border border-blue-200' :
                      verificationResult.type === 'crisis' ? 'bg-red-100 text-red-800 border border-red-200' :
                      verificationResult.type === 'mission' ? 'bg-purple-100 text-purple-800 border border-purple-200' :
                      'bg-emerald-100 text-emerald-800 border border-emerald-200'
                    }`}>
                      KARTU {verificationResult.type.toUpperCase()}
                    </span>
                    <span className="font-mono text-xs font-extrabold text-[#EF956F] bg-white px-2 py-0.5 rounded-md border border-[#EAE9E3]">
                      {verificationResult.card.code}
                    </span>
                    {verificationResult.isUsed && (
                      <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-700 border border-red-200 text-[10px] font-extrabold">
                        SUDAH TERPAKAI
                      </span>
                    )}
                  </div>

                  <h3 className="text-base font-display font-extrabold text-[#253451] mb-1">
                    {verificationResult.card.title || verificationResult.card.name}
                  </h3>

                  <p className="text-xs text-[#253451]/75 leading-relaxed mb-3 font-medium">
                    {verificationResult.card.description || 'Kartu Policy fisik untuk mengklaim wilayah sovereign.'}
                  </p>
                </div>

                {/* Player Info / Selector */}
                <div className="pt-3 border-t border-[#EAE9E3]">
                  {verificationResult.type === 'policy' ? (
                    <div className="space-y-2">
                      <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#253451]/70">
                        Pemain Aktif yang Akan Klaim:
                      </div>
                      <div className="p-2.5 rounded-xl bg-white border border-[#253451]/25 flex items-center justify-between text-xs font-bold text-[#253451]">
                        <div className="flex items-center gap-2">
                          <span className={`w-2.5 h-2.5 rounded-full ${
                            effectivePolicyPlayer?.color === 'red' ? 'bg-[#EF4444]' :
                            effectivePolicyPlayer?.color === 'blue' ? 'bg-[#3B82F6]' :
                            effectivePolicyPlayer?.color === 'green' ? 'bg-[#10B981]' : 'bg-[#F59E0B]'
                          }`} />
                          <span>{effectivePolicyPlayer?.name}</span>
                          {hasRolled && (
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-900">
                              🎲 Dadu: {claimDiceValue ?? '-'}
                            </span>
                          )}
                        </div>
                        <span className="font-mono text-[11px]">{effectivePolicyPlayer?.budget ?? 0} GB</span>
                      </div>
                      {!hasRolled && (
                        <div className="px-2.5 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-[10px] font-bold text-amber-900">
                          🎲 {activePlayer?.name} perlu melakukan <strong>Roll Dice</strong> terlebih dahulu sebelum mengonfirmasi klaim wilayah di peta.
                        </div>
                      )}
                      {hasRolled && !isPolicyDeviceAllowed && (
                        <div className="px-2.5 py-1.5 rounded-xl bg-red-50 border border-red-200 text-[10px] font-bold text-red-700">
                          Perangkat ini berperan sebagai pemain lain. Hanya {rollerPlayer?.name} atau Meja Bersama yang dapat melakukan klaim.
                        </div>
                      )}
                    </div>
                  ) : (
                    <>
                      <label className="block text-[11px] font-extrabold uppercase tracking-wider text-[#253451]/70 mb-1.5">
                        Pemain yang Melakukan Aksi:
                      </label>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {players.map(p => {
                          const isSelected = selectedPlayerId === p.id;
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => setSelectedPlayerId(p.id)}
                              className={`p-2 rounded-xl border text-xs font-bold flex items-center justify-between transition ${
                                isSelected
                                  ? 'bg-[#253451] text-white border-[#253451] shadow-xs'
                                  : 'bg-white border-[#EAE9E3] text-[#253451] hover:bg-[#EAE9E3]'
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
                              <span className="font-mono text-[10px]">{p.budget}GB</span>
                            </button>
                          );
                        })}
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Action Section Depending on Type */}
            {verificationResult.type === 'policy' && verifiedPolicyCard && (
              <div className="pt-3 border-t border-[#EAE9E3] space-y-3">
                <div className="p-3.5 bg-white rounded-2xl border border-[#EAE9E3] flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#253451]/55">
                      Kategori Wilayah Kartu
                    </div>
                    <div className="font-display font-black text-sm text-[#253451] mt-0.5">
                      {verifiedPolicyCard.isFreeChoice || verifiedPolicyCard.category === 'free_choice'
                        ? 'FREE TERRITORY (Bebas Pilih Kategori Apa Saja)'
                        : `${CATEGORY_NAMES[verifiedPolicyCard.category]} (${verifiedPolicyCard.category.toUpperCase()})`}
                    </div>
                  </div>
                  <span className={`text-[11px] font-mono font-extrabold px-2.5 py-1 rounded-xl border ${
                    eligibleTerritories.length > 0 && !isPolicyCardUsed
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-red-50 text-red-700 border-red-200'
                  }`}>
                    {isPolicyCardUsed
                      ? 'Kartu Sudah Digunakan'
                      : `${eligibleTerritories.length} Wilayah Tersedia di Peta`}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handleSelectTerritoryOnMap}
                  disabled={isPolicyCardUsed || eligibleTerritories.length === 0 || diceState.isRolling || !isPolicyDeviceAllowed}
                  className="w-full py-3.5 rounded-2xl bg-[#253451] hover:bg-[#1C273D] text-[#F4CE70] font-extrabold text-xs uppercase tracking-wider shadow-soft-sm transition flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed game-press"
                >
                  <MapPin className="w-4 h-4 text-[#F4CE70]" />
                  <span>
                    {isPolicyCardUsed
                      ? 'Kartu Sudah Digunakan'
                      : eligibleTerritories.length === 0
                        ? 'Tidak Ada Wilayah Tersedia untuk Kategori Ini'
                        : !isPolicyDeviceAllowed
                          ? `Menunggu ${rollerPlayer?.name}`
                          : 'Tampilkan & Pilih Wilayah di Peta'}
                  </span>
                </button>
              </div>
            )}

            {(verificationResult.type === 'crisis' || 
              verificationResult.type === 'mission' || 
              verificationResult.type === 'opportunity') && (
              <div className="pt-3 border-t border-[#EAE9E3]">
                <button
                  type="button"
                  onClick={handleOpenSpecificModal}
                  className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#F4CE70] to-[#EF956F] hover:opacity-95 text-[#253451] font-black text-xs uppercase tracking-wider shadow-soft-sm transition flex items-center justify-center gap-2 game-press"
                >
                  <span>Buka Dialog {verificationResult.type.toUpperCase()}</span>
                  <ArrowRight className="w-4 h-4 stroke-[2.5]" />
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
