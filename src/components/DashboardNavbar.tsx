import React, { useEffect, useRef, useState } from 'react';
import {
  Map,
  Dices,
  Users,
  Layers,
  History,
  QrCode,
  Clock,
  ChevronDown,
  Lock,
  LogOut
} from 'lucide-react';
import { useGame } from '../context/GameContext';
import { PlayerLogo } from './PlayerLogo';
import { BRAND_LOGO } from '../utils/brandAssets';
import { GAME_DURATION_MINUTES, getGameDurationModeInfo } from '../data/gameConfig';

interface NavItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'map-section', label: 'Peta', icon: Map },
  { id: 'dice-section', label: 'Dadu', icon: Dices },
  { id: 'timer-players-section', label: 'Pemain', icon: Users },
  { id: 'timer-section', label: 'Ekonomi', icon: Clock },
  { id: 'event-card-center', label: 'Kartu', icon: Layers },
  { id: 'history-section', label: 'Riwayat', icon: History },
];

const getPawnBadgeStyle = (color?: string) => {
  switch (color) {
    case 'red':
      return { bg: 'bg-red-500', border: 'border-red-300', lightBg: 'bg-red-50' };
    case 'blue':
      return { bg: 'bg-blue-500', border: 'border-blue-300', lightBg: 'bg-blue-50' };
    case 'green':
      return { bg: 'bg-emerald-500', border: 'border-emerald-300', lightBg: 'bg-emerald-50' };
    default:
      return { bg: 'bg-amber-500', border: 'border-amber-300', lightBg: 'bg-amber-50' };
  }
};

