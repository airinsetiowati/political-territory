import React, { useEffect } from 'react';
import {
  Users,
  Play,
  Volume2,
  VolumeX,
  ShieldCheck,
  Check,
  CheckCircle2,
  Clock3,
  PencilLine,
} from 'lucide-react';
import { useGame } from '../context/GameContext';
import { PlayerColor } from '../types/game';
import { soundEffects } from '../services/audioService';
import { BrandLogo } from '../components/BrandLogo';
import {
  MAX_PLAYERS,
  MIN_PLAYERS,
  PLAYER_COLORS,
  clampPlayerCount,
  clampGameDurationMinutes,
  FAST_GAME_DURATION_MINUTES,
  SLOW_GAME_DURATION_MINUTES,
} from '../data/gameConfig';

interface SetupPageProps {
  onStartGame: () => void;
}

interface PawnColorDef {
  id: PlayerColor;
  label: string;
  dotColor: string;
  badgeBg: string;
  badgeBorder: string;
  badgeText: string;
  cardBorder: string;
}

const PAWN_COLORS: PawnColorDef[] = [
  {
    id: 'red',
    label: 'Pion Merah',
    dotColor: '#EF4444',
    badgeBg: 'bg-red-500/10',
    badgeBorder: 'border-red-400/40',
    badgeText: 'text-red-700',
    cardBorder: 'border-red-300/80',
  },
  {
    id: 'blue',
    label: 'Pion Biru',
    dotColor: '#3B82F6',
    badgeBg: 'bg-blue-500/10',
    badgeBorder: 'border-blue-400/40',
    badgeText: 'text-blue-700',
    cardBorder: 'border-blue-300/80',
  },
  {
    id: 'green',
    label: 'Pion Hijau',
    dotColor: '#10B981',
    badgeBg: 'bg-emerald-500/10',
    badgeBorder: 'border-emerald-400/40',
    badgeText: 'text-emerald-700',
    cardBorder: 'border-emerald-300/80',
  },
  {
    id: 'yellow',
    label: 'Pion Kuning',
    dotColor: '#F59E0B',
    badgeBg: 'bg-amber-500/10',
    badgeBorder: 'border-amber-400/40',
    badgeText: 'text-amber-700',
    cardBorder: 'border-amber-300/80',
  },
];

const PLAYER_COUNT_OPTIONS = [2, 3, 4] as const;

const DURATION_OPTIONS = [
  {
    minutes: FAST_GAME_DURATION_MINUTES as 45 | 60,
    title: 'Fast Game',
    subtitle: 'Mode cepat dan kompetitif',
    badge: '45:00',
  },
  {
    minutes: SLOW_GAME_DURATION_MINUTES as 45 | 60,
    title: 'Slow Game',
    subtitle: 'Mode lebih panjang dan strategis',
    badge: '60:00',
  },
] as const;

/** SVG Board Game Pawn Icon */
const PawnIcon: React.FC<{ color: PlayerColor; className?: string }> = ({
  color,
  className = 'w-4 h-4',
}) => {
  const colorDef = PAWN_COLORS.find(c => c.id === color) || PAWN_COLORS[0];
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      style={{ color: colorDef.dotColor }}
      aria-hidden="true"
    >
      <circle cx="12" cy="5.5" r="3.2" />
      <path d="M8.5 10.5C8.5 9.5 10 9 12 9s3.5.5 3.5 1.5c0 1.8-.8 3.5-1.5 5h-4c-.7-1.5-1.5-3.2-1.5-5z" />
      <path d="M6.5 19.5c0-1.2 1.5-2.5 5.5-2.5s5.5 1.3 5.5 2.5c0 .8-.8 1.5-1.8 1.5H8.3c-1 0-1.8-.7-1.8-1.5z" />
    </svg>
  );
};

