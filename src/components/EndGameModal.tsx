import React, { useEffect, useMemo, useState } from 'react';
import {
  Trophy,
  X,
  RotateCcw,
  Eye,
  AlertTriangle,
  ShieldAlert,
  Clock,
  Handshake,
  MapPin
} from 'lucide-react';
import { useGame } from '../context/GameContext';
import { getGameDurationModeInfo } from '../data/gameConfig';
import { PLAYER_COLOR_THEMES } from './PlayerLogo';
import { determineGameResult } from '../utils/winnerCalculation';

export const EndGameModal: React.FC = () => {
  const {
    activeModal,
    closeModal,
    players,
    territories,
    economyConfig,
    settings,
    resetGame
  } = useGame();

  const isTimeUp = activeModal === 'GAME_TIME_UP';
  const [view, setView] = useState<'confirm' | 'standings'>(isTimeUp ? 'standings' : 'confirm');

  useEffect(() => {
    if (activeModal === 'GAME_TIME_UP') {
      setView('standings');
    } else if (activeModal === 'END_GAME') {
      setView('confirm');
    }
  }, [activeModal]);

  const isModalOpen = activeModal === 'END_GAME' || activeModal === 'GAME_TIME_UP';
  const shouldComputeResult = isModalOpen && (isTimeUp || view === 'standings');

  // Single consistent winner calculation, only executed when final results view is active
  const gameResult = useMemo(() => {
    if (!shouldComputeResult) return null;
    return determineGameResult(players, territories, economyConfig);
  }, [shouldComputeResult, players, territories, economyConfig]);

  if (!isModalOpen) return null;

  const modeInfo = getGameDurationModeInfo(settings.gameDurationMinutes);

  const handleConfirmEndGame = () => {
    resetGame();
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#253451]/60 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-300">
      <div className="bg-white border-2 border-[#EAE9E3] rounded-3xl max-w-2xl w-full p-6 sm:p-8 shadow-2xl relative animate-in zoom-in-95 duration-200 max-h-[92vh] overflow-y-auto">
        <button
          onClick={closeModal}
          className="absolute top-5 right-5 text-[#253451]/40 hover:text-[#253451] p-2 rounded-xl hover:bg-[#F8F5EC] transition"
          aria-label="Close"
        >
          <X className="w-5 h-5" />
        </button>

        {view === 'confirm' && !isTimeUp ? (
          /* Step 1: Confirmation View with Explicit Warning */
          <div className="text-center space-y-4">
            <div className="w-16 h-16 mx-auto rounded-3xl bg-red-100 border-2 border-red-200 flex items-center justify-center text-red-600 shadow-sm animate-pulse">
              <AlertTriangle className="w-8 h-8 stroke-[2.5]" />
            </div>

            <span className="text-[10px] font-extrabold uppercase tracking-widest text-red-700 bg-red-50 border border-red-200 px-3 py-1 rounded-full inline-block">
              Konfirmasi Akhiri Permainan
            </span>

            <h2 className="text-2xl font-display font-black text-[#253451] uppercase tracking-wide">
              Apakah Anda Yakin Ingin Mengakhiri Pertandingan?
            </h2>

            <div className="p-4 bg-amber-50/80 border border-amber-200 rounded-2xl text-left text-xs text-[#253451] space-y-2">
              <div className="font-black text-amber-900 flex items-center gap-1.5 uppercase tracking-wide">
                <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Peringatan Penghapusan Data Sesi:</span>
              </div>
              <p className="text-amber-950/80 leading-relaxed font-medium">
                Mengakhiri pertandingan akan menghentikan timer ekonomi dan menghapus seluruh progres gameplay sesi ini secara permanen:
              </p>
              <ul className="list-disc pl-5 space-y-1 text-amber-900/90 font-mono text-[11px]">
                <li>Data pemain & warna pion yang sedang bertanding</li>
                <li>Saldo Government Budget (GB) dan Victory Points (VP)</li>
                <li>Status kepemilikan 40 wilayah di atas peta</li>
                <li>Status kartu Policy, Krisis, Misi, dan Peluang yang telah digunakan</li>
                <li>Seluruh riwayat transaksi & Game History sesi ini</li>
              </ul>
              <p className="text-[11px] text-emerald-800 font-bold bg-emerald-50 p-2 rounded-xl border border-emerald-200">
                ✓ Aset statis peta asli, logo wilayah, gambar kartu fisik, dan aturan default tetap tersimpan aman.
              </p>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <button
                type="button"
                onClick={closeModal}
                className="flex-1 py-3.5 rounded-2xl bg-[#F8F5EC] hover:bg-[#EAE9E3] text-[#253451] font-display font-bold text-xs uppercase tracking-wider border border-[#EAE9E3] transition flex items-center justify-center gap-2"
              >
                <span>Batal (Lanjutkan Main)</span>
              </button>

              <button
                type="button"
                onClick={() => setView('standings')}
                className="flex-1 py-3.5 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white font-display font-bold text-xs uppercase tracking-wider shadow-sm transition flex items-center justify-center gap-2"
              >
                <Trophy className="w-4 h-4" />
                <span>Lihat Skor Akhir Dahulu</span>
              </button>

              <button
                type="button"
                onClick={handleConfirmEndGame}
                className="flex-1 py-3.5 rounded-2xl bg-red-600 hover:bg-red-700 text-white font-display font-black text-xs uppercase tracking-wider shadow-md hover:shadow-lg transition flex items-center justify-center gap-2"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Konfirmasi Akhiri Game</span>
              </button>
            </div>
          </div>
        ) : gameResult ? (
          /* Step 2: Final Standings & Winner Announcement (3 distinct conditions) */
          <div className="text-center">
            {/* Condition-specific header icon */}
            <div className={`w-16 h-16 mx-auto rounded-3xl flex items-center justify-center shadow-lg border-2 mb-3 ${
              gameResult.condition === 'draw'
                ? 'bg-gradient-to-tr from-[#8BBDE2]/60 via-sky-200 to-indigo-100 border-[#8BBDE2] text-[#253451]'
                : gameResult.condition === 'territory_tiebreaker'
                  ? 'bg-gradient-to-tr from-emerald-300 via-teal-200 to-amber-200 border-emerald-300 text-[#253451]'
                  : isTimeUp
                    ? 'bg-red-100 border-red-200 text-red-600'
                    : 'bg-gradient-to-tr from-[#F4CE70] via-amber-300 to-yellow-200 border-amber-200 text-amber-900'
            }`}>
              {gameResult.condition === 'draw' ? (
                <Handshake className="w-8 h-8 stroke-[2.2]" />
              ) : isTimeUp ? (
                <Clock className="w-8 h-8 stroke-[2.5]" />
              ) : (
                <Trophy className="w-8 h-8 stroke-[2.5]" />
              )}
            </div>

            {/* Status badges */}
            <div className="flex flex-wrap items-center justify-center gap-2">
              <span className={`text-[10px] font-bold uppercase tracking-widest px-3 py-1 rounded-full inline-block border ${
                isTimeUp
                  ? 'text-red-700 bg-red-50 border-red-200'
                  : 'text-amber-700 bg-amber-50 border-amber-200/60'
              }`}>
                {isTimeUp ? 'Match Timer Habis — Pertandingan Selesai' : 'Hasil Akhir Permainan'}
              </span>
              <span className="text-[10px] font-extrabold uppercase tracking-wider px-3 py-1 rounded-full inline-block bg-[#F8F5EC] border border-[#EAE9E3] text-[#253451]">
                {modeInfo.label}
              </span>
            </div>

            {/* Condition A / B / C Announcement Banner */}
            {gameResult.condition === 'score' && gameResult.winners[0] && (() => {
              const winner = gameResult.winners[0];
              const theme = PLAYER_COLOR_THEMES[winner.player.color] || PLAYER_COLOR_THEMES.red;
              return (
                <div className="mt-3 p-4 rounded-2xl bg-gradient-to-r from-amber-50 via-yellow-50 to-amber-50 border-2 border-[#F4CE70] shadow-xs">
                  <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-[#F4CE70] text-[#253451] text-[10px] font-black uppercase tracking-widest mb-2">
                    <Trophy className="w-3 h-3" />
                    <span>WINNER</span>
                  </div>
                  <div className="flex items-center justify-center gap-2.5 flex-wrap">
                    <span
                      className="w-4 h-4 rounded-full ring-2 ring-white shadow-sm shrink-0"
                      style={{ backgroundColor: theme.dotColor }}
                    />
                    <h2 className="text-2xl font-display font-black text-[#253451] tracking-tight uppercase">
                      {winner.player.name}
                    </h2>
                    <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-white/90 border border-[#EAE9E3] text-[#253451]/80">
                      {theme.name}
                    </span>
                  </div>
                  <p className="text-xs text-[#253451]/75 max-w-md mx-auto mt-1.5 leading-relaxed font-medium">
                    Pemenang berdasarkan total skor tertinggi: <strong className="text-[#253451]">{winner.totalVP} VP</strong> ({winner.territoryCount} wilayah diklaim).
                  </p>
                </div>
              );
            })()}

            {gameResult.condition === 'territory_tiebreaker' && gameResult.winners[0] && (() => {
              const winner = gameResult.winners[0];
              const theme = PLAYER_COLOR_THEMES[winner.player.color] || PLAYER_COLOR_THEMES.red;
              return (
                <div className="mt-3 p-4 rounded-2xl bg-gradient-to-r from-emerald-50 via-teal-50 to-amber-50 border-2 border-emerald-300 shadow-xs">
                  <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-black uppercase tracking-widest mb-2">
                    <MapPin className="w-3 h-3" />
                    <span>WINNER — Tie-Breaker Jumlah Wilayah</span>
                  </div>
                  <div className="flex items-center justify-center gap-2.5 flex-wrap">
                    <span
                      className="w-4 h-4 rounded-full ring-2 ring-white shadow-sm shrink-0"
                      style={{ backgroundColor: theme.dotColor }}
                    />
                    <h2 className="text-2xl font-display font-black text-[#253451] tracking-tight uppercase">
                      {winner.player.name}
                    </h2>
                    <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-white/90 border border-[#EAE9E3] text-[#253451]/80">
                      {theme.name}
                    </span>
                  </div>
                  <p className="text-xs text-[#253451]/80 max-w-lg mx-auto mt-1.5 leading-relaxed font-medium">
                    Skor tertinggi sama (<strong className="text-[#253451]">{gameResult.highestScore} VP</strong>). Kemenangan ditentukan berdasarkan <strong className="text-emerald-800">jumlah wilayah terbanyak</strong>: <strong className="text-[#253451]">{winner.territoryCount} wilayah</strong>.
                  </p>
                </div>
              );
            })()}

            {gameResult.condition === 'draw' && (
              <div className="mt-3 p-4 rounded-2xl bg-gradient-to-r from-sky-50 via-indigo-50 to-sky-50 border-2 border-[#8BBDE2] shadow-xs">
                <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-[#253451] text-white text-[10px] font-black uppercase tracking-widest mb-2">
                  <Handshake className="w-3 h-3" />
                  <span>DRAW / SERI — Pemenang Bersama</span>
                </div>
                <div className="flex items-center justify-center gap-2 flex-wrap mt-1">
                  {gameResult.winners.map(w => {
                    const theme = PLAYER_COLOR_THEMES[w.player.color] || PLAYER_COLOR_THEMES.red;
                    return (
                      <div
                        key={w.player.id}
                        className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white border border-[#8BBDE2] shadow-xs"
                      >
                        <span
                          className="w-3.5 h-3.5 rounded-full ring-2 ring-white shadow-xs shrink-0"
                          style={{ backgroundColor: theme.dotColor }}
                        />
                        <span className="font-display font-black text-sm text-[#253451] uppercase">
                          {w.player.name}
                        </span>
                        <span className="text-[10px] font-bold text-[#253451]/60">
                          ({theme.name})
                        </span>
                      </div>
                    );
                  })}
                </div>
                <p className="text-xs text-[#253451]/80 max-w-lg mx-auto mt-2 leading-relaxed font-medium">
                  Seluruh pemain di atas meraih total skor akhir (<strong className="text-[#253451]">{gameResult.highestScore} VP</strong>) dan jumlah wilayah (<strong className="text-[#253451]">{gameResult.winningTerritoryCount} wilayah</strong>) yang sama, sehingga dinyatakan <strong className="text-[#253451]">SERI</strong> sebagai pemenang bersama.
                </p>
              </div>
            )}

            {isTimeUp && (
              <p className="text-[11px] text-[#253451]/60 max-w-md mx-auto mt-2 leading-relaxed">
                Waktu pertandingan telah mencapai 00:00 ({modeInfo.label}). Seluruh data sesi tetap tersimpan dan tidak dihapus otomatis.
              </p>
            )}

            {/* Tie-breaker rule legend */}
            <div className="mt-4 text-[10px] font-bold text-[#253451]/60 flex items-center justify-center gap-1.5 flex-wrap">
              <span>Urutan Penentuan:</span>
              <span className="px-2 py-0.5 rounded-full bg-[#F8F5EC] border border-[#EAE9E3] text-[#253451]">1. Total Skor</span>
              <span>→</span>
              <span className="px-2 py-0.5 rounded-full bg-[#F8F5EC] border border-[#EAE9E3] text-[#253451]">2. Jumlah Wilayah</span>
              <span>→</span>
              <span className="px-2 py-0.5 rounded-full bg-[#F8F5EC] border border-[#EAE9E3] text-[#253451]">3. Seri</span>
            </div>

            {/* Leaderboard Standings Table */}
            <div className="mt-3 mb-6 bg-white rounded-2xl border border-[#EAE9E3] overflow-x-auto shadow-xs">
              <div className="min-w-[490px]">
                <div className="grid grid-cols-12 gap-2 px-4 py-2.5 bg-[#F8F5EC] border-b border-[#EAE9E3] text-[10px] font-extrabold uppercase tracking-wider text-[#253451]/60 text-left">
                  <div className="col-span-1 text-center">Rank</div>
                  <div className="col-span-4">Pemain &amp; Warna</div>
                  <div className="col-span-2 text-center">Skor Akhir</div>
                  <div className="col-span-2 text-center">Wilayah</div>
                  <div className="col-span-3 text-right">Status</div>
                </div>

                <div className="divide-y divide-[#EAE9E3]">
                  {gameResult.standings.map(item => {
                    const theme = PLAYER_COLOR_THEMES[item.player.color] || PLAYER_COLOR_THEMES.red;
                    const rowBg =
                      item.status === 'winner'
                        ? 'bg-amber-50/80'
                        : item.status === 'draw'
                          ? 'bg-sky-50/80'
                          : 'hover:bg-[#F8F5EC]';

                    return (
                      <div
                        key={item.player.id}
                        className={`grid grid-cols-12 gap-2 px-4 py-3 items-center text-left text-xs transition ${rowBg}`}
                      >
                        <div className="col-span-1 text-center font-bold font-mono">
                          {item.status === 'draw' ? (
                            <span className="text-base" title="Seri di Peringkat 1">🤝</span>
                          ) : item.rank === 1 ? (
                            <span className="text-lg">🥇</span>
                          ) : item.rank === 2 ? (
                            <span className="text-lg">🥈</span>
                          ) : item.rank === 3 ? (
                            <span className="text-lg">🥉</span>
                          ) : (
                            <span className="text-[#253451]/45 font-bold">#{item.rank}</span>
                          )}
                        </div>

                        <div className="col-span-4 flex items-center gap-2.5 min-w-0">
                          <span
                            className="w-3.5 h-3.5 rounded-full ring-2 ring-white shadow-xs shrink-0"
                            style={{ backgroundColor: theme.dotColor }}
                          />
                          <div className="min-w-0">
                            <div className="truncate font-display font-bold text-[#253451]">
                              {item.player.name}
                            </div>
                            <div className="text-[10px] text-[#253451]/60 font-bold">
                              Warna: {theme.name}
                            </div>
                          </div>
                        </div>

                        <div className="col-span-2 text-center font-mono font-black text-sm text-[#253451]">
                          {item.totalVP} <span className="text-[10px] font-normal text-[#253451]/50">VP</span>
                        </div>

                        <div className="col-span-2 text-center font-mono font-bold text-[#253451]">
                          {item.territoryCount} <span className="text-[10px] font-normal text-[#253451]/50">area</span>
                        </div>

                        <div className="col-span-3 text-right">
                          {item.status === 'winner' ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F4CE70] text-[#253451] border border-amber-300 font-black text-[10px] uppercase tracking-wider">
                              <Trophy className="w-3 h-3" />
                              <span>WINNER</span>
                            </span>
                          ) : item.status === 'draw' ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#253451] text-white border border-[#253451] font-black text-[10px] uppercase tracking-wider">
                              <Handshake className="w-3 h-3" />
                              <span>DRAW / SERI</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-[#F8F5EC] text-[#253451]/60 border border-[#EAE9E3] font-bold text-[10px] uppercase tracking-wider">
                              KALAH
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={closeModal}
                className="flex-1 py-3 rounded-2xl bg-[#F8F5EC] hover:bg-[#EAE9E3] text-[#253451] font-display font-bold text-xs uppercase tracking-wider border border-[#EAE9E3] transition flex items-center justify-center gap-2"
              >
                <Eye className="w-4 h-4 text-[#253451]/60" />
                <span>{isTimeUp ? 'Tutup & Tinjau Peta' : 'Tinjau Peta Permainan'}</span>
              </button>

              <button
                type="button"
                onClick={handleConfirmEndGame}
                className={`flex-1 py-3 rounded-2xl text-white font-display font-black text-xs uppercase tracking-wider shadow-md hover:shadow-lg transition flex items-center justify-center gap-2 ${
                  isTimeUp
                    ? 'bg-slate-600 hover:bg-slate-700'
                    : 'bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-700 hover:to-rose-700'
                }`}
                title={isTimeUp ? 'Hanya jika Anda memang ingin menghapus sesi dan memulai ulang' : undefined}
              >
                <RotateCcw className="w-4 h-4 stroke-[2.5]" />
                <span>{isTimeUp ? 'Reset Manual (Hapus Sesi)' : 'Reset Sesi & Game Baru'}</span>
              </button>
            </div>

            {isTimeUp && (
              <p className="mt-3 text-[10px] font-bold text-[#253451]/50 uppercase tracking-wide">
                Notifikasi waktu habis tidak menghapus atau mereset permainan secara otomatis.
              </p>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
};