export const DashboardNavbar: React.FC = () => {
  const {
    settings,
    players,
    activePlayer,
    claimTurnPlayer,
    activePendingClaim,
    isTurnLocked,
    devicePlayerId,
    setActiveTurnPlayer,
    openModal,
    resetGame
  } = useGame();

  const [activeSectionId, setActiveSectionId] = useState<string>('map-section');
  const [showExitConfirmation, setShowExitConfirmation] = useState(false);

  const headerBarRef = useRef<HTMLDivElement>(null);
  const manualScrollLockUntilRef = useRef<number>(0);

  useEffect(() => {
    if (!showExitConfirmation) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setShowExitConfirmation(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showExitConfirmation]);

  // Scroll-spy to highlight the currently visible section without overriding manual clicks mid-scroll
  useEffect(() => {
    let rafId = 0;

    const updateActiveSection = () => {
      if (Date.now() < manualScrollLockUntilRef.current) return;

      const headerHeight = headerBarRef.current?.getBoundingClientRect().height ?? 72;
      const anchorLine = headerHeight + 36;

      let bestId = NAV_ITEMS[0].id;
      let bestDistance = Number.POSITIVE_INFINITY;

      for (const item of NAV_ITEMS) {
        const el = document.getElementById(item.id);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        // Prefer sections whose top has passed or is near the anchor line while still visible
        if (rect.bottom > headerHeight + 16) {
          const distance = Math.abs(rect.top - anchorLine);
          if (distance < bestDistance) {
            bestDistance = distance;
            bestId = item.id;
          }
        }
      }

      setActiveSectionId(bestId);
    };

    const onScroll = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(updateActiveSection);
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  const scrollToSection = (id: string) => {
    setActiveSectionId(id);
    manualScrollLockUntilRef.current = Date.now() + 750;

    const el = document.getElementById(id);
    if (!el) return;

    const headerHeight = headerBarRef.current?.getBoundingClientRect().height ?? 0;
    const targetTop = Math.max(0, el.getBoundingClientRect().top + window.scrollY - headerHeight - 12);
    window.scrollTo({ top: targetTop, behavior: 'smooth' });
  };

  const handleQuickCardEntry = () => {
    openModal('QUICK_CARD_ENTRY', {
      playerId: claimTurnPlayer?.id || activePlayer?.id,
      rollerId: claimTurnPlayer?.id || undefined,
      claimId: activePendingClaim?.id || undefined,
    });
  };

  const handleExitGame = () => {
    resetGame(true);
    setShowExitConfirmation(false);
  };

  const displayActivePlayer = activePlayer;
  const activeBadge = getPawnBadgeStyle(displayActivePlayer?.color);
  const canSwitchTurn = !isTurnLocked && (devicePlayerId === 'all' || devicePlayerId === displayActivePlayer?.id);
  const turnSwitchTooltip = isTurnLocked
    ? 'Giliran terkunci hingga proses Roll Dice dan Claim selesai'
    : !canSwitchTurn
      ? 'Hanya pemain aktif atau Meja Bersama yang dapat mengoper giliran'
      : 'Pilih langsung pemain yang aktif jika diperlukan';

  const gameDurationMinutes = settings.gameDurationMinutes || GAME_DURATION_MINUTES;
  const gameDurationModeInfo = getGameDurationModeInfo(gameDurationMinutes);
  const gameRemainingSeconds = Math.max(
    0,
    settings.gameTimerRemainingSeconds ?? gameDurationModeInfo.minutes * 60
  );
  const gameTimerMinutes = Math.floor(gameRemainingSeconds / 60);
  const gameTimerSeconds = gameRemainingSeconds % 60;
  const formattedGameTimer = `${String(gameTimerMinutes).padStart(2, '0')}:${String(gameTimerSeconds).padStart(2, '0')}`;
  const gameTimerRunning = settings.status === 'active' && Boolean(settings.gameTimerRunning);
  const gameTimerExpired = Boolean(settings.gameTimerExpired) || (settings.status !== 'setup' && gameRemainingSeconds <= 0);
  const gameTimerUrgent = gameTimerRunning && gameRemainingSeconds <= 300;

  const isEnded = settings.status === 'ended';

  const handleOpenResults = () => {
    if (!isEnded && !gameTimerExpired) return;
    openModal(settings.gameTimerExpired ? 'GAME_TIME_UP' : 'END_GAME', { reason: settings.gameTimerExpired ? 'time_up' : 'manual' });
  };

  const renderMatchTimer = (compact = false, desktopAdaptive = false) => (
    <button
      type="button"
      onClick={handleOpenResults}
      disabled={!isEnded && !gameTimerExpired}
      className={`flex items-center gap-1.5 rounded-xl border shadow-2xs shrink-0 whitespace-nowrap text-left transition ${
        isEnded || gameTimerExpired ? 'cursor-pointer hover:brightness-95' : 'cursor-default'
      } ${
        compact ? 'px-2 py-1' : 'px-2 xl:px-2.5 py-1'
      } ${
        gameTimerExpired
          ? 'bg-red-50 border-red-300 text-red-700'
          : gameTimerUrgent
            ? 'bg-amber-50 border-amber-300 text-amber-900'
            : 'bg-[#F8F5EC] border-[#EAE9E3] text-[#253451]'
      }`}
      title={
        isEnded || gameTimerExpired
          ? `${gameDurationModeInfo.label} — Waktu selesai. Klik untuk melihat hasil akhir.`
          : `${gameDurationModeInfo.label}. Timer berjalan otomatis dan tersinkronisasi.`
      }
    >
      <Clock className={`w-3.5 h-3.5 shrink-0 ${gameTimerUrgent ? 'animate-pulse' : ''}`} />
      <div className="leading-none">
        {!compact && (
          <span
            className={`text-[8px] font-extrabold uppercase tracking-wider opacity-60 ${
              desktopAdaptive ? 'hidden xl:block' : 'block'
            }`}
          >
            Match Timer
          </span>
        )}
        <span
          className={`block font-mono font-black ${
            compact
              ? 'text-[11px]'
              : desktopAdaptive
                ? 'text-[11px] xl:mt-0.5'
                : 'text-[11px] mt-0.5'
          } ${gameTimerUrgent ? 'animate-pulse' : ''}`}
        >
          {gameTimerExpired ? (
            compact ? (
              '00:00'
            ) : desktopAdaptive ? (
              <>
                <span className="xl:hidden">00:00</span>
                <span className="hidden xl:inline">00:00 • HABIS</span>
              </>
            ) : (
              '00:00 • HABIS'
            )
          ) : (
            formattedGameTimer
          )}
        </span>
      </div>
      <span
        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
          gameTimerExpired ? 'bg-red-500' : gameTimerRunning ? 'bg-emerald-500 animate-pulse' : 'bg-amber-400'
        }`}
      />
    </button>
  );

  const renderLiveBadge = () => (
    <span
      className={`inline-flex items-center gap-1 text-[8.5px] min-[376px]:text-[9.5px] font-mono font-extrabold uppercase px-1.5 py-0.5 rounded-full whitespace-nowrap shrink-0 border ${
        isEnded
          ? 'bg-red-50 text-red-700 border-red-200'
          : 'bg-[#73B77A]/15 text-[#2e6d34] border-[#73B77A]/30'
      }`}
    >
      <span
        className={`w-1.5 h-1.5 rounded-full ${
          isEnded ? 'bg-red-500' : 'bg-[#73B77A] animate-pulse'
        }`}
      />
      {isEnded ? 'Selesai' : 'Live'}
    </span>
  );

  return (
    <>
      <header className="sticky top-0 z-40 w-full">
        {/* Main Sticky Header Bar (measured for exact scroll offsets) */}
        <div
          ref={headerBarRef}
          className="w-full bg-white/95 backdrop-blur-md border-b border-[#E4E1D7] shadow-xs"
        >
          {/* ===============================================================
              MOBILE NAVBAR (< 768px) — Dedicated 3-Tier Touch-Friendly Layout
             =============================================================== */}
          <div className="md:hidden w-full">
            {/* Row 1: Logo + Title + LIVE + Quick Input + Optional Settings + Hamburger */}
            <div className="flex items-center justify-between gap-1.5 px-2.5 min-[376px]:px-3.5 py-1.5 border-b border-[#EAE9E3]/80">
              <div className="flex items-center gap-1.5 min-w-0 flex-1">
                <img
                  src={BRAND_LOGO}
                  alt="Political Territory"
                  className="h-7 w-auto rounded-lg shrink-0 shadow-2xs"
                  draggable={false}
                />
                <h1 className="font-display font-black text-[10px] min-[376px]:text-[11px] min-[430px]:text-xs leading-[1.05] min-[430px]:leading-tight text-[#253451] uppercase tracking-tight min-[430px]:whitespace-nowrap">
                  POLITICAL TERRITORY
                </h1>
                {renderLiveBadge()}
              </div>

              <div className="flex items-center gap-1 min-[376px]:gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowExitConfirmation(true)}
                  className="h-8 px-1.5 min-[376px]:px-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 text-[10px] min-[420px]:text-[11px] font-extrabold transition border border-red-200 flex items-center gap-1 whitespace-nowrap active:scale-95"
                  title="Keluar dari permainan"
                >
                  <LogOut className="w-3.5 h-3.5 shrink-0" />
                  <span>Exit Game</span>
                </button>
                <button
                  type="button"
                  onClick={handleQuickCardEntry}
                  className="h-8 px-2 min-[376px]:px-2.5 rounded-xl bg-[#253451] hover:bg-[#1C273D] text-[#F4CE70] text-[10px] min-[376px]:text-[11px] font-extrabold transition shadow-xs flex items-center gap-1 whitespace-nowrap active:scale-95"
                  title="Input cepat kode kartu fisik"
                >
                  <QrCode className="w-3.5 h-3.5 shrink-0" />
                  <span className="min-[420px]:hidden">Input</span>
                  <span className="hidden min-[420px]:inline">Input Kartu</span>
                </button>
              </div>
            </div>

            {/* Row 2: Match Timer + Round/Giliran + Active Player & Turn Switch */}
            <div className="flex items-center justify-between gap-1.5 px-2.5 min-[376px]:px-3.5 py-1.5 border-b border-[#EAE9E3]/80 bg-[#FAF8F2]/90">
              <div className="flex items-center gap-1.5 min-w-0 shrink-0">
                {renderMatchTimer(true)}
                <div className="flex items-center gap-1 px-2 py-1 rounded-xl bg-white border border-[#EAE9E3] text-[10px] font-mono font-extrabold text-[#253451]/80 whitespace-nowrap">
                  <span className="min-[410px]:hidden">R#{settings.currentRound} • G#{settings.currentTurn || 1}</span>
                  <span className="hidden min-[410px]:inline">Round #{settings.currentRound} • Giliran #{settings.currentTurn || 1}</span>
                </div>
              </div>

              {displayActivePlayer && (
                <div
                  className={`relative flex items-center gap-1.5 px-2 py-1 rounded-xl border ${activeBadge.border} ${activeBadge.lightBg} shadow-2xs min-w-0 max-w-[132px] min-[376px]:max-w-[170px]`}
                  title={turnSwitchTooltip}
                >
                  <div className="w-4 h-4 rounded-full overflow-hidden shrink-0 border border-black/10 bg-white">
                    <PlayerLogo player={displayActivePlayer} size="full" showBadge={false} />
                  </div>
                  <span className="font-display font-black text-[11px] text-[#253451] truncate">
                    {displayActivePlayer.name}
                  </span>
                  <span className={`w-1.5 h-1.5 rounded-full ${activeBadge.bg} shrink-0 animate-pulse`} />
                  {canSwitchTurn ? (
                    <ChevronDown className="w-3 h-3 text-[#253451]/70 shrink-0" />
                  ) : (
                    <Lock className="w-3 h-3 text-[#253451]/45 shrink-0" />
                  )}
                  <select
                    aria-label="Ganti giliran pemain aktif"
                    value={displayActivePlayer.id}
                    disabled={!canSwitchTurn}
                    onChange={e => setActiveTurnPlayer(e.target.value)}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
                  >
                    {players.map(p => (
                      <option key={p.id} value={p.id}>
                        Oper ke {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Row 3: Compact 6-Item Section Navigation */}
            <nav
              aria-label="Navigasi bagian dashboard mobile"
              className="px-2 min-[376px]:px-3.5 py-1 bg-white"
            >
              <div className="grid grid-cols-6 gap-0.5 min-[376px]:gap-1 bg-[#F8F5EC] border border-[#EAE9E3] rounded-xl p-0.5">
                {NAV_ITEMS.map(item => {
                  const Icon = item.icon;
                  const isActive = activeSectionId === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => scrollToSection(item.id)}
                      aria-current={isActive ? 'location' : undefined}
                      className={`min-h-[38px] flex flex-col items-center justify-center gap-0.5 rounded-lg px-0.5 py-1 transition-all active:scale-95 ${
                        isActive
                          ? 'bg-[#253451] text-white shadow-xs'
                          : 'text-[#253451]/75 hover:text-[#253451] hover:bg-white/80'
                      }`}
                    >
                      <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-[#F4CE70]' : ''}`} />
                      <span className="text-[9px] min-[376px]:text-[10px] font-extrabold leading-none tracking-tight truncate max-w-full">
                        {item.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </nav>
          </div>

          {/* ===============================================================
              TABLET (768–1023px: 2 Balanced Rows) & LAPTOP/DESKTOP (1024px+: 1 Row)
             =============================================================== */}
          <div className="hidden md:flex md:flex-wrap lg:flex-nowrap items-center justify-between max-w-[1600px] mx-auto w-full gap-x-2 lg:gap-x-2.5 xl:gap-x-3 2xl:gap-x-4 gap-y-1.5 px-3 lg:px-3.5 xl:px-4 2xl:px-6 py-2">
            {/* 1. Brand, LIVE Status & Round/Giliran */}
            <div className="flex items-center gap-2 lg:gap-1.5 xl:gap-2 min-w-0 shrink-0 lg:shrink lg:order-1">
              <img
                src={BRAND_LOGO}
                alt="Political Territory"
                className="h-7 lg:h-6 xl:h-7 2xl:h-8 w-auto rounded-xl shrink-0 shadow-2xs"
                draggable={false}
              />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <h1 className="font-display font-black text-[11.5px] lg:text-[11px] xl:text-[12px] 2xl:text-[13.5px] text-[#253451] uppercase tracking-tight 2xl:tracking-wide whitespace-nowrap lg:truncate">
                    POLITICAL TERRITORY
                  </h1>
                  {renderLiveBadge()}
                </div>
                <div className="flex items-center gap-1 text-[9.5px] lg:text-[9px] xl:text-[10px] font-mono font-bold text-[#253451]/60 whitespace-nowrap lg:truncate">
                  <span>Round #{settings.currentRound}</span>
                  <span>•</span>
                  <span>Giliran #{settings.currentTurn || 1}</span>
                </div>
              </div>
            </div>

            {/* 2. Navigation Links (Row 2 centered on 768–1023px, inline center on 1024px+) */}
            <nav
              aria-label="Navigasi bagian dashboard"
              className="flex items-center justify-center gap-0.5 bg-[#F8F5EC] border border-[#EAE9E3] rounded-xl p-0.5 shrink-0 md:order-4 md:w-full lg:w-auto lg:order-2"
            >
              {NAV_ITEMS.map(item => {
                const Icon = item.icon;
                const isActive = activeSectionId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => scrollToSection(item.id)}
                    aria-current={isActive ? 'location' : undefined}
                    className={`px-2 lg:px-1 xl:px-2 2xl:px-2.5 py-1.5 rounded-lg text-[11px] lg:text-[10px] xl:text-[11px] 2xl:text-[11.5px] font-extrabold transition-all flex items-center justify-center gap-1 lg:gap-0.5 xl:gap-1 whitespace-nowrap shrink-0 md:flex-1 lg:flex-initial ${
                      isActive
                        ? 'bg-[#253451] text-white shadow-xs'
                        : 'text-[#253451]/75 hover:text-[#253451] hover:bg-white'
                    }`}
                  >
                    <Icon className={`w-3.5 h-3.5 lg:w-3 lg:h-3 xl:w-3.5 xl:h-3.5 shrink-0 ${isActive ? 'text-[#F4CE70]' : ''}`} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>

            {/* 3. Right Cluster: Match Timer, Active Player Switcher & Game Controls */}
            <div className="flex items-center gap-1.5 lg:gap-1 xl:gap-2 2xl:gap-2.5 shrink-0 md:order-2 lg:order-3">
              {renderMatchTimer(false, true)}

              {displayActivePlayer && (
                <div
                  className={`relative flex items-center gap-1.5 lg:gap-1 xl:gap-1.5 px-2 lg:px-1.5 xl:px-2 py-1 rounded-xl border ${activeBadge.border} ${activeBadge.lightBg} shadow-2xs min-w-0 transition hover:border-[#253451]/40 focus-within:ring-2 focus-within:ring-[#253451]/25`}
                  title={turnSwitchTooltip}
                >
                  <div className="w-5 h-5 lg:w-4 lg:h-4 xl:w-5 xl:h-5 rounded-full overflow-hidden shrink-0 border border-black/10 bg-white">
                    <PlayerLogo player={displayActivePlayer} size="full" showBadge={false} />
                  </div>
                  <span className="font-display font-black text-[11px] lg:text-[10px] xl:text-[11px] 2xl:text-xs text-[#253451] whitespace-nowrap max-w-[76px] lg:max-w-[52px] xl:max-w-[88px] min-[1440px]:max-w-[116px] truncate">
                    {displayActivePlayer.name}
                  </span>
                  <span className={`w-2 h-2 lg:w-1.5 lg:h-1.5 xl:w-2 xl:h-2 rounded-full ${activeBadge.bg} shrink-0 animate-pulse`} />
                  {canSwitchTurn ? (
                    <ChevronDown className="w-3.5 h-3.5 lg:w-3 lg:h-3 xl:w-3.5 xl:h-3.5 text-[#253451]/70 shrink-0" />
                  ) : (
                    <Lock className="w-3 h-3 text-[#253451]/45 shrink-0" />
                  )}
                  <select
                    aria-label="Ganti giliran pemain aktif"
                    value={displayActivePlayer.id}
                    disabled={!canSwitchTurn}
                    onChange={e => setActiveTurnPlayer(e.target.value)}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
                    title={turnSwitchTooltip}
                  >
                    {players.map(p => (
                      <option key={p.id} value={p.id}>
                        Oper ke {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Game Action Controls */}
              <div className="flex items-center gap-1 lg:gap-1 xl:gap-1.5 2xl:gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowExitConfirmation(true)}
                  className="px-2 lg:px-1.5 xl:px-2.5 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 text-[10.5px] lg:text-[10px] xl:text-[11px] font-extrabold transition border border-red-200 flex items-center gap-1 whitespace-nowrap shrink-0 active:scale-95"
                  title="Keluar dari permainan"
                >
                  <LogOut className="w-3.5 h-3.5 shrink-0" />
                  <span>Exit Game</span>
                </button>
                <button
                  type="button"
                  onClick={handleQuickCardEntry}
                  className="px-2 lg:px-1.5 xl:px-2.5 py-1.5 rounded-xl bg-[#253451] hover:bg-[#1C273D] text-[#F4CE70] text-[10.5px] lg:text-[10px] xl:text-[11px] font-extrabold transition shadow-xs flex items-center gap-1 lg:gap-0.5 xl:gap-1 whitespace-nowrap shrink-0 active:scale-95"
                  title="Input cepat kode kartu fisik (Policy, Crisis, Opportunity, Mission)"
                >
                  <QrCode className="w-3.5 h-3.5 lg:w-3 lg:h-3 xl:w-3.5 xl:h-3.5 shrink-0" />
                  <span>Input Kartu</span>
                </button>
              </div>
            </div>
          </div>
        </div>

      </header>

      {showExitConfirmation && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-[#172238]/60 p-4 backdrop-blur-sm"
          role="presentation"
          onMouseDown={event => {
            if (event.target === event.currentTarget) setShowExitConfirmation(false);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="exit-game-title"
            className="w-full max-w-md rounded-3xl border border-[#EAE9E3] bg-white p-5 shadow-2xl sm:p-6"
          >
            <div className="mb-4 flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-red-200 bg-red-50 text-red-600">
                <LogOut className="h-5 w-5" />
              </div>
              <h2 id="exit-game-title" className="font-display text-lg font-black text-[#253451]">
                Exit Game
              </h2>
            </div>
            <p className="text-sm font-medium leading-relaxed text-[#253451]/75">
              Are you sure you want to leave this game?
            </p>
            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setShowExitConfirmation(false)}
                className="rounded-xl border border-[#EAE9E3] bg-[#F8F5EC] px-4 py-2.5 text-sm font-extrabold text-[#253451] transition hover:bg-[#EAE9E3]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleExitGame}
                className="flex items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-extrabold text-white transition hover:bg-red-700"
              >
                <LogOut className="h-4 w-4" />
                Exit Game
              </button>
            </div>
          </section>
        </div>
      )}
    </>
  );
};
