import React from 'react';
import { Player, Territory } from '../types/game';
import { CATEGORY_NAMES } from '../utils/categoryAssets';
import { CategoryLogo } from './CategoryLogo';
import { PlayerLogo, PLAYER_COLOR_THEMES } from './PlayerLogo';

interface TerritoryClaimMarkerProps {
  territory: Territory;
  owner: Player | null;
  isHovered: boolean;
  isEditing?: boolean;
  isEditMode?: boolean;
  showLabel?: boolean;
  selectionState?: 'eligible' | 'ineligible' | null;
  markerWidthPercent?: number;
  intervalLabel?: string;
  effectiveIncome?: number;
  effectivePoints?: number;
  onClick: (e: React.MouseEvent) => void;
  onMouseDown?: (e: React.MouseEvent) => void;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
}

/**
 * Territory marker strictly centered at (territory.x * 100%, territory.y * 100%)
 * relative to the rendered map image bounds. Unclaimed territories let the
 * full-color map icon show through. Claimed territories render a centered
 * grayscale category logo inside a single player-colored ownership ring, with
 * the player pawn icon centered geometrically inside the marker.
 */
export const TerritoryClaimMarker: React.FC<TerritoryClaimMarkerProps> = ({
  territory,
  owner,
  isHovered,
  isEditing = false,
  isEditMode = false,
  showLabel = false,
  selectionState = null,
  markerWidthPercent = 4.6,
  onClick,
  onMouseDown,
  onMouseEnter,
  onMouseLeave,
}) => {
  const ownerTheme = owner ? (PLAYER_COLOR_THEMES[owner.color] || PLAYER_COLOR_THEMES.red) : null;
  const customAvatar = owner?.customLogo || owner?.avatar;
  // Slightly lower brightness / higher contrast on bright yellow Education logo
  // so its white symbol stays clearly legible when converted to grayscale.
  const claimedLogoFilterClass =
    territory.category === 'education'
      ? 'grayscale brightness-[0.78] contrast-[1.35]'
      : 'grayscale brightness-[0.90] contrast-[1.10]';

  return (
    <div
      onMouseDown={onMouseDown}
      onClick={onClick}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      className={`absolute territory-marker pointer-events-auto -translate-x-1/2 -translate-y-1/2 aspect-square ${
        selectionState === 'ineligible' ? 'cursor-not-allowed opacity-35' : 'cursor-pointer'
      } ${
        isEditing || isHovered || selectionState === 'eligible' ? 'z-40' : owner ? 'z-30' : 'z-20'
      }`}
      style={{
        left: `${territory.x * 100}%`,
        top: `${territory.y * 100}%`,
        width: `${markerWidthPercent}%`,
      }}
      title={`${territory.name} • ${CATEGORY_NAMES[territory.category]}${owner ? ` [${owner.name}]` : ' [Belum Dikuasai]'}`}
    >
      <div
        className={`w-full h-full transition-transform duration-150 ${
          isEditing ? 'scale-125' : isHovered ? 'scale-110' : ''
        }`}
      >
        {owner && ownerTheme ? (
          <div
            data-territory-id={territory.id}
            data-category={territory.category}
            data-owner-id={owner.id}
            data-claimed="true"
            className={`w-full h-full relative rounded-full border-2 flex items-center justify-center transition-all duration-150 ${
              isEditMode ? 'cursor-move' : ''
            }`}
            style={{
              borderColor: ownerTheme.primary,
              boxShadow: isEditMode
                ? '0 0 0 3px rgba(244,206,112,0.85), 0 2px 6px rgba(0,0,0,0.3)'
                : '0 2px 6px rgba(0,0,0,0.32)',
            }}
          >
            {/* Centered grayscale category logo filling the ownership circle evenly */}
            <div className="w-full h-full rounded-full overflow-hidden flex items-center justify-center pointer-events-none bg-[#9CA3AF]">
              <CategoryLogo
                category={territory.category}
                size="full"
                imgClassName={claimedLogoFilterClass}
              />
            </div>

            {/* Player icon centered geometrically within the ownership circle */}
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div
                data-player-badge={owner.color}
                data-player-center="true"
                className="w-[48%] h-[48%] rounded-full flex items-center justify-center overflow-hidden shadow-[0_1px_4px_rgba(0,0,0,0.45)]"
                style={{ backgroundColor: ownerTheme.primary }}
              >
                {customAvatar ? (
                  <img
                    src={customAvatar}
                    alt={owner.name}
                    className="w-full h-full object-cover object-center rounded-full select-none pointer-events-none"
                    draggable={false}
                  />
                ) : (
                  <svg
                    viewBox="2 0 20 23.3"
                    className="w-[74%] h-[74%] block select-none pointer-events-none"
                    fill="white"
                    aria-hidden="true"
                  >
                    <circle cx="12" cy="5.5" r="3.2" />
                    <path d="M8.5 10.5C8.5 9.5 10 9 12 9s3.5.5 3.5 1.5c0 1.8-.8 3.5-1.5 5h-4c-.7-1.5-1.5-3.2-1.5-5z" />
                    <path d="M6 19.5c0-1.2 1.5-2.2 6-2.2s6 1 6 2.2c0 .8-.8 1.5-1.8 1.5H7.8c-1 0-1.8-.7-1.8-1.5z" />
                  </svg>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div
            data-territory-id={territory.id}
            data-category={territory.category}
            data-claimed="false"
            className={`w-full h-full rounded-full transition-all duration-150 ${
              isEditMode
                ? 'cursor-move ring-2 ring-[#F4CE70] bg-[#F4CE70]/20'
                : selectionState === 'eligible'
                  ? 'ring-[3px] ring-[#F4CE70] bg-[#F4CE70]/30 shadow-[0_0_14px_rgba(244,206,112,0.9)] animate-pulse hover:scale-110'
                  : selectionState === 'ineligible'
                    ? 'bg-slate-400/10'
                    : 'hover:ring-2 hover:ring-amber-400 hover:bg-amber-400/15 active:scale-95'
            }`}
          />
        )}
      </div>

      {/* Hover Tooltip */}
      {isHovered && !isEditMode && (
        <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-3 py-1.5 rounded-xl bg-[#253451] text-white shadow-xl pointer-events-none z-50 whitespace-nowrap animate-in fade-in zoom-in-95 duration-150 flex flex-col items-center">
          <div className="flex items-center gap-1.5 text-xs font-black">
            {owner ? (
              <div className="w-3.5 h-3.5 rounded-full shrink-0 overflow-hidden">
                <PlayerLogo player={owner} size="full" showBadge={false} />
              </div>
            ) : (
              <div className="w-3.5 h-3.5 rounded-full shrink-0 overflow-hidden">
                <CategoryLogo category={territory.category} size="full" />
              </div>
            )}
            <span>{territory.name}</span>
          </div>
          <div className="text-[10px] text-amber-300 font-mono mt-0.5">
            {owner ? `OWNED / Sudah Dikuasai — ${owner.name}` : 'AVAILABLE / Belum Dikuasai'}
          </div>
          <div className="w-2 h-2 bg-[#253451] rotate-45 absolute -bottom-1 left-1/2 -translate-x-1/2" />
        </div>
      )}

      {/* Optional Territory Name Label */}
      {showLabel && !isHovered && (
        <div className="absolute top-full left-1/2 -translate-x-1/2 mt-1 px-1.5 py-0.5 rounded-md bg-white/95 border border-[#EAE9E3] text-[9px] font-bold text-[#253451] whitespace-nowrap shadow-soft-sm pointer-events-none max-w-[95px] truncate z-20">
          {territory.name}
        </div>
      )}
    </div>
  );
};
