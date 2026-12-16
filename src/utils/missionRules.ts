import type {
  ActiveMission,
  EconomyConfig,
  MissionCard,
  Player,
  Territory,
  TerritoryCategory,
} from '../types/game';
import { computePlayerIncome } from './incomeFormat';

export type MissionRuleDefinition = Pick<
  MissionCard,
  | 'code'
  | 'title'
  | 'description'
  | 'conditionType'
  | 'targetCategory'
  | 'targetCount'
  | 'targetValue'
>;

export interface MissionEvaluationInput {
  mission: MissionRuleDefinition;
  player: Player;
  territories: Territory[];
  economyConfig: EconomyConfig;
  currentRound: number;
  activeMission?: Pick<ActiveMission, 'activatedAtRound'> | null;
}

export interface MissionEvaluationResult {
  conditionType: MissionRuleDefinition['conditionType'];
  requirementLabel: string;
  progressLabel: string;
  helperText: string;
  currentValue: number;
  targetValue: number;
  progressPercent: number;
  isSatisfied: boolean;
}

const CATEGORY_LABELS: Record<TerritoryCategory, string> = {
  politics: 'Politics',
  industry: 'Industry',
  education: 'Education',
  healthcare: 'Healthcare',
  agriculture: 'Agriculture',
  water: 'Water',
  tourism: 'Tourism',
  forest: 'Forest',
};

function toPositiveTarget(value: unknown, fallback: number): number {
  const numeric = Number(value);
  return Number.isFinite(numeric) && numeric > 0 ? numeric : fallback;
}

/**
 * Centralized Mission Card condition evaluator.
 *
 * Every mission card (default or custom/imported) is evaluated through this
 * single pure function so the modal, context validation, and economic cycle
 * all agree on whether a mission requirement is fulfilled.
 */
