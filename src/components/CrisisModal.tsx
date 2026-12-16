import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  ShieldAlert,
  AlertTriangle,
  CheckCircle,
  Ban,
  EyeOff,
  Coins,
  Award,
  UserCheck
} from 'lucide-react';
import { useGame } from '../context/GameContext';
import { CrisisCard, CrisisResolutionResult } from '../types/game';
import { getCardAsset, EVENT_CARD_BACK } from '../utils/cardAssets';

export const CrisisModal: React.FC = () => {
  const {
    activeModal,
    activeModalData,
    closeModal,
    players,
    crisisCards,
    activePlayer,
    calculatePlayerVictoryPoints,
    resolveCrisis
  } = useGame();

  const [selectedOption, setSelectedOption] = useState<'A' | 'B' | 'C' | 'DECLINE' | null>(null);
  const [confirmedResult, setConfirmedResult] = useState<CrisisResolutionResult | null>(null);
  const [statusMessage, setStatusMessage] = useState<{ type: 'error' | 'success'; text: string } | null>(null);
  const isSubmittingRef = useRef(false);

  // Reset local modal state every time a crisis card is opened
  useEffect(() => {
    if (activeModal === 'CRISIS_DETAIL') {
      setSelectedOption(null);
      setConfirmedResult(null);
      setStatusMessage(null);
      isSubmittingRef.current = false;
    }
  }, [activeModal, activeModalData?.card?.id]);

  const modalCard: CrisisCard | null = activeModal === 'CRISIS_DETAIL' ? activeModalData?.card : null;
  const card: CrisisCard | null = modalCard
    ? (crisisCards.find(c => c.id === modalCard.id || c.code === modalCard.code) || modalCard)
    : null;

  if (activeModal !== 'CRISIS_DETAIL' || !card) return null;

  // Enforce active turn player for any new crisis resolution
  const targetPlayer = activePlayer || players[0];
  const resolvedByPlayer = card.usedByPlayerId
    ? players.find(p => p.id === card.usedByPlayerId)
    : undefined;
  const displayPlayer = (card.isUsed && !card.isReusable && resolvedByPlayer)
    ? resolvedByPlayer
    : targetPlayer;

  const isAlreadyResolved = Boolean(card.isUsed && !card.isReusable);
  const showConsequences = Boolean(confirmedResult) || isAlreadyResolved;

  // Build read-only summary when reopening an already-resolved card
  const historicalOutcome = (() => {
    if (!isAlreadyResolved || confirmedResult) return null;
    if (card.selectedOption === 'DECLINE') {
      return {
        optionId: 'DECLINE' as const,
        choiceLabel: `Tolak Semua Opsi: ${card.declineOption.text}`,
        effectDescription: card.declineOption.description,
        netGB: (Number(card.declineOption.rewardGB) || 0) - (Number(card.declineOption.costGB) || 0),
        pointChange: Number(card.declineOption.pointChange) || 0,
      };
    }
    const chosenOpt = card.options.find(o => o.id === card.selectedOption);
    if (!chosenOpt) return null;
    return {
      optionId: chosenOpt.id,
      choiceLabel: `Opsi ${chosenOpt.id}: ${chosenOpt.text}`,
      effectDescription: chosenOpt.description,
      netGB: (Number(chosenOpt.rewardGB) || 0) - (Number(chosenOpt.costGB) || 0),
      pointChange: Number(chosenOpt.pointChange) || 0,
    };
  })();

  const activeOutcome = confirmedResult || historicalOutcome;
  const activeSelection = confirmedResult?.optionId || (isAlreadyResolved ? card.selectedOption : null) || selectedOption;
  const displayPlayerVP = displayPlayer ? calculatePlayerVictoryPoints(displayPlayer).totalVP : 0;

  const handleResolve = () => {
    if (isSubmittingRef.current || confirmedResult || isAlreadyResolved) return;

    if (!selectedOption) {
      setStatusMessage({ type: 'error', text: 'Silakan pilih salah satu tindakan penanganan krisis terlebih dahulu.' });
      return;
    }
    if (!targetPlayer?.id) {
      setStatusMessage({ type: 'error', text: 'Pemain yang sedang mendapat giliran tidak ditemukan.' });
      return;
    }

    isSubmittingRef.current = true;
    const res = resolveCrisis(card.id, targetPlayer.id, selectedOption);
    if (res.success && res.result) {
      setConfirmedResult(res.result);
      setStatusMessage({ type: 'success', text: res.message });
    } else {
      isSubmittingRef.current = false;
      setStatusMessage({ type: 'error', text: res.message });
    }
  };

  const renderPlayerDotColor = (color?: string) => {
    if (color === 'red') return 'bg-[#EF4444]';
    if (color === 'blue') return 'bg-[#3B82F6]';
    if (color === 'green') return 'bg-[#10B981]';
    return 'bg-[#F59E0B]';
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#253451]/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
      <div className="bg-white border border-[#EAE9E3] rounded-3xl max-w-3xl w-full p-6 md:p-8 shadow-soft-lg relative max-h-[92vh] overflow-y-auto">
        <button
          type="button"
          onClick={closeModal}
          className="absolute top-4 right-4 text-[#253451]/60 hover:text-[#253451] p-1.5 rounded-xl hover:bg-[#F8F5EC] transition"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Modal Header */}
        <div className="flex items-center gap-3.5 mb-5">
          <div className="w-12 h-12 rounded-2xl bg-red-100 text-red-600 flex items-center justify-center border border-red-200 shadow-xs shrink-0">
            <ShieldAlert className="w-6 h-6 stroke-[2.5]" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-red-100 text-red-800 border border-red-200">
                ⚡ SITUASI KRISIS DARURAT
              </span>
              <span className="text-xs font-mono font-extrabold text-[#EF956F] bg-[#F8F5EC] px-2 py-0.5 rounded-md border border-[#EAE9E3]">
                {card.code}
              </span>
            </div>
            <h2 className="text-xl font-display font-black text-[#253451] uppercase tracking-wide mt-1">
              {card.title}
            </h2>
          </div>
        </div>

        {/* Card Artwork & Crisis Situation */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-5">
          <div className="h-64 md:h-72 bg-[#F8F5EC] rounded-2xl overflow-hidden border border-[#EAE9E3] flex items-center justify-center p-3 shadow-xs">
            <img
              src={getCardAsset(card.image, EVENT_CARD_BACK)}
              alt={card.title}
              className="w-full h-full object-contain rounded-xl drop-shadow-sm"
              onError={(e) => {
                (e.target as HTMLImageElement).src = EVENT_CARD_BACK;
              }}
            />
          </div>

          <div className="flex flex-col justify-between space-y-4">
            <div>
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#253451]/60 mb-1.5">
                Situasi &amp; Pertanyaan Krisis:
              </h3>
              <p className="text-xs text-[#253451] leading-relaxed bg-[#F8F5EC] p-4 rounded-2xl border border-[#EAE9E3] font-medium">
                {card.description}
              </p>
            </div>

            {/* Active Turn Player Box (Locked to Active Player) */}
            <div>
              <label className="block text-[11px] font-extrabold uppercase tracking-wider text-[#253451]/70 mb-1.5">
                {isAlreadyResolved && !confirmedResult
                  ? 'Diselesaikan Oleh Pemain:'
                  : 'Pemain Aktif (Sedang Giliran):'}
              </label>
              {displayPlayer && (
                <div className="p-3 rounded-2xl bg-[#253451] text-white border border-[#253451] shadow-xs flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className={`w-3 h-3 rounded-full shrink-0 ${renderPlayerDotColor(displayPlayer.color)}`} />
                    <div className="min-w-0">
                      <div className="text-xs font-black truncate flex items-center gap-1.5">
                        <span>{displayPlayer.name}</span>
                        <UserCheck className="w-3.5 h-3.5 text-[#F4CE70] shrink-0" />
                      </div>
                      <div className="text-[10px] text-white/70 font-bold uppercase tracking-wider">
                        {isAlreadyResolved && !confirmedResult ? 'Pengambil Keputusan' : 'Giliran Aktif'}
                      </div>
                    </div>
                  </div>
                  <div className="text-right font-mono text-xs font-bold shrink-0">
                    <div className="text-[#F4CE70]">{displayPlayer.budget} GB</div>
                    <div className="text-white/80 text-[10px]">{displayPlayerVP} VP</div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Consequence Hidden Notice (only shown before confirmation) */}
        {!showConsequences && (
          <div className="mb-4 px-3.5 py-2.5 rounded-2xl bg-[#F8F5EC] border border-[#EAE9E3] text-[11px] font-bold text-[#253451]/80 flex items-center gap-2">
            <EyeOff className="w-4 h-4 text-[#EF956F] shrink-0" />
            <span>
              Konsekuensi GB dan Poin disembunyikan hingga Anda memilih tindakan dan menekan <strong>Confirm Decision</strong>.
            </span>
          </div>
        )}

        {/* Options List */}
        <div className="space-y-3 mb-5">
          <div className="text-xs font-extrabold uppercase tracking-wider text-[#253451]">
            Pilih Salah Satu Tindakan Penanganan:
          </div>

          {card.options.map(opt => {
            const isSelected = activeSelection === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                disabled={showConsequences}
                onClick={() => {
                  if (showConsequences) return;
                  setSelectedOption(opt.id);
                  setStatusMessage(null);
                }}
                className={`w-full text-left p-4 rounded-2xl border-2 transition flex items-center justify-between gap-4 ${
                  isSelected
                    ? 'bg-amber-50/70 border-[#F4CE70] shadow-soft-sm'
                    : 'bg-white border-[#EAE9E3] hover:border-slate-300'
                } ${showConsequences && !isSelected ? 'opacity-55 cursor-default' : ''} ${showConsequences ? 'cursor-default' : ''}`}
              >
                <div className="flex items-center gap-3.5">
                  <div className={`w-8 h-8 rounded-xl font-black text-xs flex items-center justify-center shrink-0 ${
                    isSelected
                      ? 'bg-[#253451] text-white'
                      : 'bg-[#F8F5EC] text-[#253451] border border-[#EAE9E3]'
                  }`}>
                    {opt.id}
                  </div>
                  <div className="text-xs font-bold text-[#253451] leading-snug">
                    {opt.text}
                  </div>
                </div>

                {/* Consequence badges ONLY for the confirmed choice */}
                {showConsequences && isSelected && (
                  <div className="flex items-center gap-2 shrink-0 font-mono text-xs font-bold">
                    {opt.costGB > 0 && (
                      <span className="text-[#EF956F] bg-orange-50 px-2.5 py-1 rounded-xl border border-orange-200">
                        -{opt.costGB} GB
                      </span>
                    )}
                    {opt.rewardGB > 0 && (
                      <span className="text-[#73B77A] bg-emerald-50 px-2.5 py-1 rounded-xl border border-emerald-200">
                        +{opt.rewardGB} GB
                      </span>
                    )}
                    {opt.pointChange !== 0 && (
                      <span className={`px-2.5 py-1 rounded-xl border ${
                        opt.pointChange > 0
                          ? 'text-[#73B77A] bg-emerald-50 border-emerald-200'
                          : 'text-[#EF4444] bg-red-50 border-red-200'
                      }`}>
                        {opt.pointChange > 0 ? `+${opt.pointChange}` : opt.pointChange} VP
                      </span>
                    )}
                  </div>
                )}
              </button>
            );
          })}

          {/* Option 4: Decline All Options */}
          <button
            type="button"
            disabled={showConsequences}
            onClick={() => {
              if (showConsequences) return;
              setSelectedOption('DECLINE');
              setStatusMessage(null);
            }}
            className={`w-full text-left p-4 rounded-2xl border-2 transition flex items-center justify-between gap-4 ${
              activeSelection === 'DECLINE'
                ? 'bg-red-50/70 border-red-400 shadow-soft-sm'
                : 'bg-white border-[#EAE9E3] hover:border-red-200'
            } ${showConsequences && activeSelection !== 'DECLINE' ? 'opacity-55 cursor-default' : ''} ${showConsequences ? 'cursor-default' : ''}`}
          >
            <div className="flex items-center gap-3.5">
              <div className={`w-8 h-8 rounded-xl font-black text-xs flex items-center justify-center shrink-0 ${
                activeSelection === 'DECLINE'
                  ? 'bg-red-600 text-white'
                  : 'bg-[#F8F5EC] text-[#253451]/60 border border-[#EAE9E3]'
              }`}>
                <Ban className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-black text-red-700">Tolak Semua Opsi / Abaikan Krisis</div>
                <div className="text-[11px] text-[#253451]/70 font-medium">{card.declineOption.text}</div>
              </div>
            </div>

            {/* Decline consequence badge ONLY when decline was the confirmed choice */}
            {showConsequences && activeSelection === 'DECLINE' && (
              <div className="shrink-0 font-mono text-xs font-bold flex items-center gap-2">
                {card.declineOption.costGB > 0 && (
                  <span className="text-[#EF956F] bg-orange-50 px-2.5 py-1 rounded-xl border border-orange-200">
                    -{card.declineOption.costGB} GB
                  </span>
                )}
                {card.declineOption.pointChange !== 0 && (
                  <span className="text-red-700 bg-red-50 px-2.5 py-1 rounded-xl border border-red-200">
                    {card.declineOption.pointChange} VP
                  </span>
                )}
              </div>
            )}
          </button>
        </div>

        {/* Revealed Consequence Summary (shown strictly AFTER confirmation) */}
        {showConsequences && activeOutcome && (
          <div className="p-4 rounded-2xl mb-4 bg-gradient-to-br from-[#F8F5EC] to-white border-2 border-[#253451]/20 space-y-3 animate-in fade-in duration-200">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-black uppercase tracking-wider text-[#253451] flex items-center gap-2">
                <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Hasil &amp; Konsekuensi Keputusan</span>
              </div>
              <span className="text-[10px] font-mono font-extrabold px-2 py-0.5 rounded-full bg-[#253451] text-[#F4CE70]">
                {activeOutcome.optionId === 'DECLINE' ? 'ABAIKAN KRISIS' : `OPSI ${activeOutcome.optionId}`}
              </span>
            </div>

            <div className="text-xs font-bold text-[#253451]">
              {activeOutcome.effectDescription || activeOutcome.choiceLabel}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="p-3 rounded-xl bg-white border border-[#EAE9E3] flex items-center justify-between">
                <span className="text-[11px] font-extrabold text-[#253451]/70 flex items-center gap-1.5">
                  <Coins className="w-3.5 h-3.5 text-[#EF956F]" />
                  <span>Perubahan GB</span>
                </span>
                <div className="text-right font-mono">
                  <div className={`text-xs font-black ${
                    activeOutcome.netGB < 0 ? 'text-[#EF956F]' : activeOutcome.netGB > 0 ? 'text-emerald-600' : 'text-[#253451]/60'
                  }`}>
                    {activeOutcome.netGB > 0 ? `+${activeOutcome.netGB}` : activeOutcome.netGB} GB
                  </div>
                  {confirmedResult && (
                    <div className="text-[10px] text-[#253451]/60 font-bold">
                      {confirmedResult.previousGB} GB → {confirmedResult.newGB} GB
                    </div>
                  )}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-white border border-[#EAE9E3] flex items-center justify-between">
                <span className="text-[11px] font-extrabold text-[#253451]/70 flex items-center gap-1.5">
                  <Award className="w-3.5 h-3.5 text-[#3B82F6]" />
                  <span>Perubahan Poin (VP)</span>
                </span>
                <div className="text-right font-mono">
                  <div className={`text-xs font-black ${
                    activeOutcome.pointChange < 0 ? 'text-red-600' : activeOutcome.pointChange > 0 ? 'text-emerald-600' : 'text-[#253451]/60'
                  }`}>
                    {activeOutcome.pointChange > 0 ? `+${activeOutcome.pointChange}` : activeOutcome.pointChange} VP
                  </div>
                  {confirmedResult && (
                    <div className="text-[10px] text-[#253451]/60 font-bold">
                      Kartu VP: {confirmedResult.previousVP} → {confirmedResult.newVP}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Status Message */}
        {statusMessage && (
          <div className={`p-3.5 rounded-2xl mb-4 text-xs font-bold flex items-center gap-2 border ${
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

        {/* Confirmation or Close Button */}
        {showConsequences ? (
          <button
            type="button"
            onClick={closeModal}
            className="w-full py-3.5 rounded-2xl bg-[#253451] hover:bg-[#1C273D] text-white font-extrabold text-sm uppercase tracking-wider shadow-soft-sm transition flex items-center justify-center gap-2 game-press"
          >
            <CheckCircle className="w-4 h-4 stroke-[2.5] text-[#F4CE70]" />
            <span>Selesai &amp; Tutup</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={handleResolve}
            disabled={!selectedOption || isAlreadyResolved}
            className="w-full py-3.5 rounded-2xl bg-[#EF4444] hover:bg-red-600 text-white font-extrabold text-sm uppercase tracking-wider shadow-soft-sm transition flex items-center justify-center gap-2 disabled:opacity-40 game-press"
          >
            <CheckCircle className="w-4 h-4 stroke-[2.5]" />
            <span>Confirm Decision</span>
          </button>
        )}
      </div>
    </div>
  );
};
