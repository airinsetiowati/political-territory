import React, { useMemo, useRef, useState } from 'react';
import {
  ShieldAlert,
  Sparkles,
  Target,
  Layers,
  QrCode,
  ClipboardList,
  Search,
  CheckCircle,
  AlertTriangle
} from 'lucide-react';
import { useGame } from '../context/GameContext';
import { PlayerLogo } from './PlayerLogo';
import {
  CrisisCard,
  MissionCard,
  OpportunityCard
} from '../types/game';

export type EventTab = 'crisis' | 'opportunity' | 'mission';

interface EventCardCenterProps {
  activeTab?: EventTab;
  onTabChange?: (tab: EventTab) => void;
}

export const EventCardCenter: React.FC<EventCardCenterProps> = () => {
  const {
    opportunityCards,
    missionCards,
    players,
    activePlayer,
    openModal,
    verifyCardCode
  } = useGame();

  const [inputCode, setInputCode] = useState('');
  const [statusMessage, setStatusMessage] = useState<{ type: 'error' | 'success'; text: string } | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Ongoing quests & stimulus across all players
  const activeMissions = useMemo(() => players.flatMap(player =>
    (player.activeMissions || [])
      .filter(mission => mission.status === 'active')
      .map(mission => ({ player, mission }))
  ), [players]);

  const activeOpportunities = useMemo(() => players.flatMap(player =>
    (player.activeOpportunities || []).map(opp => ({ player, opp }))
  ), [players]);

  const totalOngoingCount = activeMissions.length + activeOpportunities.length;

  const handleConfirmCode = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setStatusMessage(null);

    const rawCode = inputCode.trim().toUpperCase();
    if (!rawCode) {
      setStatusMessage({
        type: 'error',
        text: 'Masukkan kode kartu Event terlebih dahulu (contoh: CRS-01, MIS-01, OPP-01).'
      });
      inputRef.current?.focus();
      return;
    }

    const res = verifyCardCode(rawCode);

    if (res.type === 'not_found' || !res.card) {
      setStatusMessage({
        type: 'error',
        text: `Kode kartu "${rawCode}" tidak ditemukan. Periksa kembali ejaan kode pada kartu fisik Anda.`
      });
      return;
    }

    if (res.type === 'policy') {
      setStatusMessage({
        type: 'error',
        text: 'Kode tersebut adalah Policy Card. Gunakan alur klaim wilayah: pilih wilayah di peta, lalu masukkan kode Policy Card pada popup Claim Territory.'
      });
      return;
    }

    if (res.type === 'mission') {
      const mission = res.card as MissionCard;
      const latestMission = missionCards.find(m => m.id === mission.id || m.code === mission.code) || mission;

      if (latestMission.status === 'completed') {
        setStatusMessage({
          type: 'error',
          text: `Mission Card "${latestMission.code}" sudah diselesaikan dan tidak dapat digunakan lagi.`
        });
        return;
      }
      if (latestMission.isUsed || latestMission.status !== 'available' || latestMission.assignedPlayerId) {
        const owner = latestMission.assignedPlayerId
          ? players.find(p => p.id === latestMission.assignedPlayerId)
          : undefined;
        setStatusMessage({
          type: 'error',
          text: `Mission Card "${latestMission.code}" sudah terpakai${owner ? ` oleh ${owner.name}` : ''} dan tidak dapat diambil lagi.`
        });
        return;
      }

      openModal('MISSION_DETAIL', { card: latestMission, playerId: activePlayer?.id });
      setInputCode('');
      return;
    }

    if (res.type === 'crisis') {
      const crisis = res.card as CrisisCard;
      if (crisis.isUsed && !crisis.isReusable) {
        setStatusMessage({
          type: 'error',
          text: `Crisis Card "${crisis.code}" sudah pernah digunakan dan tidak dapat dipakai lagi.`
        });
        return;
      }

      openModal('CRISIS_DETAIL', { card: crisis, playerId: activePlayer?.id });
      setInputCode('');
      return;
    }

    if (res.type === 'opportunity') {
      const opp = res.card as OpportunityCard;
      const latestOpp = opportunityCards.find(o => o.id === opp.id || o.code === opp.code) || opp;

      if (latestOpp.isUsed && !latestOpp.isReusable) {
        setStatusMessage({
          type: 'error',
          text: `Opportunity Card "${latestOpp.code}" sudah pernah digunakan dan tidak dapat dipakai lagi.`
        });
        return;
      }

      const isRunningOnAnyPlayer = players.some(p =>
        (p.activeOpportunities || []).some(o => o.code === latestOpp.code || o.id.startsWith(`${latestOpp.id}-`))
      );
      if (isRunningOnAnyPlayer) {
        setStatusMessage({
          type: 'error',
          text: `Opportunity Card "${latestOpp.code}" sedang aktif pada pemain dan tidak dapat diaktifkan ulang.`
        });
        return;
      }

      openModal('OPPORTUNITY_DETAIL', { card: latestOpp, playerId: activePlayer?.id });
      setInputCode('');
      return;
    }
  };

  return (
    <section
      id="event-card-center"
      className="flex-1 bg-white rounded-3xl border border-[#EAE9E3] shadow-soft-sm p-3.5 sm:p-4 flex flex-col gap-2.5 min-w-0"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#EAE9E3]">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-xl bg-[#253451] text-[#F4CE70] flex items-center justify-center shrink-0">
            <Layers className="w-3.5 h-3.5" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display font-black text-xs sm:text-sm text-[#253451] uppercase tracking-wide truncate">
              EVENT CARD CENTER
            </h2>
            <p className="text-[10px] text-[#253451]/60 font-bold truncate">
              Masukkan kode kartu Crisis, Opportunity &amp; Mission
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <ShieldAlert className="w-3.5 h-3.5 text-red-500" />
          <Sparkles className="w-3.5 h-3.5 text-amber-500" />
          <Target className="w-3.5 h-3.5 text-emerald-600" />
        </div>
      </div>

      {/* Manual Event Code Input */}
      <div className="bg-[#F8F5EC] rounded-2xl border border-[#EAE9E3] p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className="text-[10px] font-display font-black text-[#253451] uppercase tracking-wide flex items-center gap-1.5">
            <QrCode className="w-3.5 h-3.5 text-[#EF956F]" />
            <span>Input Kode Kartu Event</span>
          </span>
          <span className="text-[10px] font-bold text-[#253451]/70">
            Pemain aktif:{' '}
            <span className="font-black text-[#253451]">{activePlayer?.name || '-'}</span>
          </span>
        </div>

        <form onSubmit={handleConfirmCode} className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1 min-w-0">
            <input
              ref={inputRef}
              type="text"
              value={inputCode}
              onChange={e => {
                setInputCode(e.target.value);
                setStatusMessage(null);
              }}
              placeholder="Contoh: CRS-01, MIS-01, OPP-01"
              className="w-full bg-white border border-[#EAE9E3] focus:border-[#253451] rounded-xl px-3 py-2 pl-8 text-xs font-mono font-bold tracking-wider text-[#253451] placeholder-[#253451]/35 uppercase outline-none transition"
              autoComplete="off"
              spellCheck={false}
            />
            <Search className="w-3.5 h-3.5 text-[#253451]/40 absolute left-2.5 top-2.5" />
          </div>

          <button
            type="submit"
            className="px-3.5 py-2 rounded-xl bg-[#253451] hover:bg-[#1C273D] text-[#F4CE70] text-[11px] font-extrabold uppercase tracking-wider transition shadow-2xs flex items-center justify-center gap-1.5 shrink-0 game-press"
          >
            <CheckCircle className="w-3.5 h-3.5" />
            <span>Konfirmasi Kode</span>
          </button>
        </form>

        <p className="text-[10px] text-[#253451]/60 font-medium leading-snug">
          Kode akan divalidasi lalu ditampilkan dalam dialog kartu. Kartu baru ditandai terpakai setelah aksi di dalam dialog berhasil dikonfirmasi.
        </p>

        {statusMessage && (
          <div className={`p-2.5 rounded-xl text-[11px] font-bold flex items-start gap-2 border ${
            statusMessage.type === 'error'
              ? 'bg-red-50 border-red-200 text-red-700'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}>
            {statusMessage.type === 'error' ? (
              <AlertTriangle className="w-4 h-4 shrink-0 text-red-500 mt-0.5" />
            ) : (
              <CheckCircle className="w-4 h-4 shrink-0 text-emerald-600 mt-0.5" />
            )}
            <span>{statusMessage.text}</span>
          </div>
        )}
      </div>

      {/* Ongoing Quests & Stimulus Strip (non-scrollable) */}
      {totalOngoingCount > 0 && (
        <div className="bg-[#F8F5EC] rounded-2xl border border-[#EAE9E3] p-2 space-y-1.5">
          <div className="flex items-center justify-between px-0.5">
            <span className="text-[10px] font-display font-black text-[#253451] uppercase tracking-wide flex items-center gap-1">
              <ClipboardList className="w-3 h-3 text-emerald-600" />
              <span>Quest &amp; Stimulus Aktif ({totalOngoingCount})</span>
            </span>
            <span className="text-[9px] font-bold text-[#253451]/55">Klik untuk kelola</span>
          </div>

          <div className="flex flex-col gap-1.5">
            {activeMissions.map(({ player, mission }) => {
              const fullMission = missionCards.find(m => m.id === mission.id);
              return (
                <button
                  key={`ecc-mis-${player.id}-${mission.id}`}
                  type="button"
                  onClick={() => openModal('MISSION_DETAIL', { card: fullMission || mission, playerId: player.id })}
                  className="w-full text-left bg-white hover:bg-emerald-50/70 border border-emerald-200 rounded-xl px-2 py-1 transition flex items-center justify-between gap-1.5"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <div className="w-4 h-4 rounded-full overflow-hidden shrink-0">
                      <PlayerLogo player={player} size="full" showBadge={false} />
                    </div>
                    <span className="font-mono text-[9px] font-black text-emerald-700 shrink-0">{mission.code}</span>
                    <span className="text-[10px] font-bold text-[#253451] truncate">{mission.title}</span>
                  </div>
                  <span className="font-mono text-[9px] font-black text-emerald-700 shrink-0">+{mission.rewardPoints} VP</span>
                </button>
              );
            })}

            {activeOpportunities.map(({ player, opp }) => {
              const fullOpp = opportunityCards.find(o => o.id === opp.id || o.code === opp.code);
              return (
                <button
                  key={`ecc-opp-${player.id}-${opp.id}`}
                  type="button"
                  onClick={() => openModal('OPPORTUNITY_DETAIL', { card: fullOpp || opp, playerId: player.id })}
                  className="w-full text-left bg-white hover:bg-amber-50/70 border border-amber-200 rounded-xl px-2 py-1 transition flex items-center justify-between gap-1.5"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <div className="w-4 h-4 rounded-full overflow-hidden shrink-0">
                      <PlayerLogo player={player} size="full" showBadge={false} />
                    </div>
                    <span className="font-mono text-[9px] font-black text-amber-700 shrink-0">{opp.code}</span>
                    <span className="text-[10px] font-bold text-[#253451] truncate">{opp.title}</span>
                  </div>
                  <span className="font-mono text-[9px] font-black text-amber-800 shrink-0">
                    {opp.recurringGB > 0 ? `+${opp.recurringGB} GB` : opp.isPermanent ? 'Perm' : `${opp.remainingCycles}cy`}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
};
