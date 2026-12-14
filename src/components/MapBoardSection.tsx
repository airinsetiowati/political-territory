import React, { useState, useRef, useEffect } from 'react';
import {
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Eye,
  EyeOff,
  X,
  AlertTriangle,
  MapPin
} from 'lucide-react';
import { useGame } from '../context/GameContext';
import { Territory } from '../types/game';
import { ORIGINAL_BOARD_MAP, CATEGORY_NAMES } from '../utils/categoryAssets';
import { TerritoryClaimMarker } from './TerritoryClaimMarker';
import {
  formatEconomicInterval,
  getTerritoryBaseIncome,
  getTerritoryBasePoints,
} from '../utils/incomeFormat';

export const MapBoardSection: React.FC = () => {
  const {
    territories,
    players,
    policyCards,
    settings,
    economyConfig,
    activePlayer,
    claimTurnPlayer,
    activePendingClaim,
    activePolicySelection,
    clearActivePolicySelection,
    diceState,
    openModal
  } = useGame();

  const intervalLabel = formatEconomicInterval(settings.economicIntervalSeconds);

  // Zoom state (map position is locked at center; pan/drag is disabled)
  const [zoom, setZoom] = useState(1);

  // Map Filter states
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedOwner, setSelectedOwner] = useState<string>('all');
  const [showLabels, setShowLabels] = useState(false);
  const [hoveredTerritoryId, setHoveredTerritoryId] = useState<string | null>(null);
  const [selectionAlert, setSelectionAlert] = useState<string | null>(null);

  const activePolicyCard = activePolicySelection
    ? policyCards.find(c => c.code.toUpperCase() === activePolicySelection.cardCode.toUpperCase()) || null
    : null;
  const isPolicySelectionValid = Boolean(
    activePolicyCard && !(activePolicyCard.isUsed && !activePolicyCard.isReusable)
  );
  const policySelectionPlayer = activePolicySelection?.playerId
    ? players.find(p => p.id === activePolicySelection.playerId) || activePlayer
    : activePlayer;

  useEffect(() => {
    if (activePolicySelection && !isPolicySelectionValid) {
      clearActivePolicySelection();
    }
    if (!activePolicySelection) {
      setSelectionAlert(null);
    }
  }, [activePolicySelection, isPolicySelectionValid]);

  const containerRef = useRef<HTMLDivElement>(null);

  // Zoom handlers (always anchored to map center)
  const handleZoomIn = () => setZoom(z => Math.min(3.5, Math.round((z + 0.25) * 100) / 100));
  const handleZoomOut = () => setZoom(z => Math.max(0.6, Math.round((z - 0.25) * 100) / 100));
  const handleResetView = () => {
    setZoom(1);
  };

  // Non-passive wheel listener so scrolling zooms around center without scrolling the page
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const zoomFactor = e.deltaY < 0 ? 0.15 : -0.15;
      setZoom(z => Math.max(0.6, Math.min(3.5, Math.round((z + zoomFactor) * 100) / 100)));
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  // Filtered territories (when Policy Card map selection is active, keep full board visible)
  const filteredTerritories = isPolicySelectionValid
    ? territories
    : territories.filter(t => {
        if (selectedCategory !== 'all' && t.category !== selectedCategory) return false;
        if (selectedOwner === 'unclaimed' && t.ownerId !== null) return false;
        if (selectedOwner === 'claimed' && t.ownerId === null) return false;
        if (selectedOwner !== 'all' && selectedOwner !== 'unclaimed' && selectedOwner !== 'claimed' && t.ownerId !== selectedOwner) {
          return false;
        }
        return true;
      });

  const eligibleTerritoryIds = new Set(
    isPolicySelectionValid && activePolicyCard
      ? territories
          .filter(
            t =>
              t.ownerId === null &&
              (activePolicyCard.isFreeChoice ||
                activePolicyCard.category === 'free_choice' ||
                t.category === activePolicyCard.category)
          )
          .map(t => t.id)
      : []
  );

  const claimedTotal = territories.filter(t => t.ownerId !== null).length;

  const categories: { id: string; label: string }[] = [
    { id: 'all', label: 'Semua Kategori (40)' },
    { id: 'politics', label: 'Politics (4)' },
    { id: 'industry', label: 'Industry (6)' },
    { id: 'education', label: 'Education (6)' },
    { id: 'healthcare', label: 'Healthcare (6)' },
    { id: 'agriculture', label: 'Agriculture (6)' },
    { id: 'water', label: 'Water (4)' },
    { id: 'tourism', label: 'Tourism (4)' },
    { id: 'forest', label: 'Forest (4)' },
  ];

  const mapSrc = (settings.boardMapImage && settings.boardMapImage.startsWith('data:'))
    ? settings.boardMapImage
    : ORIGINAL_BOARD_MAP;

  return (
    <section id="map-section" className="bg-white rounded-3xl border border-[#EAE9E3] shadow-soft-sm p-3.5 sm:p-4 flex flex-col gap-2.5">
      {/* Compact Header & Unified Filter + Zoom Toolbar */}
      <div className="flex flex-col gap-2 pb-2.5 border-b border-[#EAE9E3]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[#F8F5EC] border border-[#EAE9E3] flex items-center justify-center text-sm shadow-xs shrink-0">
              🗺️
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h3 className="font-display font-black text-sm text-[#253451] uppercase tracking-wide">
                  Peta Wilayah Resmi
                </h3>
                <span className="text-[10px] font-mono font-extrabold px-2 py-0.5 rounded-full bg-[#F8F5EC] border border-[#EAE9E3] text-[#253451]">
                  {filteredTerritories.length}/40 Area
                </span>
                <span className="text-[10px] font-mono font-bold text-[#2e6d34] bg-[#73B77A]/15 px-2 py-0.5 rounded-full border border-[#73B77A]/25 hidden sm:inline">
                  {claimedTotal} Dikuasai • {40 - claimedTotal} Bebas
                </span>
                {claimTurnPlayer && !diceState.isRolling && (
                  <span className="text-[10px] font-extrabold text-amber-900 bg-amber-100 px-2.5 py-0.5 rounded-full border border-amber-300">
                    🎲 Giliran Claim: {claimTurnPlayer.name} (Dadu: {activePendingClaim?.diceValue ?? diceState.currentValue ?? '-'})
                  </span>
                )}
              </div>
              <span className="text-[10px] text-[#253451]/60 font-bold block truncate">
                Klik marker wilayah di peta untuk klaim area &amp; cek kartu kompatibel
              </span>
            </div>
          </div>

          {/* Zoom Controls */}
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="font-mono text-[10px] font-bold text-[#253451]/60 hidden sm:inline">
              {Math.round(zoom * 100)}%
            </span>
            <div className="flex items-center bg-[#F8F5EC] border border-[#EAE9E3] rounded-xl p-0.5">
              <button
                type="button"
                onClick={handleZoomIn}
                title="Zoom In"
                className="p-1.5 rounded-lg text-[#253451] hover:bg-white transition"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleZoomOut}
                title="Zoom Out"
                className="p-1.5 rounded-lg text-[#253451] hover:bg-white transition"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleResetView}
                title="Reset View"
                className="p-1.5 rounded-lg text-[#253451] hover:bg-white transition border-l border-[#EAE9E3]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Filter Toolbar */}
        <div className="flex flex-wrap items-center gap-1.5">
          <select
            value={selectedCategory}
            onChange={e => setSelectedCategory(e.target.value)}
            className="bg-[#F8F5EC] border border-[#EAE9E3] rounded-xl px-2.5 py-1 text-[11px] font-bold text-[#253451] outline-none cursor-pointer"
          >
            {categories.map(c => (
              <option key={c.id} value={c.id}>{c.label}</option>
            ))}
          </select>

          <select
            value={selectedOwner}
            onChange={e => setSelectedOwner(e.target.value)}
            className="bg-[#F8F5EC] border border-[#EAE9E3] rounded-xl px-2.5 py-1 text-[11px] font-bold text-[#253451] outline-none cursor-pointer"
          >
            <option value="all">Semua Pemilik</option>
            <option value="unclaimed">Belum Dikuasai</option>
            <option value="claimed">Sudah Dikuasai</option>
            {players.map(p => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setShowLabels(!showLabels)}
            className={`px-2.5 py-1 rounded-xl border text-[11px] font-bold flex items-center gap-1 transition ${
              showLabels ? 'bg-[#253451] text-white border-[#253451]' : 'bg-[#F8F5EC] text-[#253451]/75 border-[#EAE9E3]'
            }`}
            title="Tampilkan nama wilayah di peta"
          >
            {showLabels ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
            <span>Nama Wilayah</span>
          </button>

          <span className="ml-auto text-[10px] font-bold text-[#253451]/45 hidden md:inline">
            Scroll atau tombol untuk zoom • Posisi peta terkunci
          </span>
        </div>
      </div>

      {/* Policy Card Map Selection Banner */}
      {isPolicySelectionValid && activePolicyCard && (
        <div className="p-3 rounded-2xl bg-amber-50 border-2 border-[#F4CE70] flex flex-wrap items-center justify-between gap-2 animate-in fade-in duration-200">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[#253451] text-[#F4CE70] flex items-center justify-center shrink-0">
              <MapPin className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="font-mono text-[11px] font-black px-2 py-0.5 rounded bg-[#253451] text-[#F4CE70]">
                  {activePolicyCard.code}
                </span>
                <span className="text-xs font-display font-black text-[#253451]">
                  {activePolicyCard.isFreeChoice || activePolicyCard.category === 'free_choice'
                    ? 'Free Territory (Pilih Kategori Mana Saja)'
                    : `Kategori: ${CATEGORY_NAMES[activePolicyCard.category]}`}
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white border border-amber-300 text-[#253451]">
                  Pemain: {policySelectionPlayer?.name}
                </span>
              </div>
              <p className="text-[11px] font-bold text-amber-900 mt-0.5">
                Pilih 1 wilayah kosong yang disorot pada peta ({eligibleTerritoryIds.size} tersedia) untuk menampilkan konfirmasi Claim.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              clearActivePolicySelection();
              setSelectionAlert(null);
            }}
            className="px-3 py-1.5 rounded-xl bg-white hover:bg-red-50 text-red-600 border border-red-200 text-[11px] font-extrabold flex items-center gap-1 transition shrink-0"
          >
            <X className="w-3.5 h-3.5" />
            <span>Batal</span>
          </button>
        </div>
      )}

      {selectionAlert && (
        <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-bold text-red-700 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-red-500" />
            <span>{selectionAlert}</span>
          </div>
          <button
            type="button"
            onClick={() => setSelectionAlert(null)}
            className="text-red-500 hover:text-red-700 p-0.5"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Proportional Board Canvas: locked at center, zoom-only without drag/pan */}
      <div
        ref={containerRef}
        onDragStart={(e) => e.preventDefault()}
        className="w-full bg-[#E5DFCD] rounded-2xl overflow-hidden relative flex items-center justify-center cursor-default p-1.5 select-none touch-pan-y"
      >
        <div
          className="w-full flex items-center justify-center transition-transform duration-75 select-none shrink-0"
          style={{
            transform: `scale(${zoom})`,
            transformOrigin: 'center center',
          }}
        >
          {/* 1:1 Image-locked Coordinate Frame: wrapper dimensions always equal the rendered map image */}
          <div className="relative inline-block max-w-full select-none shadow-[0_14px_34px_rgba(37,52,81,0.2)] rounded-xl overflow-visible ring-[3px] ring-white/95 bg-[#c8e6a2]">
            <img
              src={mapSrc}
              alt="Political Territory Original Board Game Map"
              className="block max-w-full max-h-[600px] w-auto h-auto rounded-xl select-none pointer-events-none"
              draggable={false}
              onError={(e) => {
                const target = e.currentTarget;
                if (!target.src.endsWith('/game-assets/map')) {
                  target.src = '/game-assets/map';
                }
              }}
            />

            {/* Interactive Territory Markers Overlay */}
            <div className="absolute inset-0 pointer-events-none">
              {filteredTerritories.map((t: Territory) => {
                const owner = t.ownerId ? players.find(p => p.id === t.ownerId) || null : null;
                const selectionState = isPolicySelectionValid
                  ? (eligibleTerritoryIds.has(t.id) ? 'eligible' : 'ineligible')
                  : null;
                return (
                  <TerritoryClaimMarker
                    key={t.id}
                    territory={t}
                    owner={owner}
                    isHovered={hoveredTerritoryId === t.id}
                    showLabel={showLabels}
                    selectionState={selectionState}
                    markerWidthPercent={4.6}
                    intervalLabel={intervalLabel}
                    effectiveIncome={getTerritoryBaseIncome(t, economyConfig)}
                    effectivePoints={getTerritoryBasePoints(t, economyConfig)}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (isPolicySelectionValid && activePolicyCard) {
                        if (!eligibleTerritoryIds.has(t.id)) {
                          if (t.ownerId) {
                            setSelectionAlert(
                              `Wilayah "${t.name}" sudah dikuasai oleh ${owner?.name || 'pemain lain'} dan tidak boleh dipilih.`
                            );
                          } else {
                            setSelectionAlert(
                              `Wilayah "${t.name}" (${CATEGORY_NAMES[t.category]}) tidak sesuai dengan kategori kartu ${activePolicyCard.code} (${activePolicyCard.category.toUpperCase()}).`
                            );
                          }
                          return;
                        }
                        setSelectionAlert(null);
                        openModal('TERRITORY_DETAIL', {
                          territoryId: t.id,
                          playerId: activePolicySelection?.playerId || claimTurnPlayer?.id || activePlayer?.id,
                          rollerId: activePolicySelection?.rollerId || claimTurnPlayer?.id || undefined,
                          claimId: activePolicySelection?.claimId || activePendingClaim?.id || undefined,
                          cardCode: activePolicyCard.code,
                          fromPolicySelection: true,
                        });
                        return;
                      }
                      openModal('TERRITORY_DETAIL', {
                        territoryId: t.id,
                        playerId: claimTurnPlayer?.id || activePlayer?.id,
                        rollerId: claimTurnPlayer?.id || undefined,
                        claimId: activePendingClaim?.id || undefined,
                      });
                    }}
                    onMouseEnter={() => setHoveredTerritoryId(t.id)}
                    onMouseLeave={() => setHoveredTerritoryId(null)}
                  />
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