export const SetupPage: React.FC<SetupPageProps> = ({ onStartGame }) => {
  const {
    players,
    setPlayerCount,
    updatePlayer,
    settings,
    updateGameSettings,
    startGame,
    toggleSound,
  } = useGame();

  const selectedCount = clampPlayerCount(players.length);
  const selectedDuration = clampGameDurationMinutes(settings.gameDurationMinutes);
  const [nameDrafts, setNameDrafts] = React.useState<Record<string, string>>({});

  useEffect(() => {
    if (players.length < MIN_PLAYERS || players.length > MAX_PLAYERS) {
      setPlayerCount(selectedCount);
    }
  }, [players.length, selectedCount, setPlayerCount]);

  useEffect(() => {
    // Keep setup preview in sync with allowed mode (45/60) only.
    if (settings.gameDurationMinutes !== selectedDuration) {
      updateGameSettings({ gameDurationMinutes: selectedDuration });
    }
  }, [settings.gameDurationMinutes, selectedDuration, updateGameSettings]);

  // Sync local drafts when player roster/count changes (count change/reset/load).
  useEffect(() => {
    const next: Record<string, string> = {};
    players.forEach((p, idx) => {
      next[p.id] = p.name ?? `Player ${idx + 1}`;
    });
    setNameDrafts(next);
  }, [players]);

  const isConfigurationValid =
    players.length >= MIN_PLAYERS &&
    players.length <= MAX_PLAYERS &&
    (selectedDuration === FAST_GAME_DURATION_MINUTES || selectedDuration === SLOW_GAME_DURATION_MINUTES);

  const handleSelectCount = (count: number) => {
    if (count === players.length) {
      soundEffects.playClick();
      return;
    }
    setPlayerCount(count);
  };

  const handleNameChange = (playerId: string, name: string) => {
    setNameDrafts(prev => ({ ...prev, [playerId]: name }));
  };

  const commitName = (playerId: string, fallbackIndex: number) => {
    const raw = nameDrafts[playerId] ?? '';
    const trimmed = raw.trim();
    const finalName = trimmed || `Player ${fallbackIndex + 1}`;
    setNameDrafts(prev => ({ ...prev, [playerId]: finalName }));
    const player = players.find(p => p.id === playerId);
    if (player && player.name !== finalName) {
      updatePlayer(playerId, { name: finalName });
    }
  };

  const handleSelectDuration = (minutes: 45 | 60) => {
    if (minutes === selectedDuration) {
      soundEffects.playClick();
      return;
    }
    soundEffects.playClick();
    updateGameSettings({ gameDurationMinutes: minutes });
  };

  const handleStart = () => {
    if (!isConfigurationValid) return;
    // Commit any in-progress name edits before starting.
    players.forEach((p, idx) => {
      const raw = nameDrafts[p.id] ?? p.name ?? '';
      const finalName = raw.trim() || `Player ${idx + 1}`;
      if (p.name !== finalName) {
        updatePlayer(p.id, { name: finalName });
      }
    });
    soundEffects.playClaim();
    startGame();
    onStartGame();
  };

  return (
    <div className="min-h-screen bg-[#F0ECE1] text-[#253451] font-sans antialiased selection:bg-[#F4CE70] selection:text-[#253451] pb-20">
      {/* =========================================================================
          SECTION A: HEADER
          ========================================================================= */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#EAE9E3] shadow-soft-sm px-4 sm:px-8 py-3">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <BrandLogo
              alt="Political Territory"
              className="h-10 w-auto rounded-xl shrink-0"
              draggable={false}
            />
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-display font-black text-sm sm:text-base tracking-wide text-[#253451] uppercase">
                  POLITICAL TERRITORY
                </span>
                <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-800 border border-amber-400/30 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                  GAME SETUP
                </span>
              </div>
              <p className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-[#253451]/60">
                BUILD, GOVERN, PROSPER
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <div className="hidden sm:flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F8F5EC] border border-[#EAE9E3] text-[11px] font-bold text-[#253451]/75">
              <span>Sesi Belum Dimulai</span>
            </div>

            <button
              type="button"
              onClick={toggleSound}
              className="p-2 rounded-xl bg-[#F8F5EC] hover:bg-[#EAE9E3] text-[#253451] border border-[#EAE9E3] transition shadow-2xs"
              title={settings.soundEnabled ? 'Matikan Suara Audio' : 'Aktifkan Suara Audio'}
              aria-label={settings.soundEnabled ? 'Matikan Suara Audio' : 'Aktifkan Suara Audio'}
            >
              {settings.soundEnabled ? (
                <Volume2 className="w-4 h-4 text-[#73B77A]" />
              ) : (
                <VolumeX className="w-4 h-4 text-[#253451]/40" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 space-y-5 sm:space-y-6 animate-in fade-in duration-300">
        {/* =========================================================================
            SECTION B: WELCOME BANNER
            ========================================================================= */}
        <section className="bg-white rounded-3xl p-5 sm:p-7 border border-[#EAE9E3] shadow-soft-sm relative overflow-hidden">
          <div className="absolute -right-8 -top-8 w-44 h-44 rounded-full bg-[#F4CE70]/10 blur-2xl pointer-events-none" />
          <div className="absolute right-12 bottom-0 w-32 h-32 rounded-full bg-[#EF956F]/10 blur-xl pointer-events-none" />

          <div className="relative z-10 max-w-2xl space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#F8F5EC] border border-[#EAE9E3] text-[11px] font-extrabold uppercase tracking-wider text-[#253451]">
              <ShieldCheck className="w-3.5 h-3.5 text-[#EF956F]" />
              <span>Game Setup</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-display font-black text-[#253451] tracking-tight">
              PREPARE YOUR TERRITORY
            </h1>
            <p className="text-xs sm:text-sm text-[#253451]/70 leading-relaxed font-medium">
              Atur jumlah pemain, nama, dan mode durasi sebelum pertandingan dimulai.
            </p>
          </div>
        </section>

        {/* 1. PLAYER COUNT */}
        <section className="bg-white rounded-3xl p-5 sm:p-7 border border-[#EAE9E3] shadow-soft-sm space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#EAE9E3] pb-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-2xl bg-[#EF956F]/15 border border-[#EF956F]/30 flex items-center justify-center text-[#EF956F]">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display font-black text-base sm:text-lg text-[#253451] tracking-tight">
                  1. Pilih Jumlah Pemain
                </h2>
                <p className="text-xs text-[#253451]/65 font-medium">
                  Tersedia untuk 2 hingga 4 pemain.
                </p>
              </div>
            </div>

            <span className="px-3 py-1 rounded-full bg-[#F8F5EC] border border-[#EAE9E3] text-xs font-extrabold text-[#253451] self-start sm:self-auto">
              {selectedCount} Pemain
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
            {PLAYER_COUNT_OPTIONS.map(count => {
              const isSelected = selectedCount === count;
              const colorsForOption = PLAYER_COLORS.slice(0, count);

              return (
                <button
                  key={count}
                  type="button"
                  onClick={() => handleSelectCount(count)}
                  aria-pressed={isSelected}
                  className={`relative rounded-2xl p-4 border-2 text-left transition-all duration-200 flex flex-col justify-between gap-3 cursor-pointer ${
                    isSelected
                      ? 'bg-[#253451] text-white border-[#253451] shadow-soft-md scale-[1.01]'
                      : 'bg-[#F8F5EC] text-[#253451] border-[#EAE9E3] hover:bg-white hover:border-[#253451]/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span
                        className={`text-[10px] font-extrabold uppercase tracking-wider block ${
                          isSelected ? 'text-[#F4CE70]' : 'text-[#253451]/55'
                        }`}
                      >
                        Mode
                      </span>
                      <div className="font-display font-black text-xl mt-0.5">
                        {count} Pemain
                      </div>
                    </div>

                    <div
                      className={`w-7 h-7 rounded-full flex items-center justify-center border ${
                        isSelected
                          ? 'bg-[#F4CE70] border-[#F4CE70] text-[#253451]'
                          : 'bg-white border-[#EAE9E3] text-transparent'
                      }`}
                    >
                      <Check className="w-4 h-4 stroke-[3]" />
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-current/10 flex-wrap">
                    {colorsForOption.map(color => {
                      const def = PAWN_COLORS.find(c => c.id === color)!;
                      return (
                        <span
                          key={color}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-extrabold border ${
                            isSelected
                              ? 'bg-white/10 border-white/20 text-white'
                              : 'bg-white border-[#EAE9E3] text-[#253451]'
                          }`}
                        >
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: def.dotColor }}
                          />
                          <span>{def.label.replace('Pion ', '')}</span>
                        </span>
                      );
                    })}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* 2. PLAYER NAMES */}
        <section className="bg-white rounded-3xl p-5 sm:p-7 border border-[#EAE9E3] shadow-soft-sm space-y-5">
          <div className="flex items-center gap-3 border-b border-[#EAE9E3] pb-4">
            <div className="w-9 h-9 rounded-2xl bg-[#5FA8D3]/15 border border-[#5FA8D3]/30 flex items-center justify-center text-[#3d86b0]">
              <PencilLine className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display font-black text-base sm:text-lg text-[#253451] tracking-tight">
                2. Atur Nama Pemain
              </h2>
              <p className="text-xs text-[#253451]/65 font-medium">
                Nama akan tampil di dashboard, giliran, riwayat, peta, dan notifikasi.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
            {players.map((player, idx) => {
              const colorDef = PAWN_COLORS.find(c => c.id === player.color) || PAWN_COLORS[0];
              return (
                <label
                  key={player.id}
                  className={`bg-[#F8F5EC] border ${colorDef.cardBorder} rounded-2xl p-3.5 sm:p-4 flex items-center gap-3 shadow-2xs`}
                >
                  <div className="w-10 h-10 rounded-xl bg-white border border-[#EAE9E3] flex items-center justify-center shrink-0">
                    <PawnIcon color={player.color} className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#253451]/55">
                        Pemain {idx + 1}
                      </span>
                      <span
                        className={`inline-block text-[10px] font-extrabold px-2 py-0.5 rounded-full border ${colorDef.badgeBg} ${colorDef.badgeBorder} ${colorDef.badgeText}`}
                      >
                        {colorDef.label}
                      </span>
                    </div>
                    <input
                      type="text"
                      value={nameDrafts[player.id] ?? player.name}
                      onChange={(e) => handleNameChange(player.id, e.target.value)}
                      onBlur={() => commitName(player.id, idx)}
                      maxLength={24}
                      placeholder={`Player ${idx + 1}`}
                      className="w-full px-3 py-2.5 rounded-xl border border-[#D9D6CC] bg-white text-sm font-bold text-[#253451] placeholder:text-[#253451]/35 focus:outline-none focus:ring-2 focus:ring-[#F4CE70]/60 focus:border-[#F4CE70]"
                      aria-label={`Nama pemain ${idx + 1}`}
                    />
                  </div>
                </label>
              );
            })}
          </div>
        </section>

        {/* 3. DURATION MODE */}
        <section className="bg-white rounded-3xl p-5 sm:p-7 border border-[#EAE9E3] shadow-soft-sm space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#EAE9E3] pb-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-2xl bg-[#73B77A]/15 border border-[#73B77A]/30 flex items-center justify-center text-[#4f9757]">
                <Clock3 className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display font-black text-base sm:text-lg text-[#253451] tracking-tight">
                  3. Pilih Durasi Permainan
                </h2>
                <p className="text-xs text-[#253451]/65 font-medium">
                  Pilih salah satu mode. Timer mulai saat Start Game ditekan.
                </p>
              </div>
            </div>
            <span className="px-3 py-1 rounded-full bg-[#F8F5EC] border border-[#EAE9E3] text-xs font-extrabold text-[#253451] self-start sm:self-auto">
              {selectedDuration === FAST_GAME_DURATION_MINUTES ? 'Fast 45:00' : 'Slow 60:00'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
            {DURATION_OPTIONS.map(option => {
              const isSelected = selectedDuration === option.minutes;
              return (
                <button
                  key={option.minutes}
                  type="button"
                  onClick={() => handleSelectDuration(option.minutes)}
                  aria-pressed={isSelected}
                  className={`relative rounded-2xl p-4 sm:p-5 border-2 text-left transition-all duration-200 cursor-pointer ${
                    isSelected
                      ? 'bg-[#253451] text-white border-[#253451] shadow-soft-md scale-[1.01]'
                      : 'bg-[#F8F5EC] text-[#253451] border-[#EAE9E3] hover:bg-white hover:border-[#253451]/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className={`text-[10px] font-extrabold uppercase tracking-wider ${isSelected ? 'text-[#F4CE70]' : 'text-[#253451]/55'}`}>
                        Durasi Mode
                      </div>
                      <div className="font-display font-black text-xl sm:text-2xl mt-0.5">{option.title}</div>
                      <p className={`text-xs mt-1 font-medium ${isSelected ? 'text-white/75' : 'text-[#253451]/65'}`}>
                        {option.subtitle}
                      </p>
                    </div>
                    <div
                      className={`w-7 h-7 rounded-full flex items-center justify-center border shrink-0 ${
                        isSelected
                          ? 'bg-[#F4CE70] border-[#F4CE70] text-[#253451]'
                          : 'bg-white border-[#EAE9E3] text-transparent'
                      }`}
                    >
                      <Check className="w-4 h-4 stroke-[3]" />
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-3">
                    <div className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border font-display font-black text-lg ${
                      isSelected ? 'bg-white/10 border-white/20 text-[#F4CE70]' : 'bg-white border-[#EAE9E3] text-[#253451]'
                    }`}>
                      <Clock3 className="w-4 h-4" />
                      <span>{option.badge}</span>
                    </div>
                    <span className={`text-[10px] font-extrabold uppercase tracking-wider ${isSelected ? 'text-white/70' : 'text-[#253451]/45'}`}>
                      {option.minutes} Menit
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* 4. START GAME */}
        <section className="bg-white rounded-3xl p-5 sm:p-7 border border-[#EAE9E3] shadow-soft-md text-center space-y-4">
          <div className="max-w-xl mx-auto space-y-1.5">
            <h3 className="font-display font-black text-xl sm:text-2xl text-[#253451] tracking-tight">
              Siap Memasuki Arena Politik?
            </h3>
            <p className="text-xs sm:text-sm text-[#253451]/70 leading-relaxed font-medium">
              {selectedCount} pemain • Mode {selectedDuration === FAST_GAME_DURATION_MINUTES ? 'Fast 45 menit' : 'Slow 60 menit'} • Ekonomi tiap 3 menit.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#73B77A]/15 border border-[#73B77A]/30 text-xs font-black text-[#2e6d34]">
              <CheckCircle2 className="w-4 h-4 text-[#73B77A]" />
              <span>{selectedCount} Pemain Siap</span>
            </div>
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#5FA8D3]/10 border border-[#5FA8D3]/25 text-xs font-black text-[#2f6f96]">
              <Clock3 className="w-4 h-4 text-[#5FA8D3]" />
              <span>{selectedDuration === FAST_GAME_DURATION_MINUTES ? 'Fast 45:00' : 'Slow 60:00'}</span>
            </div>
          </div>

          <div className="max-w-md mx-auto pt-1">
            <button
              type="button"
              onClick={handleStart}
              disabled={!isConfigurationValid}
              className={`w-full py-4 sm:py-5 px-8 rounded-2xl font-display font-black text-base sm:text-lg uppercase tracking-wider transition-all duration-200 flex items-center justify-center gap-3 shadow-soft-md game-press ${
                isConfigurationValid
                  ? 'bg-gradient-to-r from-[#F4CE70] via-[#EF956F] to-[#F4CE70] bg-[length:200%_auto] hover:bg-right text-[#253451] hover:scale-[1.01] active:scale-[0.98] cursor-pointer'
                  : 'bg-[#EAE9E3] text-[#253451]/30 cursor-not-allowed opacity-60'
              }`}
            >
              <Play className="w-5 h-5 fill-current shrink-0" />
              <span>START GAME</span>
            </button>
          </div>

          <p className="text-[11px] text-[#253451]/40 font-medium">
            GB awal 25 per pemain • Pendapatan ekonomi otomatis tiap 3 menit.
          </p>
        </section>
      </main>
    </div>
  );
};
