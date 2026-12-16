import React, { useState, useEffect } from 'react';
import { 
  X, 
  QrCode, 
  Search, 
  CheckCircle, 
  AlertTriangle,
  ArrowRight
} from 'lucide-react';
import { useGame } from '../context/GameContext';
import { CrisisCard, MissionCard, OpportunityCard, PolicyCard } from '../types/game';
import { getCardAsset, EVENT_CARD_BACK, POLICY_CARD_BACK } from '../utils/cardAssets';

export const QuickCardEntryModal: React.FC = () => {
  const { 
    activeModal, 
    activeModalData,
    closeModal, 
    verifyCardCode, 
    players, 
    activePlayer,
    openModal
  } = useGame();

  const isEventOnlyMode = activeModalData?.mode === 'event';

  const [inputCode, setInputCode] = useState('');
  const [verificationResult, setVerificationResult] = useState<any>(null);
  const [statusMessage, setStatusMessage] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  const evaluateCode = (rawCode: string) => {
    const cleanCode = rawCode.trim().toUpperCase();
    const res = verifyCardCode(rawCode);
    if (res.type === 'not_found') {
      setVerificationResult(null);
      setStatusMessage({
        type: 'error',
        text: `Kode kartu "${cleanCode}" tidak ditemukan. Periksa ejaan atau kode pada kartu fisik Anda.`
      });
      return;
    }

    if (isEventOnlyMode && res.type === 'policy') {
      setVerificationResult(null);
      setStatusMessage({
        type: 'error',
        text: 'Event Card Center hanya untuk Crisis, Mission, dan Opportunity Card. Untuk Policy Card, pilih wilayah di peta lalu masukkan kodenya pada popup Claim Territory.'
      });
      return;
    }

    setVerificationResult(res);

    if (res.type === 'policy') {
      const pol = res.card as PolicyCard;
      if (pol.isUsed || pol.usedByPlayerId) {
        const usedBy = pol.usedByPlayerId ? players.find(p => p.id === pol.usedByPlayerId) : null;
        setStatusMessage({
          type: 'error',
          text: `Kode kartu Policy "${pol.code}" sudah tidak berlaku karena sudah digunakan${usedBy ? ` oleh ${usedBy.name}` : ''}.`
        });
      }
      return;
    }

    if (res.type === 'crisis') {
      const crisis = res.card as CrisisCard;
      if (crisis.isUsed && !crisis.isReusable) {
        setStatusMessage({
          type: 'error',
          text: `Kode kartu Crisis "${crisis.code}" sudah tidak berlaku karena sudah digunakan.`
        });
      }
      return;
    }

    if (res.type === 'mission') {
      const mission = res.card as MissionCard;
      if (mission.isUsed || mission.status !== 'available' || mission.assignedPlayerId) {
        const owner = mission.assignedPlayerId
          ? players.find(p => p.id === mission.assignedPlayerId)
          : null;
        setStatusMessage({
          type: 'error',
          text: `Kode kartu Mission "${mission.code}" sudah tidak berlaku karena sudah terpakai${owner ? ` oleh ${owner.name}` : ''}.`
        });
      }
      return;
    }

    if (res.type === 'opportunity') {
      const opp = res.card as OpportunityCard;
      if (opp.isUsed && !opp.isReusable) {
        setStatusMessage({
          type: 'error',
          text: `Kode kartu Opportunity "${opp.code}" sudah tidak berlaku karena sudah digunakan.`
        });
      }
    }
  };

  useEffect(() => {
    if (activeModal === 'QUICK_CARD_ENTRY') {
      const initialCode = typeof activeModalData?.cardCode === 'string' ? activeModalData.cardCode : '';
      setInputCode(initialCode);
      setStatusMessage(null);

      if (initialCode.trim()) {
        evaluateCode(initialCode);
      } else {
        setVerificationResult(null);
      }
    }
  }, [activeModal, activeModalData?.cardCode, activeModalData?.mode, activePlayer?.id]);

  if (activeModal !== 'QUICK_CARD_ENTRY') return null;

  const verifiedPolicyCard = verificationResult?.type === 'policy'
    ? (verificationResult.card as PolicyCard)
    : null;
  const isPolicyCardUsed = Boolean(
    verifiedPolicyCard && (verifiedPolicyCard.isUsed || verifiedPolicyCard.usedByPlayerId)
  );

  const verifiedEventCard = verificationResult && ['crisis', 'mission', 'opportunity'].includes(verificationResult.type)
    ? verificationResult.card as CrisisCard | MissionCard | OpportunityCard
    : null;
  const isEventCardUsed = Boolean(
    verifiedEventCard && (
      verificationResult.type === 'mission'
        ? ((verifiedEventCard as MissionCard).isUsed ||
           (verifiedEventCard as MissionCard).status !== 'available' ||
           Boolean((verifiedEventCard as MissionCard).assignedPlayerId))
        : (verifiedEventCard.isUsed && !verifiedEventCard.isReusable)
    )
  );

  const handleVerify = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setStatusMessage(null);
    if (!inputCode.trim()) {
      setStatusMessage({ type: 'error', text: 'Silakan masukkan kode kartu fisik.' });
      return;
    }
    evaluateCode(inputCode);
  };

  const handleOpenSpecificModal = () => {
    if (!verificationResult || !verifiedEventCard || isEventCardUsed) return;
    closeModal();
    if (verificationResult.type === 'crisis') {
      openModal('CRISIS_DETAIL', { card: verifiedEventCard, playerId: activePlayer?.id });
    } else if (verificationResult.type === 'mission') {
      openModal('MISSION_DETAIL', { card: verifiedEventCard, playerId: activePlayer?.id });
    } else if (verificationResult.type === 'opportunity') {
      openModal('OPPORTUNITY_DETAIL', { card: verifiedEventCard, playerId: activePlayer?.id });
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
                  <div className="flex items-center gap-2 mb-2 flex-wrap">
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
                    {(verificationResult.isUsed || isPolicyCardUsed || isEventCardUsed) && (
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

                {/* Player Info */}
                <div className="pt-3 border-t border-[#EAE9E3]">
                  {verificationResult.type === 'policy' ? (
                    <div className="space-y-2">
                      <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#253451]/70">
                        Status Kode Policy Card
                      </div>
                      <div className={`p-2.5 rounded-xl border text-xs font-bold ${
                        isPolicyCardUsed
                          ? 'bg-red-50 border-red-200 text-red-700'
                          : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      }`}>
                        {isPolicyCardUsed
                          ? 'Kode kartu sudah tidak berlaku karena telah digunakan.'
                          : 'Kode kartu valid dan belum digunakan.'}
                      </div>
                      {!isPolicyCardUsed && (
                        <div className="px-2.5 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-[10px] font-bold text-amber-900">
                          Untuk mengklaim wilayah, pilih wilayah di peta lalu masukkan kode kartu ini secara manual pada popup Claim Territory.
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#253451]/70">
                        Pemain Aktif yang Mendapatkan Efek Kartu:
                      </div>
                      <div className="p-2.5 rounded-xl bg-white border border-[#253451]/25 flex items-center justify-between text-xs font-bold text-[#253451]">
                        <div className="flex items-center gap-2">
                          <span className={`w-2.5 h-2.5 rounded-full ${
                            activePlayer?.color === 'red' ? 'bg-[#EF4444]' :
                            activePlayer?.color === 'blue' ? 'bg-[#3B82F6]' :
                            activePlayer?.color === 'green' ? 'bg-[#10B981]' : 'bg-[#F59E0B]'
                          }`} />
                          <span>{activePlayer?.name}</span>
                        </div>
                        <span className="font-mono text-[11px]">{activePlayer?.budget ?? 0} GB</span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Action Section Depending on Type */}
            {verifiedEventCard && (
              <div className="pt-3 border-t border-[#EAE9E3]">
                <button
                  type="button"
                  onClick={handleOpenSpecificModal}
                  disabled={isEventCardUsed}
                  className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#F4CE70] to-[#EF956F] hover:opacity-95 text-[#253451] font-black text-xs uppercase tracking-wider shadow-soft-sm transition flex items-center justify-center gap-2 game-press disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:opacity-40"
                >
                  <span>{isEventCardUsed ? 'Kartu Sudah Terpakai' : `Buka Dialog ${verificationResult.type.toUpperCase()}`}</span>
                  {!isEventCardUsed && <ArrowRight className="w-4 h-4 stroke-[2.5]" />}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