export function evaluateMissionCondition(input: MissionEvaluationInput): MissionEvaluationResult {
  const { mission, player, territories, economyConfig, currentRound, activeMission } = input;
  const ownedTerritories = territories.filter(t => t.ownerId === player.id);

  switch (mission.conditionType) {
    case 'own_category_count': {
      const target = toPositiveTarget(mission.targetCount, 1);
      const category = mission.targetCategory;
      const categoryLabel = category ? CATEGORY_LABELS[category] : 'wilayah';
      const current = category
        ? ownedTerritories.filter(t => t.category === category).length
        : 0;
      const isSatisfied = Boolean(category) && current >= target;

      return {
        conditionType: mission.conditionType,
        requirementLabel: category
          ? `Kuasai ${target} wilayah kategori ${categoryLabel}.`
          : `Kuasai ${target} wilayah sesuai kategori misi.`,
        progressLabel: `${current} / ${target} wilayah ${categoryLabel}`,
        helperText: isSatisfied
          ? 'Persyaratan wilayah sudah terpenuhi.'
          : `Klaim wilayah kategori ${categoryLabel} hingga mencapai ${target} wilayah.`,
        currentValue: current,
        targetValue: target,
        progressPercent: Math.min(100, Math.max(0, Math.round((current / target) * 100))),
        isSatisfied,
      };
    }

    case 'own_territory_count': {
      const target = toPositiveTarget(mission.targetCount ?? mission.targetValue, 1);
      const current = ownedTerritories.length;
      const isSatisfied = current >= target;

      return {
        conditionType: mission.conditionType,
        requirementLabel: `Kuasai total ${target} wilayah.`,
        progressLabel: `${current} / ${target} wilayah`,
        helperText: isSatisfied
          ? 'Jumlah wilayah yang dikuasai sudah memenuhi target.'
          : `Klaim wilayah tambahan hingga total kepemilikan mencapai ${target} wilayah.`,
        currentValue: current,
        targetValue: target,
        progressPercent: Math.min(100, Math.max(0, Math.round((current / target) * 100))),
        isSatisfied,
      };
    }

    case 'reach_income': {
      const target = toPositiveTarget(mission.targetValue ?? mission.targetCount, 1);
      const income = computePlayerIncome(player, territories, economyConfig);
      const current = income.totalIncome;
      const isSatisfied = current >= target;

      return {
        conditionType: mission.conditionType,
        requirementLabel: `Capai pendapatan minimal ${target} GB per siklus ekonomi.`,
        progressLabel: `${current} / ${target} GB per siklus`,
        helperText: isSatisfied
          ? 'Pendapatan siklus ekonomi sudah mencapai target misi.'
          : `Tingkatkan pendapatan wilayah/buff Opportunity hingga minimal ${target} GB per siklus.`,
        currentValue: current,
        targetValue: target,
        progressPercent: Math.min(100, Math.max(0, Math.round((current / target) * 100))),
        isSatisfied,
      };
    }

    case 'reach_gb': {
      const target = toPositiveTarget(mission.targetValue ?? mission.targetCount, 1);
      const current = player.budget;
      const isSatisfied = current >= target;

      return {
        conditionType: mission.conditionType,
        requirementLabel: `Miliki saldo Government Budget minimal ${target} GB.`,
        progressLabel: `${current} / ${target} GB`,
        helperText: isSatisfied
          ? 'Saldo GB sudah mencapai target misi.'
          : `Kumpulkan saldo hingga mencapai minimal ${target} GB.`,
        currentValue: current,
        targetValue: target,
        progressPercent: Math.min(100, Math.max(0, Math.round((current / target) * 100))),
        isSatisfied,
      };
    }

    case 'diverse_categories': {
      const target = toPositiveTarget(mission.targetCount ?? mission.targetValue, 1);
      const current = new Set(ownedTerritories.map(t => t.category)).size;
      const isSatisfied = current >= target;

      return {
        conditionType: mission.conditionType,
        requirementLabel: `Kuasai wilayah dari ${target} kategori berbeda.`,
        progressLabel: `${current} / ${target} kategori`,
        helperText: isSatisfied
          ? 'Keragaman kategori wilayah sudah memenuhi target.'
          : `Klaim wilayah dari kategori berbeda hingga mencapai ${target} kategori.`,
        currentValue: current,
        targetValue: target,
        progressPercent: Math.min(100, Math.max(0, Math.round((current / target) * 100))),
        isSatisfied,
      };
    }

    case 'custom': {
      // MIS-03 "Stabilitas Pemerintahan": keep at least one territory for two
      // full rounds after activation without losing all owned territory.
      const requiredTerritories = toPositiveTarget(mission.targetCount, 1);
      const requiredRounds = toPositiveTarget(mission.targetValue, 2);
      const ownedCount = ownedTerritories.length;
      const activatedAtRound = activeMission?.activatedAtRound;
      const elapsedRounds = typeof activatedAtRound === 'number'
        ? Math.max(0, currentRound - activatedAtRound)
        : 0;
      const hasEnoughTerritories = ownedCount >= requiredTerritories;
      const isSatisfied = Boolean(activeMission) && hasEnoughTerritories && elapsedRounds >= requiredRounds;
      const roundProgress = Math.min(elapsedRounds, requiredRounds);
      const displayCurrent = hasEnoughTerritories ? roundProgress : 0;
      const progressPercent = !activeMission
        ? 0
        : hasEnoughTerritories
          ? Math.min(100, Math.max(0, Math.round((roundProgress / requiredRounds) * 100)))
          : 0;

      return {
        conditionType: mission.conditionType,
        requirementLabel: `Pertahankan minimal ${requiredTerritories} wilayah selama ${requiredRounds} putaran sejak misi diaktifkan.`,
        progressLabel: hasEnoughTerritories
          ? `${roundProgress} / ${requiredRounds} putaran`
          : `0 / ${requiredRounds} putaran (${ownedCount} wilayah)`,
        helperText: !activeMission
          ? 'Aktifkan misi terlebih dahulu, lalu pertahankan wilayah selama dua putaran.'
          : isSatisfied
            ? 'Masa stabilitas dua putaran sudah terpenuhi.'
            : !hasEnoughTerritories
              ? 'Misi gagal terpenuhi selama wilayah kekuasaan tidak dipertahankan.'
              : `Pertahankan wilayah Anda selama ${requiredRounds - roundProgress} putaran lagi.`,
        currentValue: displayCurrent,
        targetValue: requiredRounds,
        progressPercent,
        isSatisfied,
      };
    }

    default: {
      return {
        conditionType: mission.conditionType,
        requirementLabel: mission.description,
        progressLabel: '0 / 1',
        helperText: 'Kondisi misi belum dapat diverifikasi otomatis.',
        currentValue: 0,
        targetValue: 1,
        progressPercent: 0,
        isSatisfied: false,
      };
    }
  }
}
