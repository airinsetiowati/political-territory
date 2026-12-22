import { EconomyConfig, Player, Territory } from '../types/game';

export type WinCondition = 'score' | 'territory_tiebreaker' | 'draw';
export type PlayerFinalStatus = 'winner' | 'draw' | 'lost';

export interface PlayerFinalStanding {
  player: Player;
  rank: number;
  territoryCount: number;
  territoryVP: number;
  bonusCardVP: number;
  totalVP: number;
  status: PlayerFinalStatus;
  statusLabel: 'WINNER' | 'DRAW / SERI' | 'KALAH';
}

export interface GameResult {
  standings: PlayerFinalStanding[];
  winners: PlayerFinalStanding[];
  condition: WinCondition;
  highestScore: number;
  winningTerritoryCount: number;
  isDraw: boolean;
  isTieBreakerUsed: boolean;
  summaryTitle: string;
  summaryDescription: string;
}

/**
 * Counts unique claimed territories owned by a specific player.
 * Unclaimed territories are excluded and each claimed territory counts once
 * regardless of development or bonus level.
 */
export function getClaimedTerritoriesForPlayer(
  playerId: string,
  territories: Territory[]
): Territory[] {
  const seenIds = new Set<string>();
  const owned: Territory[] = [];

  for (const territory of territories) {
    if (territory.ownerId === playerId && !seenIds.has(territory.id)) {
      seenIds.add(territory.id);
      owned.push(territory);
    }
  }

  return owned;
}

/**
 * Single source of truth for final score and winner determination.
 *
 * Tie-breaker priority:
 * 1. Highest total score (territory VP + development/bonuses + card VP).
 * 2. Highest number of claimed territories (each counted once).
 * 3. Shared Draw / Seri among all remaining tied leaders (no random pick,
 *    no turn-order pick, no GB tie-breaker).
 */
export function determineGameResult(
  players: Player[],
  territories: Territory[],
  economyConfig: EconomyConfig
): GameResult {
  if (players.length === 0) {
    return {
      standings: [],
      winners: [],
      condition: 'draw',
      highestScore: 0,
      winningTerritoryCount: 0,
      isDraw: false,
      isTieBreakerUsed: false,
      summaryTitle: 'Belum Ada Pemain',
      summaryDescription: 'Tidak ada data pemain untuk dihitung.',
    };
  }

  const baseEntries = players.map(player => {
    const ownedTerritories = getClaimedTerritoriesForPlayer(player.id, territories);
    const territoryVP = ownedTerritories.reduce((sum, territory) => {
      const cfg = economyConfig[territory.category];
      const bonusVP = (territory.activeBonuses || []).reduce(
        (bonusSum, bonus) => bonusSum + (bonus.pointBonus || 0),
        0
      );
      return sum + (cfg ? cfg.basePoints : territory.basePoints) + bonusVP;
    }, 0);

    // player.victoryPoints stores cumulative Mission, Opportunity, Crisis, and other card/manual VP adjustments
    const bonusCardVP = player.victoryPoints;
    const totalVP = territoryVP + bonusCardVP;

    return {
      player,
      territoryCount: ownedTerritories.length,
      territoryVP,
      bonusCardVP,
      totalVP,
    };
  });

  // Sort strictly by Priority 1 (totalVP desc), then Priority 2 (territoryCount desc).
  // Never break ties by turn order or GB balance.
  const sorted = [...baseEntries].sort(
    (a, b) => b.totalVP - a.totalVP || b.territoryCount - a.territoryCount
  );

  // Step 2: Find highest score
  const highestScore = sorted[0].totalVP;
  const topByScore = sorted.filter(entry => entry.totalVP === highestScore);

  // Step 3-6: Resolve winner / tie-breaker / draw
  let condition: WinCondition;
  let winnerIds: Set<string>;
  let winningTerritoryCount: number;

  if (topByScore.length === 1) {
    condition = 'score';
    winnerIds = new Set([topByScore[0].player.id]);
    winningTerritoryCount = topByScore[0].territoryCount;
  } else {
    winningTerritoryCount = Math.max(...topByScore.map(entry => entry.territoryCount));
    const topByTerritories = topByScore.filter(
      entry => entry.territoryCount === winningTerritoryCount
    );

    if (topByTerritories.length === 1) {
      condition = 'territory_tiebreaker';
      winnerIds = new Set([topByTerritories[0].player.id]);
    } else {
      condition = 'draw';
      winnerIds = new Set(topByTerritories.map(entry => entry.player.id));
    }
  }

  // Competition ranking (1, 1, 3) when both totalVP and territoryCount match
  const standings: PlayerFinalStanding[] = sorted.map((entry, index) => {
    let rank = index + 1;
    if (index > 0) {
      const prev = sorted[index - 1];
      if (
        prev.totalVP === entry.totalVP &&
        prev.territoryCount === entry.territoryCount
      ) {
        // Inherit previous entry's rank by scanning back to the first matching entry
        let firstMatch = index - 1;
        while (
          firstMatch > 0 &&
          sorted[firstMatch - 1].totalVP === entry.totalVP &&
          sorted[firstMatch - 1].territoryCount === entry.territoryCount
        ) {
          firstMatch--;
        }
        rank = firstMatch + 1;
      }
    }

    const isTop = winnerIds.has(entry.player.id);
    const status: PlayerFinalStatus = isTop
      ? condition === 'draw'
        ? 'draw'
        : 'winner'
      : 'lost';
    const statusLabel: PlayerFinalStanding['statusLabel'] =
      status === 'winner' ? 'WINNER' : status === 'draw' ? 'DRAW / SERI' : 'KALAH';

    return {
      ...entry,
      rank,
      status,
      statusLabel,
    };
  });

  const winners = standings.filter(s => winnerIds.has(s.player.id));
  const winnerNames = winners.map(w => w.player.name).join(' & ');
  const isDraw = condition === 'draw';
  const isTieBreakerUsed = condition === 'territory_tiebreaker';

  let summaryTitle: string;
  let summaryDescription: string;

  if (condition === 'score') {
    const soleWinner = winners[0];
    summaryTitle = `${soleWinner.player.name} — WINNER!`;
    summaryDescription = `${soleWinner.player.name} memenangkan pertandingan dengan total skor tertinggi sebesar ${highestScore} VP (${soleWinner.territoryCount} wilayah).`;
  } else if (condition === 'territory_tiebreaker') {
    const soleWinner = winners[0];
    summaryTitle = `${soleWinner.player.name} — WINNER!`;
    summaryDescription = `Total skor tertinggi sama (${highestScore} VP). Kemenangan ditentukan berdasarkan jumlah wilayah terbanyak: ${soleWinner.player.name} memiliki ${winningTerritoryCount} wilayah.`;
  } else {
    summaryTitle = 'DRAW / SERI';
    summaryDescription = `Hasil seri antara ${winnerNames} dengan total skor ${highestScore} VP dan ${winningTerritoryCount} wilayah yang sama.`;
  }

  return {
    standings,
    winners,
    condition,
    highestScore,
    winningTerritoryCount,
    isDraw,
    isTieBreakerUsed,
    summaryTitle,
    summaryDescription,
  };
}
