import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { 
  Player, 
  Territory, 
  PolicyCard, 
  CrisisCard, 
  MissionCard, 
  OpportunityCard, 
  GameLog, 
  GameSettings, 
  EconomyConfig,
  IncomeDistributionSummary,
  PlayerColor,
  TerritoryCategory,
  ActiveOpportunity,
  TerritoryBonus,
  DiceState,
  DiceRollLog,
  PendingClaim,
  ActivePolicySelection
} from '../types/game';
import { 
  DEFAULT_TERRITORIES, 
  DEFAULT_POLICY_CARDS, 
  DEFAULT_CRISIS_CARDS, 
  DEFAULT_MISSION_CARDS, 
  DEFAULT_OPPORTUNITY_CARDS, 
  DEFAULT_SETTINGS, 
  INITIAL_PLAYERS,
  DEFAULT_ECONOMY 
} from '../data/defaultGameData';
import { 
  getLocalState, 
  saveLocalState, 
  clearSessionState, 
  getImageFromDB, 
  saveImageToDB, 
  getAllImagesFromDB,
  gameSyncChannel,
  broadcastGameEvent
} from '../services/storageService';
import { soundEffects } from '../services/audioService';
import { validateStrategicInvestmentPrerequisite } from '../utils/opportunityRules';
import { computePlayerIncome, formatEconomicInterval } from '../utils/incomeFormat';
import { getCurrentTurnPendingClaim, resolveClaimForAction, rollDieValue } from '../utils/dice';

interface GameContextType {
  // State
  players: Player[];
  territories: Territory[];
  policyCards: PolicyCard[];
  crisisCards: CrisisCard[];
  missionCards: MissionCard[];
  opportunityCards: OpportunityCard[];
  logs: GameLog[];
  settings: GameSettings;
  economyConfig: EconomyConfig;
  latestIncomeSummary: IncomeDistributionSummary | null;
  activeModal: string | null;
  activeModalData: any;
  undoAvailable: boolean;

  // Actions
  setPlayers: (players: Player[]) => void;
  updatePlayer: (id: string, updates: Partial<Player>) => void;
  adjustPlayerBudget: (playerId: string, delta: number, reason: string) => void;
  adjustPlayerVP: (playerId: string, delta: number, reason: string) => void;
  addPlayer: (name: string, color: PlayerColor) => boolean;
  removePlayer: (id: string) => void;

  startGame: () => void;
  pauseGame: () => void;
  resumeGame: () => void;
  endGame: () => void;
  resetGame: () => void;

  // Economic Timer
  triggerEconomicRound: () => void;
  resetEconomicTimer: () => void;
  setEconomicInterval: (seconds: number) => void;
  closeIncomeSummary: () => void;

  // Territory & Claims
  claimTerritory: (playerId: string, territoryId: string, cardCode: string, rollerPlayerId?: string, claimId?: string) => { success: boolean; message: string };
  revokeTerritoryClaim: (territoryId: string, refundGB?: boolean) => { success: boolean; message: string };
  assignTerritoryOwner: (territoryId: string, newOwnerId: string | null) => void;
  updateTerritory: (territoryId: string, updates: Partial<Territory>) => void;
  addTerritoryMarker: (category: TerritoryCategory, x: number, y: number) => string;
  deleteTerritoryMarker: (territoryId: string) => void;

  // Events & Cards
  verifyCardCode: (code: string) => { 
    type: 'policy' | 'crisis' | 'mission' | 'opportunity' | 'not_found';
    card?: PolicyCard | CrisisCard | MissionCard | OpportunityCard;
    isUsed?: boolean;
  };
  resolveCrisis: (crisisId: string, playerId: string, optionId: 'A' | 'B' | 'C' | 'DECLINE') => { success: boolean; message: string };
  activateMission: (missionId: string, playerId: string) => { success: boolean; message: string };
  completeMission: (missionId: string, playerId: string) => { success: boolean; message: string };
  activateOpportunity: (opportunityId: string, playerId: string, targetTerritoryId?: string) => { success: boolean; message: string };

  // Admin CRUD & Config
  updatePolicyCard: (id: string, updates: Partial<PolicyCard>) => void;
  updateCrisisCard: (id: string, updates: Partial<CrisisCard>) => void;
  updateMissionCard: (id: string, updates: Partial<MissionCard>) => void;
  updateOpportunityCard: (id: string, updates: Partial<OpportunityCard>) => void;
  resetDeckCards: (deckType: 'policy' | 'crisis' | 'mission' | 'opportunity') => void;
  updateCardImage: (deckType: 'policy' | 'crisis' | 'mission' | 'opportunity', cardId: string, dataUrl: string) => Promise<void>;
  updateEconomyConfig: (updates: Partial<EconomyConfig>) => void;
  updateGameSettings: (updates: Partial<GameSettings>) => void;

  // Modals & UI
  openModal: (modalName: string, data?: any) => void;
  closeModal: () => void;
  undoLastAction: () => void;
  toggleSound: () => void;

  // Asset uploads
  setCustomMapImage: (dataUrl: string) => Promise<void>;
  setCustomCardBack: (type: 'policy' | 'event', dataUrl: string) => Promise<void>;

  // Policy Card Map Selection
  activePolicySelection: ActivePolicySelection | null;
  setActivePolicySelection: (selection: ActivePolicySelection | null) => void;
  clearActivePolicySelection: () => void;

  // Dice System & Turn Management
  activePlayer: Player;
  claimTurnPlayer: Player | null;
  pendingClaims: PendingClaim[];
  activePendingClaim: PendingClaim | null;
  isTurnLocked: boolean;
  devicePlayerId: string;
  setDevicePlayerId: (id: string) => void;
  diceState: DiceState;
  rollDice: (playerId?: string) => Promise<number>;
  nextTurn: () => void;
  setActiveTurnPlayer: (playerId: string) => void;
  skipPendingClaim: (claimId?: string) => void;
  exportGameState: () => string;
  importGameState: (jsonStr: string) => boolean;

  // Helper calculations
  calculatePlayerIncome: (player: Player) => { baseIncome: number; territoryBonusIncome: number; opportunityIncome: number; totalIncome: number };
  calculatePlayerVictoryPoints: (player: Player) => { territoryVP: number; opportunityVP: number; missionVP: number; totalVP: number };
}

const GameContext = createContext<GameContextType | undefined>(undefined);

export const GameProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Load initial persistent state
  const [players, setPlayersState] = useState<Player[]>(() => getLocalState('pt_players', INITIAL_PLAYERS));
  const [territories, setTerritoriesState] = useState<Territory[]>(() => {
    const stored = getLocalState<Territory[]>('pt_territories', DEFAULT_TERRITORIES);
    return stored.map(s => {
      const def = DEFAULT_TERRITORIES.find(d => d.id === s.id);
      return def ? { ...s, x: def.x, y: def.y } : s;
    });
  });
  const [policyCards, setPolicyCardsState] = useState<PolicyCard[]>(() => getLocalState('pt_policy_cards', DEFAULT_POLICY_CARDS));
  const [crisisCards, setCrisisCardsState] = useState<CrisisCard[]>(() => getLocalState('pt_crisis_cards', DEFAULT_CRISIS_CARDS));
  const [missionCards, setMissionCardsState] = useState<MissionCard[]>(() => getLocalState('pt_mission_cards', DEFAULT_MISSION_CARDS));
  const [opportunityCards, setOpportunityCardsState] = useState<OpportunityCard[]>(() => getLocalState('pt_opp_cards', DEFAULT_OPPORTUNITY_CARDS));
  const [logs, setLogsState] = useState<GameLog[]>(() => getLocalState('pt_logs', []));
  const [settings, setSettingsState] = useState<GameSettings>(() => ({
    ...DEFAULT_SETTINGS,
    ...getLocalState('pt_settings', DEFAULT_SETTINGS),
  }));
  const [economyConfig, setEconomyConfigState] = useState<EconomyConfig>(() => getLocalState('pt_economy', DEFAULT_ECONOMY));

  const DEFAULT_DICE_STATE: DiceState = {
    currentValue: null,
    isRolling: false,
    rollingPlayerId: null,
    lastRolledByPlayerId: null,
    lastRolledAtRound: null,
    lastRolledAtTurn: null,
    hasRolledThisTurn: false,
    turnPhase: 'waiting_roll',
    pendingClaims: [],
    history: [],
  };
  const [diceState, setDiceState] = useState<DiceState>(() => getLocalState('pt_dice', DEFAULT_DICE_STATE));
  const [devicePlayerId, setDevicePlayerIdState] = useState<string>(() => {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      return window.sessionStorage.getItem('pt_device_player_id') || 'all';
    }
    return 'all';
  });

  const setDevicePlayerId = (id: string) => {
    setDevicePlayerIdState(id);
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.setItem('pt_device_player_id', id);
    }
  };

  const [latestIncomeSummary, setLatestIncomeSummary] = useState<IncomeDistributionSummary | null>(null);
  const [activeModal, setActiveModal] = useState<string | null>(null);
  const [activeModalData, setActiveModalData] = useState<any>(null);
  const [activePolicySelection, setActivePolicySelectionState] = useState<ActivePolicySelection | null>(null);

  const setActivePolicySelection = (selection: ActivePolicySelection | null) => {
    setActivePolicySelectionState(selection);
  };
  const clearActivePolicySelection = () => {
    setActivePolicySelectionState(null);
  };

  // Active turn player resolution (strictly by player ID)
  const activePlayer = players.find(p => p.id === (settings.activePlayerId || players[0]?.id)) || players[0] || INITIAL_PLAYERS[0];

  // Unresolved claim rights created by dice rolls. These survive turn changes
  // until a claim is executed or explicitly skipped.
  const pendingClaims = diceState.pendingClaims || [];
  const currentTurnNumber = settings.currentTurn || 1;
  const activePendingClaim = getCurrentTurnPendingClaim(
    diceState,
    activePlayer?.id,
    currentTurnNumber
  );

  // Player who owns the active claim phase on the current turn (strictly by player ID).
  // Never falls back to another player's saved claim from an earlier turn.
  const claimTurnPlayer = activePendingClaim
    ? (players.find(p => p.id === activePendingClaim.playerId) || null)
    : (diceState.hasRolledThisTurn &&
       diceState.lastRolledByPlayerId === activePlayer?.id &&
       (diceState.lastRolledAtTurn == null || diceState.lastRolledAtTurn === currentTurnNumber)
        ? activePlayer
        : null);

  // Only a running dice animation truly locks the table. Claims are allowed to
  // outlive a turn change, so they must not lock manual turn switching.
  const isTurnLocked = Boolean(diceState.isRolling);

  // Keep devicePlayerId valid if player roster changes
  useEffect(() => {
    if (devicePlayerId !== 'all' && players.length > 0 && !players.some(p => p.id === devicePlayerId)) {
      setDevicePlayerId('all');
    }
  }, [devicePlayerId, players]);

  // Synchronous refs for async rollDice & race-free checks
  const isRollingRef = useRef(false);
  const activeRollTokenRef = useRef<string | null>(null);
  const isClaimingRef = useRef(false);
  const isResolvingCrisisRef = useRef(false);
  const playersRef = useRef(players);
  const territoriesRef = useRef(territories);
  const policyCardsRef = useRef(policyCards);
  const crisisCardsRef = useRef(crisisCards);
  const settingsRef = useRef(settings);
  const economyConfigRef = useRef(economyConfig);
  const diceStateRef = useRef(diceState);
  const logsRef = useRef(logs);
  const devicePlayerIdRef = useRef(devicePlayerId);
  playersRef.current = players;
  territoriesRef.current = territories;
  policyCardsRef.current = policyCards;
  crisisCardsRef.current = crisisCards;
  settingsRef.current = settings;
  economyConfigRef.current = economyConfig;
  diceStateRef.current = diceState;
  logsRef.current = logs;
  devicePlayerIdRef.current = devicePlayerId;

  // Undo history stack
  const [undoHistory, setUndoHistory] = useState<any[]>([]);

  // Sound sync
  useEffect(() => {
    soundEffects.enabled = settings.soundEnabled;
  }, [settings.soundEnabled]);

  // Real-time multi-tab & multiplayer sync
  useEffect(() => {
    const applyStateSync = (payload: any) => {
      if (!payload) return;
      if (payload.players) {
        playersRef.current = payload.players;
        setPlayersState(payload.players);
      }
      if (payload.territories) {
        territoriesRef.current = payload.territories;
        setTerritoriesState(payload.territories);
      }
      if (payload.policyCards) {
        policyCardsRef.current = payload.policyCards;
        setPolicyCardsState(payload.policyCards);
      }
      if (payload.crisisCards) {
        crisisCardsRef.current = payload.crisisCards;
        setCrisisCardsState(payload.crisisCards);
      }
      if (payload.missionCards) setMissionCardsState(payload.missionCards);
      if (payload.opportunityCards) setOpportunityCardsState(payload.opportunityCards);
      if (payload.logs) {
        logsRef.current = payload.logs;
        setLogsState(payload.logs);
      }
      if (payload.settings) {
        settingsRef.current = payload.settings;
        setSettingsState(payload.settings);
      }
      if (payload.economyConfig) {
        economyConfigRef.current = payload.economyConfig;
        setEconomyConfigState(payload.economyConfig);
      }
      if (payload.diceState) {
        diceStateRef.current = payload.diceState;
        setDiceState(payload.diceState);
      }
    };

    const handleSyncMessage = (event: MessageEvent) => {
      const data = event.data;
      if (!data || !data.type) return;

      if (data.type === 'DICE_START_ROLL') {
        const nextDice: DiceState = {
          ...diceStateRef.current,
          currentValue: null,
          isRolling: true,
          rollingPlayerId: data.payload?.playerId || diceStateRef.current.rollingPlayerId || null,
          turnPhase: 'rolling',
        };
        diceStateRef.current = nextDice;
        setDiceState(nextDice);
        soundEffects.playDiceRoll();
      } else if (data.type === 'DICE_ROLLED') {
        if (data.payload?.diceState) {
          diceStateRef.current = data.payload.diceState;
          setDiceState(data.payload.diceState);
          if (data.payload.activePlayerId) {
            const nextSettings: GameSettings = {
              ...settingsRef.current,
              activePlayerId: data.payload.activePlayerId,
              currentTurn: data.payload.currentTurn ?? settingsRef.current.currentTurn,
              currentRound: data.payload.currentRound ?? settingsRef.current.currentRound,
            };
            settingsRef.current = nextSettings;
            setSettingsState(nextSettings);
          }
          if (data.payload.logs) {
            logsRef.current = data.payload.logs;
            setLogsState(data.payload.logs);
          }
          soundEffects.playDiceLand();
        }
      } else if (data.type === 'TURN_CHANGED') {
        if (data.payload?.activePlayerId) {
          const nextSettings: GameSettings = {
            ...settingsRef.current,
            activePlayerId: data.payload.activePlayerId,
            currentTurn: data.payload.currentTurn ?? settingsRef.current.currentTurn,
            currentRound: data.payload.currentRound ?? settingsRef.current.currentRound,
          };
          settingsRef.current = nextSettings;
          setSettingsState(nextSettings);

          const nextDice: DiceState = data.payload.diceState || {
            ...diceStateRef.current,
            currentValue: null,
            lastRolledByPlayerId: null,
            lastRolledAtRound: null,
            lastRolledAtTurn: null,
            hasRolledThisTurn: false,
            isRolling: false,
            rollingPlayerId: null,
            turnPhase: 'waiting_roll',
          };
          diceStateRef.current = nextDice;
          setDiceState(nextDice);

          if (data.payload.logs) {
            logsRef.current = data.payload.logs;
            setLogsState(data.payload.logs);
          }
        }
      } else if (data.type === 'STATE_SYNC') {
        applyStateSync(data.payload);
      }
    };

    if (gameSyncChannel) {
      gameSyncChannel.addEventListener('message', handleSyncMessage);
    }

    const handleStorageEvent = (e: StorageEvent) => {
      if (!e.newValue) return;
      try {
        const parsed = JSON.parse(e.newValue);
        if (e.key === 'pt_dice') {
          diceStateRef.current = parsed;
          setDiceState(parsed);
        } else if (e.key === 'pt_settings') {
          settingsRef.current = parsed;
          setSettingsState(parsed);
        } else if (e.key === 'pt_players') {
          playersRef.current = parsed;
          setPlayersState(parsed);
        } else if (e.key === 'pt_territories') {
          territoriesRef.current = parsed;
          setTerritoriesState(parsed);
        } else if (e.key === 'pt_policy_cards') {
          policyCardsRef.current = parsed;
          setPolicyCardsState(parsed);
        } else if (e.key === 'pt_crisis_cards') {
          crisisCardsRef.current = parsed;
          setCrisisCardsState(parsed);
        }
        else if (e.key === 'pt_mission_cards') setMissionCardsState(parsed);
        else if (e.key === 'pt_opp_cards') setOpportunityCardsState(parsed);
        else if (e.key === 'pt_logs') {
          logsRef.current = parsed;
          setLogsState(parsed);
        } else if (e.key === 'pt_economy') {
          economyConfigRef.current = parsed;
          setEconomyConfigState(parsed);
        }
      } catch {}
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('storage', handleStorageEvent);
    }

    return () => {
      if (gameSyncChannel) {
        gameSyncChannel.removeEventListener('message', handleSyncMessage);
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('storage', handleStorageEvent);
      }
    };
  }, []);

  // Load custom images from IndexedDB if available
  useEffect(() => {
    (async () => {
      const customMap = await getImageFromDB('custom_map');
      if (customMap) {
        setSettingsState(s => ({ ...s, boardMapImage: customMap }));
      }
      const customPolBack = await getImageFromDB('policy_back');
      if (customPolBack) {
        setSettingsState(s => ({ ...s, policyBackImage: customPolBack }));
      }
      const customEvtBack = await getImageFromDB('event_back');
      if (customEvtBack) {
        setSettingsState(s => ({ ...s, eventBackImage: customEvtBack }));
      }
      const allImgs = await getAllImagesFromDB();
      if (allImgs && Object.keys(allImgs).length > 0) {
        setPolicyCardsState(prev => prev.map(c => allImgs[`card_${c.id}`] ? { ...c, image: allImgs[`card_${c.id}`] } : c));
        setCrisisCardsState(prev => prev.map(c => allImgs[`card_${c.id}`] ? { ...c, image: allImgs[`card_${c.id}`] } : c));
        setMissionCardsState(prev => prev.map(c => allImgs[`card_${c.id}`] ? { ...c, image: allImgs[`card_${c.id}`] } : c));
        setOpportunityCardsState(prev => prev.map(c => allImgs[`card_${c.id}`] ? { ...c, image: allImgs[`card_${c.id}`] } : c));
      }
    })();
  }, []);

  // Save states to LocalStorage
  useEffect(() => saveLocalState('pt_players', players), [players]);
  useEffect(() => saveLocalState('pt_territories', territories), [territories]);
  useEffect(() => saveLocalState('pt_policy_cards', policyCards), [policyCards]);
  useEffect(() => saveLocalState('pt_crisis_cards', crisisCards), [crisisCards]);
  useEffect(() => saveLocalState('pt_mission_cards', missionCards), [missionCards]);
  useEffect(() => saveLocalState('pt_opp_cards', opportunityCards), [opportunityCards]);
  useEffect(() => saveLocalState('pt_logs', logs), [logs]);
  useEffect(() => saveLocalState('pt_settings', settings), [settings]);
  useEffect(() => saveLocalState('pt_economy', economyConfig), [economyConfig]);
  useEffect(() => saveLocalState('pt_dice', diceState), [diceState]);

  // Snapshot for undo
  const takeSnapshot = () => {
    const snapshot = {
      players: JSON.parse(JSON.stringify(playersRef.current)),
      territories: JSON.parse(JSON.stringify(territoriesRef.current)),
      policyCards: JSON.parse(JSON.stringify(policyCardsRef.current)),
      crisisCards: JSON.parse(JSON.stringify(crisisCardsRef.current)),
      missionCards: JSON.parse(JSON.stringify(missionCards)),
      opportunityCards: JSON.parse(JSON.stringify(opportunityCards)),
      logs: JSON.parse(JSON.stringify(logsRef.current)),
      settings: JSON.parse(JSON.stringify(settingsRef.current)),
      diceState: JSON.parse(JSON.stringify(diceStateRef.current)),
    };
    setUndoHistory(prev => [snapshot, ...prev.slice(0, 9)]);
  };

  const undoLastAction = () => {
    if (undoHistory.length === 0) return;
    const [previous, ...rest] = undoHistory;
    playersRef.current = previous.players;
    territoriesRef.current = previous.territories;
    policyCardsRef.current = previous.policyCards;
    crisisCardsRef.current = previous.crisisCards;
    logsRef.current = previous.logs;
    settingsRef.current = previous.settings;
    if (previous.diceState) {
      const sanitizedDice: DiceState = {
        ...previous.diceState,
        isRolling: false,
        rollingPlayerId: null,
      };
      diceStateRef.current = sanitizedDice;
    }

    isRollingRef.current = false;
    activeRollTokenRef.current = null;
    setPlayersState(previous.players);
    setTerritoriesState(previous.territories);
    setPolicyCardsState(previous.policyCards);
    setCrisisCardsState(previous.crisisCards);
    setMissionCardsState(previous.missionCards);
    setOpportunityCardsState(previous.opportunityCards);
    setLogsState(previous.logs);
    setSettingsState(previous.settings);
    if (previous.diceState) setDiceState(diceStateRef.current);
    setUndoHistory(rest);

    saveLocalState('pt_players', previous.players);
    saveLocalState('pt_territories', previous.territories);
    saveLocalState('pt_policy_cards', previous.policyCards);
    saveLocalState('pt_crisis_cards', previous.crisisCards);
    saveLocalState('pt_mission_cards', previous.missionCards);
    saveLocalState('pt_opp_cards', previous.opportunityCards);
    saveLocalState('pt_logs', previous.logs);
    saveLocalState('pt_settings', previous.settings);
    if (previous.diceState) saveLocalState('pt_dice', diceStateRef.current);

    broadcastGameEvent({
      type: 'STATE_SYNC',
      payload: {
        players: previous.players,
        territories: previous.territories,
        policyCards: previous.policyCards,
        crisisCards: previous.crisisCards,
        missionCards: previous.missionCards,
        opportunityCards: previous.opportunityCards,
        logs: previous.logs,
        settings: previous.settings,
        diceState: previous.diceState ? diceStateRef.current : undefined,
      }
    });
    soundEffects.playClick();
  };

  // Add Log Entry
  const addLog = (
    type: GameLog['type'],
    description: string,
    extra?: Partial<GameLog>
  ) => {
    const entry: GameLog = {
      id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      round: settingsRef.current.currentRound,
      type,
      description,
      ...extra,
    };
    const updatedLogs = [entry, ...logsRef.current];
    logsRef.current = updatedLogs;
    setLogsState(updatedLogs);
  };

  // Match timer helpers (absolute end time keeps every client in sync)
  const gameTimerExpireRef = useRef<() => void>(() => {});
  const gameTimeUpModalShownRef = useRef(false);

  const expireGameTime = () => {
    const current = settingsRef.current;
    if (current.status === 'ended' && current.gameTimerExpired) return;

    const endedSettings: GameSettings = {
      ...current,
      status: 'ended',
      isTimerRunning: false,
      gameTimerRunning: false,
      gameTimerRemainingSeconds: 0,
      gameTimerEndsAt: null,
      gameTimerExpired: true,
    };

    const timeUpLog: GameLog = {
      id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      round: current.currentRound,
      type: 'game_control',
      description: `Waktu permainan telah habis setelah ${current.gameDurationMinutes} menit. Pertandingan berakhir; seluruh data dan hasil permainan tetap tersimpan.`,
    };

    const updatedLogs = [timeUpLog, ...logsRef.current];
    settingsRef.current = endedSettings;
    logsRef.current = updatedLogs;
    setSettingsState(endedSettings);
    setLogsState(updatedLogs);
    saveLocalState('pt_settings', endedSettings);
    saveLocalState('pt_logs', updatedLogs);
    broadcastGameEvent({
      type: 'STATE_SYNC',
      payload: {
        settings: endedSettings,
        logs: updatedLogs,
      }
    });
    soundEffects.playMissionComplete();
  };

  gameTimerExpireRef.current = expireGameTime;

  // Countdown is derived from the shared absolute end timestamp so refreshing
  // the page, changing turns, or opening another tab never restarts it.
  useEffect(() => {
    if (settings.status !== 'active' || !settings.gameTimerRunning) return;
    const endsAt = settings.gameTimerEndsAt;
    if (!endsAt) return;

    const tick = () => {
      const remaining = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
      if (remaining <= 0) {
        gameTimerExpireRef.current();
        return;
      }
      setSettingsState(prev => {
        if (prev.gameTimerRemainingSeconds === remaining) return prev;
        return { ...prev, gameTimerRemainingSeconds: remaining };
      });
    };

    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [settings.status, settings.gameTimerRunning, settings.gameTimerEndsAt]);

  // Notify every connected client once when the match timer runs out.
  useEffect(() => {
    if (settings.status === 'ended' && settings.gameTimerExpired) {
      if (!gameTimeUpModalShownRef.current) {
        gameTimeUpModalShownRef.current = true;
        setActiveModal('GAME_TIME_UP');
        setActiveModalData({ reason: 'time_up' });
      }
    } else {
      gameTimeUpModalShownRef.current = false;
    }
  }, [settings.status, settings.gameTimerExpired]);

  // Calculations (Centralized Economic & VP System)
  const calculatePlayerIncome = (player: Player) => {
    return computePlayerIncome(player, territories, economyConfig);
  };

  const calculatePlayerVictoryPoints = (player: Player) => {
    const ownedTerrs = territories.filter(t => t.ownerId === player.id);
    let territoryVP = ownedTerrs.reduce((sum, t) => {
      const catConfig = economyConfig[t.category];
      const bonusVP = (t.activeBonuses || []).reduce((bSum, b) => bSum + (b.pointBonus || 0), 0);
      return sum + (catConfig ? catConfig.basePoints : t.basePoints) + bonusVP;
    }, 0);

    return {
      territoryVP,
      opportunityVP: 0,
      missionVP: 0,
      totalVP: player.victoryPoints + territoryVP // player.victoryPoints stores cumulative bonuses & penalties
    };
  };

  // Economic Timer Countdown
  const isDistributingRef = useRef(false);
  const triggerRef = useRef<() => void>(() => {});

  // Keep triggerRef synced with triggerEconomicRound on every render
  useEffect(() => {
    triggerRef.current = triggerEconomicRound;
  });

  useEffect(() => {
    if (settings.status !== 'active' || !settings.isTimerRunning) return;

    const interval = setInterval(() => {
      setSettingsState(prev => {
        if (prev.status !== 'active' || !prev.isTimerRunning) return prev;

        if (prev.timerRemainingSeconds <= 1) {
          // Trigger economic distribution safely once per round expiry
          if (!isDistributingRef.current) {
            isDistributingRef.current = true;
            setTimeout(() => {
              if (triggerRef.current) {
                triggerRef.current();
              }
              isDistributingRef.current = false;
            }, 50);
          }
          return {
            ...prev,
            timerRemainingSeconds: prev.economicIntervalSeconds
          };
        }
        return {
          ...prev,
          timerRemainingSeconds: prev.timerRemainingSeconds - 1
        };
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [settings.status, settings.isTimerRunning, settings.economicIntervalSeconds]);

  // Economic Round Distribution (Single Centralized Income Processing)
  const triggerEconomicRound = () => {
    takeSnapshot();
    soundEffects.playEconomicIncome();

    // Read the latest synced state so newly claimed territories and interval
    // settings are always reflected accurately across all 2-4 players.
    const currentPlayers = getLocalState<Player[]>('pt_players', playersRef.current) || playersRef.current;
    const currentTerritories = getLocalState<Territory[]>('pt_territories', territoriesRef.current) || territoriesRef.current;
    const currentSettings = getLocalState<GameSettings>('pt_settings', settingsRef.current) || settingsRef.current;
    const currentEconomy = getLocalState<EconomyConfig>('pt_economy', economyConfigRef.current) || economyConfigRef.current;
    const currentLogs = logsRef.current;

    const currentRound = currentSettings.currentRound;
    const nextRound = currentRound + 1;
    const intervalSeconds = currentSettings.economicIntervalSeconds || 300;
    const intervalLabel = formatEconomicInterval(intervalSeconds);

    // Calculate every payout from the current snapshot once, outside of React
    // state updaters. Strictly matches each territory's ownerId to player.id.
    const payouts = currentPlayers.map(player => {
      const income = computePlayerIncome(player, currentTerritories, currentEconomy);
      const distribution: IncomeDistributionSummary['distributions'][number] = {
        playerId: player.id,
        playerName: player.name,
        playerColor: player.color,
        baseIncome: income.baseIncome,
        opportunityIncome: income.opportunityIncome,
        totalReceived: income.totalIncome,
        newBalance: player.budget + income.totalIncome,
      };
      return { playerId: player.id, income, distribution };
    });
    const payoutByPlayerId = new Map(payouts.map(payout => [payout.playerId, payout]));
    const summaryDistributions: IncomeDistributionSummary['distributions'] = payouts.map(payout => payout.distribution);

    // 1. Distribute income to each player's own GB balance and decrement player-level active opportunities
    const updatedPlayers = currentPlayers.map(player => {
      const payout = payoutByPlayerId.get(player.id);
      if (!payout) return player;

      const updatedOpps = (player.activeOpportunities || []).map(opp => {
        if (opp.isPermanent) return opp;
        return { ...opp, remainingCycles: opp.remainingCycles - 1 };
      }).filter(opp => opp.isPermanent || opp.remainingCycles > 0);

      return {
        ...player,
        budget: player.budget + payout.income.totalIncome,
        activeOpportunities: updatedOpps,
      };
    });

    // 2. Decrement remaining cycles on territory active bonuses
    const updatedTerritories = currentTerritories.map(t => {
      if (!t.activeBonuses || t.activeBonuses.length === 0) return t;
      const updatedBonuses = t.activeBonuses.map(b => {
        if (b.isPermanent || b.remainingCycles === undefined || b.remainingCycles <= 0) return b;
        return { ...b, remainingCycles: b.remainingCycles - 1 };
      }).filter(b => b.isPermanent || b.remainingCycles === undefined || b.remainingCycles > 0);
      return {
        ...t,
        activeBonuses: updatedBonuses
      };
    });

    // 3. Check mission condition fulfillments
    setMissionCardsState(prevMissions => {
      return prevMissions.map(mis => {
        if (mis.status === 'active' && mis.assignedPlayerId) {
          const player = currentPlayers.find(p => p.id === mis.assignedPlayerId);
          if (player) {
            let satisfied = false;
            if (mis.conditionType === 'own_category_count' && mis.targetCategory && mis.targetCount) {
              const count = currentTerritories.filter(t => t.ownerId === player.id && t.category === mis.targetCategory).length;
              if (count >= mis.targetCount) satisfied = true;
            } else if (mis.conditionType === 'reach_income' && mis.targetValue) {
              const inc = computePlayerIncome(player, currentTerritories, currentEconomy);
              if (inc.totalIncome >= mis.targetValue) satisfied = true;
            }
          }
        }
        return mis;
      });
    });

    // 4. Log the event with payout breakdown and configured interval
    const payoutSummaryText = summaryDistributions
      .map(d => `${d.playerName}: +${d.totalReceived} GB (Saldo: ${d.newBalance} GB)`)
      .join(' | ');

    const roundLogEntry: GameLog = {
      id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      round: currentRound,
      type: 'economic_round',
      description: `Siklus Ekonomi Putaran #${currentRound} (Setiap ${intervalLabel}) selesai! Pendapatan GB dibagikan: ${payoutSummaryText}. Memulai Putaran #${nextRound}.`,
    };
    const updatedLogs = [roundLogEntry, ...currentLogs];

    // 5. Update settings: next round, reset timer
    const updatedSettings: GameSettings = {
      ...currentSettings,
      currentRound: nextRound,
      timerRemainingSeconds: intervalSeconds,
    };

    // Commit refs, React state, localStorage, and multi-tab sync atomically
    playersRef.current = updatedPlayers;
    territoriesRef.current = updatedTerritories;
    settingsRef.current = updatedSettings;
    logsRef.current = updatedLogs;

    setPlayersState(updatedPlayers);
    setTerritoriesState(updatedTerritories);
    setSettingsState(updatedSettings);
    setLogsState(updatedLogs);

    saveLocalState('pt_players', updatedPlayers);
    saveLocalState('pt_territories', updatedTerritories);
    saveLocalState('pt_settings', updatedSettings);
    saveLocalState('pt_logs', updatedLogs);

    broadcastGameEvent({
      type: 'STATE_SYNC',
      payload: {
        players: updatedPlayers,
        territories: updatedTerritories,
        settings: updatedSettings,
        logs: updatedLogs,
      }
    });

    // 6. Set latest income summary for the modal
    setLatestIncomeSummary({
      round: currentRound,
      intervalSeconds,
      distributions: summaryDistributions,
    });
  };

  const resetEconomicTimer = () => {
    soundEffects.playClick();
    const updatedSettings: GameSettings = {
      ...settingsRef.current,
      timerRemainingSeconds: settingsRef.current.economicIntervalSeconds,
    };
    settingsRef.current = updatedSettings;
    setSettingsState(updatedSettings);
    saveLocalState('pt_settings', updatedSettings);
    addLog('game_control', 'Economic timer reset to full interval.');
  };

  const setEconomicInterval = (seconds: number) => {
    const updatedSettings: GameSettings = {
      ...settingsRef.current,
      economicIntervalSeconds: seconds,
      timerRemainingSeconds: seconds,
    };
    settingsRef.current = updatedSettings;
    setSettingsState(updatedSettings);
    saveLocalState('pt_settings', updatedSettings);
    broadcastGameEvent({
      type: 'STATE_SYNC',
      payload: { settings: updatedSettings },
    });
  };

  const closeIncomeSummary = () => {
    setLatestIncomeSummary(null);
  };

  // Game Control Actions
  const startGame = () => {
    if (players.length < 2) return;
    takeSnapshot();
    soundEffects.playClaim();

    // 1. Initialize fresh temporary session: clean territory ownership
    const resetTerritories = DEFAULT_TERRITORIES.map(t => ({
      ...t,
      ownerId: null,
      claimedAtRound: null,
      claimedAtTime: undefined,
      activeBonuses: [],
    }));
    territoriesRef.current = resetTerritories;
    setTerritoriesState(resetTerritories);

    // 2. Reset policy cards usage
    const resetPolicies = DEFAULT_POLICY_CARDS.map(c => ({
      ...c,
      isUsed: false,
      usedByPlayerId: undefined,
      usedAtRound: undefined,
    }));
    policyCardsRef.current = resetPolicies;
    setPolicyCardsState(resetPolicies);

    // 3. Reset crisis cards
    const resetCrises = DEFAULT_CRISIS_CARDS.map(c => ({
      ...c,
      isUsed: false,
      usedByPlayerId: undefined,
      selectedOption: undefined,
      usedAtRound: undefined,
    }));
    crisisCardsRef.current = resetCrises;
    setCrisisCardsState(resetCrises);

    // 4. Reset mission cards
    const resetMissions = DEFAULT_MISSION_CARDS.map(m => ({
      ...m,
      status: 'available' as const,
      assignedPlayerId: undefined,
      isUsed: false,
    }));
    setMissionCardsState(resetMissions);

    // 5. Reset opportunity cards
    const resetOpps = DEFAULT_OPPORTUNITY_CARDS.map(o => ({
      ...o,
      isUsed: false,
      assignedPlayerId: undefined,
    }));
    setOpportunityCardsState(resetOpps);

    // 6. Reset timer, turns, and activate
    const currentSettings = settingsRef.current;
    const intervalSecs = currentSettings.economicIntervalSeconds || 300;
    const initialActivePlayerId = players[0]?.id || 'red';
    const gameDurationMinutes = Math.max(10, Number(currentSettings.gameDurationMinutes) || 30);
    const gameDurationSeconds = gameDurationMinutes * 60;
    const nextSettings: GameSettings = {
      ...currentSettings,
      status: 'active',
      isTimerRunning: true,
      timerRemainingSeconds: intervalSecs,
      currentRound: 1,
      currentTurn: 1,
      activePlayerId: initialActivePlayerId,
      gameDurationMinutes,
      gameTimerRemainingSeconds: gameDurationSeconds,
      gameTimerRunning: true,
      gameTimerEndsAt: Date.now() + gameDurationSeconds * 1000,
      gameTimerExpired: false,
    };
    settingsRef.current = nextSettings;
    setSettingsState(nextSettings);

    // Reset dice state
    const freshDiceState: DiceState = {
      currentValue: null,
      isRolling: false,
      rollingPlayerId: null,
      lastRolledByPlayerId: null,
      lastRolledAtRound: null,
      lastRolledAtTurn: null,
      hasRolledThisTurn: false,
      turnPhase: 'waiting_roll',
      pendingClaims: [],
      history: [],
    };
    isRollingRef.current = false;
    activeRollTokenRef.current = null;
    diceStateRef.current = freshDiceState;
    setDiceState(freshDiceState);
    setActivePolicySelectionState(null);

    // 7. Clear old logs and start fresh match log
    const initialLogs: GameLog[] = [
      {
        id: `log-${Date.now()}`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        round: 1,
        type: 'game_control',
        description: `Pertandingan resmi dimulai dengan ${players.length} pemain (${players.map(p => `${p.name} [${p.color.toUpperCase()}: ${p.budget} GB]`).join(', ')}). Build, Govern, Prosper!`,
      }
    ];
    playersRef.current = players;
    logsRef.current = initialLogs;
    setLogsState(initialLogs);

    saveLocalState('pt_players', players);
    saveLocalState('pt_territories', resetTerritories);
    saveLocalState('pt_policy_cards', resetPolicies);
    saveLocalState('pt_crisis_cards', resetCrises);
    saveLocalState('pt_mission_cards', resetMissions);
    saveLocalState('pt_opp_cards', resetOpps);
    saveLocalState('pt_settings', nextSettings);
    saveLocalState('pt_dice', freshDiceState);
    saveLocalState('pt_logs', initialLogs);
    broadcastGameEvent({
      type: 'STATE_SYNC',
      payload: {
        players,
        territories: resetTerritories,
        policyCards: resetPolicies,
        crisisCards: resetCrises,
        missionCards: resetMissions,
        opportunityCards: resetOpps,
        settings: nextSettings,
        diceState: freshDiceState,
        logs: initialLogs,
      }
    });
  };

  const pauseGame = () => {
    soundEffects.playClick();
    const current = getLocalState<GameSettings>('pt_settings', settingsRef.current) || settingsRef.current;
    const remaining = current.gameTimerRunning && current.gameTimerEndsAt
      ? Math.max(0, Math.ceil((current.gameTimerEndsAt - Date.now()) / 1000))
      : (current.gameTimerRemainingSeconds ?? current.gameDurationMinutes * 60);
    const updatedSettings: GameSettings = {
      ...current,
      isTimerRunning: false,
      gameTimerRunning: false,
      gameTimerRemainingSeconds: remaining,
      gameTimerEndsAt: null,
    };
    const pauseLog: GameLog = {
      id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      round: current.currentRound,
      type: 'game_control',
      description: 'Timer pertandingan dijeda oleh host.',
    };
    const updatedLogs = [pauseLog, ...logsRef.current];
    settingsRef.current = updatedSettings;
    logsRef.current = updatedLogs;
    setSettingsState(updatedSettings);
    setLogsState(updatedLogs);
    saveLocalState('pt_settings', updatedSettings);
    saveLocalState('pt_logs', updatedLogs);
    broadcastGameEvent({ type: 'STATE_SYNC', payload: { settings: updatedSettings, logs: updatedLogs } });
  };

  const resumeGame = () => {
    soundEffects.playClick();
    const current = getLocalState<GameSettings>('pt_settings', settingsRef.current) || settingsRef.current;
    const remaining = Math.max(0, current.gameTimerRemainingSeconds ?? current.gameDurationMinutes * 60);
    const updatedSettings: GameSettings = {
      ...current,
      isTimerRunning: true,
      ...(current.status === 'active' && !current.gameTimerExpired && remaining > 0
        ? {
            gameTimerRunning: true,
            gameTimerEndsAt: Date.now() + remaining * 1000,
          }
        : {}),
    };
    const resumeLog: GameLog = {
      id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      round: current.currentRound,
      type: 'game_control',
      description: 'Timer pertandingan dilanjutkan oleh host.',
    };
    const updatedLogs = [resumeLog, ...logsRef.current];
    settingsRef.current = updatedSettings;
    logsRef.current = updatedLogs;
    setSettingsState(updatedSettings);
    setLogsState(updatedLogs);
    saveLocalState('pt_settings', updatedSettings);
    saveLocalState('pt_logs', updatedLogs);
    broadcastGameEvent({ type: 'STATE_SYNC', payload: { settings: updatedSettings, logs: updatedLogs } });
  };

  const endGame = () => {
    takeSnapshot();
    soundEffects.playMissionComplete();
    const current = getLocalState<GameSettings>('pt_settings', settingsRef.current) || settingsRef.current;
    const remaining = current.gameTimerRunning && current.gameTimerEndsAt
      ? Math.max(0, Math.ceil((current.gameTimerEndsAt - Date.now()) / 1000))
      : current.gameTimerRemainingSeconds;
    const updatedSettings: GameSettings = {
      ...current,
      status: 'ended',
      isTimerRunning: false,
      gameTimerRunning: false,
      gameTimerRemainingSeconds: remaining,
      gameTimerEndsAt: null,
    };
    const endLog: GameLog = {
      id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      round: current.currentRound,
      type: 'game_control',
      description: 'Pertandingan diakhiri. Menghitung peringkat akhir dan pemenang.',
    };
    const updatedLogs = [endLog, ...logsRef.current];
    settingsRef.current = updatedSettings;
    logsRef.current = updatedLogs;
    setSettingsState(updatedSettings);
    setLogsState(updatedLogs);
    saveLocalState('pt_settings', updatedSettings);
    saveLocalState('pt_logs', updatedLogs);
    broadcastGameEvent({ type: 'STATE_SYNC', payload: { settings: updatedSettings, logs: updatedLogs } });
    openModal('END_GAME');
  };

  const resetGame = () => {
    soundEffects.playClick();
    // 1. Clear temporary browser session storage completely
    clearSessionState();

    // 2. Clear players back to initial setup players with default GB and 0 VP
    const defaultGb = 20;
    const resetPolicies = DEFAULT_POLICY_CARDS.map(c => ({
      ...c,
      isUsed: false,
      usedByPlayerId: undefined,
      usedAtRound: undefined,
    }));
    const resetCrises = DEFAULT_CRISIS_CARDS.map(c => ({
      ...c,
      isUsed: false,
      usedByPlayerId: undefined,
      selectedOption: undefined,
      usedAtRound: undefined,
    }));
    const resetMissions = DEFAULT_MISSION_CARDS.map(m => ({
      ...m,
      status: 'available' as const,
      assignedPlayerId: undefined,
      isUsed: false,
    }));
    const resetOpps = DEFAULT_OPPORTUNITY_CARDS.map(o => ({
      ...o,
      isUsed: false,
      assignedPlayerId: undefined,
    }));
    const resetPlayers = INITIAL_PLAYERS.map(p => ({
      ...p,
      budget: defaultGb,
      victoryPoints: 0,
      territoryIds: [],
      activeOpportunities: [],
      activeMissions: [],
    }));
    const resetTerritories = DEFAULT_TERRITORIES.map(t => ({
      ...t,
      ownerId: null,
      claimedAtRound: null,
      claimedAtTime: undefined,
      activeBonuses: [],
    }));

    setPlayersState(resetPlayers);
    setTerritoriesState(resetTerritories);
    setPolicyCardsState(resetPolicies);
    crisisCardsRef.current = resetCrises;
    setCrisisCardsState(resetCrises);
    setMissionCardsState(resetMissions);
    setOpportunityCardsState(resetOpps);

    // 8. Clear Game History
    setLogsState([]);

    // 9. Reset settings & stop timer, return to Game Setup
    const resetSettings: GameSettings = {
      ...DEFAULT_SETTINGS,
      status: 'setup',
      isTimerRunning: false,
      currentRound: 1,
      timerRemainingSeconds: DEFAULT_SETTINGS.economicIntervalSeconds,
      gameDurationMinutes: DEFAULT_SETTINGS.gameDurationMinutes,
      gameTimerRemainingSeconds: DEFAULT_SETTINGS.gameDurationMinutes * 60,
      gameTimerRunning: false,
      gameTimerEndsAt: null,
      gameTimerExpired: false,
    };
    isRollingRef.current = false;
    activeRollTokenRef.current = null;
    playersRef.current = resetPlayers;
    territoriesRef.current = resetTerritories;
    policyCardsRef.current = resetPolicies;
    crisisCardsRef.current = resetCrises;
    logsRef.current = [];
    settingsRef.current = resetSettings;
    diceStateRef.current = DEFAULT_DICE_STATE;

    setSettingsState(resetSettings);
    setDiceState(DEFAULT_DICE_STATE);
    setActivePolicySelectionState(null);
    setLatestIncomeSummary(null);
    setUndoHistory([]);
    closeModal();

    broadcastGameEvent({
      type: 'STATE_SYNC',
      payload: {
        players: resetPlayers,
        territories: resetTerritories,
        policyCards: resetPolicies,
        crisisCards: resetCrises,
        missionCards: resetMissions,
        opportunityCards: resetOpps,
        settings: resetSettings,
        diceState: DEFAULT_DICE_STATE,
        logs: [],
      }
    });
  };

  // Player Management
  const addPlayer = (name: string, color: PlayerColor): boolean => {
    if (players.length >= 4) return false;
    if (players.some(p => p.color === color)) return false;
    takeSnapshot();
    const defaultGb = settings.defaultStartingGB[players.length + 1] || 20;
    const newPlayer: Player = {
      id: color,
      name: name.trim() || `Player ${players.length + 1}`,
      color,
      budget: defaultGb,
      victoryPoints: 0,
      territoryIds: [],
      activeOpportunities: [],
      activeMissions: [],
    };
    setPlayersState(prev => [...prev, newPlayer]);
    soundEffects.playClick();
    return true;
  };

  const removePlayer = (id: string) => {
    if (players.length <= 2 && settings.status === 'active') return;
    takeSnapshot();
    const remainingPlayers = players.filter(p => p.id !== id);
    setPlayersState(remainingPlayers);
    // Release any territories owned by this player
    setTerritoriesState(prev => prev.map(t => t.ownerId === id ? { ...t, ownerId: null } : t));

    if (remainingPlayers.length > 0 && (settings.activePlayerId === id || diceState.lastRolledByPlayerId === id || (diceState.pendingClaims || []).some(c => c.playerId === id))) {
      const nextActiveId = settings.activePlayerId === id ? remainingPlayers[0].id : settings.activePlayerId;
      setSettingsState(s => ({ ...s, activePlayerId: nextActiveId }));
      setDiceState(d => ({
        ...d,
        ...(settings.activePlayerId === id || d.lastRolledByPlayerId === id
          ? {
              currentValue: null,
              isRolling: false,
              rollingPlayerId: null,
              lastRolledByPlayerId: null,
              lastRolledAtRound: null,
              lastRolledAtTurn: null,
              hasRolledThisTurn: false,
              turnPhase: 'waiting_roll' as const,
            }
          : {}),
        pendingClaims: (d.pendingClaims || []).filter(c => c.playerId !== id),
      }));
    }
    soundEffects.playClick();
  };

  const updatePlayer = (id: string, updates: Partial<Player>) => {
    takeSnapshot();
    setPlayersState(prev => prev.map(p => p.id === id ? { ...p, ...updates } : p));
  };

  const adjustPlayerBudget = (playerId: string, delta: number, reason: string) => {
    takeSnapshot();
    const currentPlayers = getLocalState<Player[]>('pt_players', playersRef.current) || playersRef.current;
    const player = currentPlayers.find(p => p.id === playerId);
    if (!player) return;
    const newBudget = Math.max(0, player.budget + delta);
    const updatedPlayers = currentPlayers.map(p => p.id === playerId ? { ...p, budget: newBudget } : p);
    const logEntry: GameLog = {
      id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      round: settingsRef.current.currentRound,
      type: 'gb_change',
      description: `Manual GB adjustment for ${player.name}: ${delta >= 0 ? '+' : ''}${delta} GB (${reason || 'Host Adjustment'}). New balance: ${newBudget} GB.`,
      playerId,
      playerName: player.name,
      playerColor: player.color,
      gbChange: delta,
    };
    const updatedLogs = [logEntry, ...logsRef.current];
    playersRef.current = updatedPlayers;
    logsRef.current = updatedLogs;
    setPlayersState(updatedPlayers);
    setLogsState(updatedLogs);
    saveLocalState('pt_players', updatedPlayers);
    saveLocalState('pt_logs', updatedLogs);
    broadcastGameEvent({ type: 'STATE_SYNC', payload: { players: updatedPlayers, logs: updatedLogs } });
    soundEffects.playClick();
  };

  const adjustPlayerVP = (playerId: string, delta: number, reason: string) => {
    takeSnapshot();
    const currentPlayers = getLocalState<Player[]>('pt_players', playersRef.current) || playersRef.current;
    const player = currentPlayers.find(p => p.id === playerId);
    if (!player) return;
    const newVP = player.victoryPoints + delta;
    const updatedPlayers = currentPlayers.map(p => p.id === playerId ? { ...p, victoryPoints: newVP } : p);
    const logEntry: GameLog = {
      id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      round: settingsRef.current.currentRound,
      type: 'point_change',
      description: `Manual VP adjustment for ${player.name}: ${delta >= 0 ? '+' : ''}${delta} VP (${reason || 'Host Adjustment'}).`,
      playerId,
      playerName: player.name,
      playerColor: player.color,
      pointChange: delta,
    };
    const updatedLogs = [logEntry, ...logsRef.current];
    playersRef.current = updatedPlayers;
    logsRef.current = updatedLogs;
    setPlayersState(updatedPlayers);
    setLogsState(updatedLogs);
    saveLocalState('pt_players', updatedPlayers);
    saveLocalState('pt_logs', updatedLogs);
    broadcastGameEvent({ type: 'STATE_SYNC', payload: { players: updatedPlayers, logs: updatedLogs } });
    soundEffects.playClick();
  };

  // Territory Claim Logic
  const claimTerritory = (playerId: string, territoryId: string, cardCode: string, rollerPlayerId?: string, claimId?: string): { success: boolean; message: string } => {
    if (isClaimingRef.current) {
      return { success: false, message: 'Proses klaim sedang diproses. Mohon tunggu sebentar.' };
    }

    // Read latest state from refs + shared storage to stay race-free in multiplayer
    const latestStorageDice = getLocalState<DiceState>('pt_dice', diceStateRef.current);
    const latestStorageSettings = getLocalState<GameSettings>('pt_settings', settingsRef.current);
    const latestStoragePlayers = getLocalState<Player[]>('pt_players', playersRef.current);
    const currentSettings = latestStorageSettings || settingsRef.current;
    const currentDice = latestStorageDice || diceStateRef.current;
    const currentPlayers = latestStoragePlayers || playersRef.current;
    const latestStorageTerritories = getLocalState<Territory[]>('pt_territories', territoriesRef.current);
    const latestStoragePolicyCards = getLocalState<PolicyCard[]>('pt_policy_cards', policyCardsRef.current);
    const latestStorageLogs = getLocalState<GameLog[]>('pt_logs', logsRef.current);
    const currentTerritories = latestStorageTerritories || territoriesRef.current;
    const currentPolicyCards = latestStoragePolicyCards || policyCardsRef.current;
    const currentLogs = latestStorageLogs || logsRef.current;
    const currentDeviceId = devicePlayerIdRef.current;

    if (currentSettings.status !== 'active') {
      return { success: false, message: 'Pertandingan belum aktif. Silakan mulai permainan terlebih dahulu.' };
    }

    if (currentDice.isRolling || isRollingRef.current) {
      return { success: false, message: 'Animasi lempar dadu masih berlangsung. Tunggu hingga hasil dadu muncul.' };
    }

    const currentActive = currentPlayers.find(p => p.id === (currentSettings.activePlayerId || currentPlayers[0]?.id)) || currentPlayers[0];

    // Roll Dice is still mandatory, but the roll may belong to an earlier turn.
    const pendingClaims = currentDice.pendingClaims || [];
    const fallbackClaim: PendingClaim | null =
      !pendingClaims.length && currentDice.hasRolledThisTurn && currentDice.lastRolledByPlayerId && currentDice.currentValue !== null
        ? {
            id: `legacy-${currentDice.lastRolledByPlayerId}-${currentDice.lastRolledAtTurn ?? 0}`,
            playerId: currentDice.lastRolledByPlayerId,
            diceValue: currentDice.currentValue,
            round: currentDice.lastRolledAtRound ?? currentSettings.currentRound,
            turn: currentDice.lastRolledAtTurn ?? currentSettings.currentTurn ?? 1,
            createdAt: new Date().toISOString(),
          }
        : null;
    const availableClaims = fallbackClaim ? [...pendingClaims, fallbackClaim] : pendingClaims;

    if (!availableClaims.length) {
      return {
        success: false,
        message: `${currentActive?.name || 'Pemain aktif'} harus melakukan Roll Dice terlebih dahulu sebelum mengklaim wilayah.`
      };
    }

    // Resolve the claim that authorises this action. When a specific claimId
    // or roller is specified, use that exact claim; otherwise prefer the current
    // turn player's claim.
    const currentTurnNum = currentSettings.currentTurn || 1;
    const authorisedClaim = resolveClaimForAction(
      availableClaims,
      currentTurnNum,
      currentActive?.id,
      rollerPlayerId,
      claimId
    );

    // When the caller explicitly names the roller (e.g. after clicking a saved
    // claim strip), never silently substitute another player's dice right.
    if (rollerPlayerId && (!authorisedClaim || authorisedClaim.playerId !== rollerPlayerId)) {
      const namedRoller = currentPlayers.find(p => p.id === rollerPlayerId);
      return {
        success: false,
        message: `Hak klaim dadu ${namedRoller?.name || rollerPlayerId} tidak ditemukan atau sudah digunakan. Pilih hak klaim yang masih tersedia.`
      };
    }

    if (!authorisedClaim) {
      return {
        success: false,
        message: `${currentActive?.name || 'Pemain aktif'} harus melakukan Roll Dice terlebih dahulu sebelum mengklaim wilayah.`
      };
    }

    const rollerId = authorisedClaim.playerId;
    const roller = currentPlayers.find(p => p.id === rollerId);
    if (!roller) {
      return { success: false, message: 'Pemain pelempar dadu tidak ditemukan.' };
    }

    // The player receiving the territory must always match the claiming roller
    // so Player 2/3/4 can never receive a territory from Player 1's claim.
    if (playerId && playerId !== rollerId) {
      return {
        success: false,
        message: `Wilayah hanya dapat diklaim untuk pemain yang sedang aktif melakukan Claim (${roller.name}).`
      };
    }

    const effectivePlayerId = rollerId;
    const player = currentPlayers.find(p => p.id === effectivePlayerId);
    if (!player) {
      return { success: false, message: 'Pemain pemilik wilayah yang dipilih tidak ditemukan.' };
    }

    // Only the device acting as the roller (or the shared table) may execute
    // the claim; the chosen owner can still be any player.
    if (currentDeviceId !== 'all' && currentDeviceId !== rollerId) {
      const devicePlayer = currentPlayers.find(p => p.id === currentDeviceId);
      return {
        success: false,
        message: `Akses ditolak (${devicePlayer?.name || currentDeviceId}). Hanya ${roller.name} atau Meja Bersama yang dapat menyelesaikan klaim pada giliran ini.`
      };
    }

    const territory = currentTerritories.find(t => t.id === territoryId);
    if (!territory) return { success: false, message: 'Wilayah yang dipilih tidak valid.' };

    // 1. Territory ownership validation
    if (territory.ownerId) {
      const currentOwner = currentPlayers.find(p => p.id === territory.ownerId);
      return { 
        success: false, 
        message: `Wilayah "${territory.name}" sudah dikuasai oleh pemain ${currentOwner?.name || territory.ownerId.toUpperCase()}!` 
      };
    }

    // 2. Policy card lookup & normalization
    const cleanInput = cardCode.trim().toUpperCase();
    const normalize = (s: string) => s.replace(/[\s\-_]/g, '').toUpperCase();
    const inputNorm = normalize(cleanInput);

    let card = currentPolicyCards.find(c => {
      if (c.code.toUpperCase() === cleanInput) return true;
      if (normalize(c.code) === inputNorm) return true;
      const cDigits = c.code.match(/\d+/)?.[0];
      const inputDigits = cleanInput.match(/\d+/)?.[0];
      const cPrefix = c.code.replace(/[\d\-_]/g, '').toUpperCase();
      const inputPrefix = cleanInput.replace(/[\d\-_]/g, '').toUpperCase();
      if (cPrefix === inputPrefix && cDigits && inputDigits && parseInt(cDigits, 10) === parseInt(inputDigits, 10)) {
        return true;
      }
      return false;
    });

    // Handle wildcard matching (e.g. WTR-ANY, WATER-ANY, SBS-ANY)
    if (!card && (cleanInput.includes('ANY') || cleanInput.startsWith('ANY'))) {
      const catOrPrefix = cleanInput.replace(/[^A-Z]/g, '').replace('ANY', '');
      card = currentPolicyCards.find(c => {
        if (c.isUsed && !c.isReusable) return false;
        if (catOrPrefix === 'SBS' || catOrPrefix === 'FREE') return c.isFreeChoice || c.category === 'free_choice';
        if (catOrPrefix === 'WTR' || catOrPrefix === 'WATER') return c.category === 'water';
        if (catOrPrefix === 'POL' || catOrPrefix === 'POLITICS') return c.category === 'politics';
        if (catOrPrefix === 'IND' || catOrPrefix === 'INDUSTRY') return c.category === 'industry';
        if (catOrPrefix === 'EDN' || catOrPrefix === 'EDUCATION') return c.category === 'education';
        if (catOrPrefix === 'CRE' || catOrPrefix === 'HEALTHCARE') return c.category === 'healthcare';
        if (catOrPrefix === 'AGR' || catOrPrefix === 'AGRICULTURE') return c.category === 'agriculture';
        if (catOrPrefix === 'TRM' || catOrPrefix === 'TOU' || catOrPrefix === 'TOURISM') return c.category === 'tourism';
        if (catOrPrefix === 'RST' || catOrPrefix === 'FOR' || catOrPrefix === 'FOREST') return c.category === 'forest';
        return c.category === territory.category;
      });
    }

    // 3. Card validity check
    if (!card) {
      return { success: false, message: `Kartu Policy dengan kode "${cleanInput}" tidak ditemukan dalam deck kartu.` };
    }

    // 4. Card reuse check
    if (card.isUsed && !card.isReusable) {
      const usedBy = card.usedByPlayerId ? currentPlayers.find(p => p.id === card.usedByPlayerId) : null;
      return {
        success: false,
        message: `Kartu Policy "${card.code}" sudah digunakan sebelumnya${usedBy ? ` oleh ${usedBy.name}` : ''} dan tidak dapat dipakai lagi!`
      };
    }

    // 5. Category compatibility check (Critical requirement)
    const isCategoryCompatible = card.isFreeChoice || card.category === 'free_choice' || card.category === territory.category;
    if (!isCategoryCompatible) {
      return {
        success: false,
        message: `Kartu Tidak Kompatibel! Kartu "${card.code}" adalah kategori "${card.category.toUpperCase()}", tidak dapat digunakan untuk mengklaim wilayah "${territory.category.toUpperCase()}" (${territory.name}).`
      };
    }

    // 6. Claim cost & GB balance check
    const catConfig = economyConfig[territory.category];
    const claimCost = catConfig?.claimCost ?? territory.claimCost;
    const basePoints = catConfig?.basePoints ?? territory.basePoints;
    const baseIncome = catConfig?.baseIncome ?? territory.baseIncome;

    if (player.budget < claimCost) {
      return {
        success: false,
        message: `Saldo Government Budget tidak mencukupi! ${player.name} memiliki ${player.budget} GB, namun biaya klaim wilayah adalah ${claimCost} GB.`
      };
    }

    // 7. Execute Claim atomically!
    isClaimingRef.current = true;
    try {
      takeSnapshot();
      soundEffects.playClaim();

      const nowTime = new Date().toLocaleTimeString();

      // 1. Deduct cost & add territory to the rolling player (by ID)
      const updatedPlayers = currentPlayers.map(p => {
        if (p.id === effectivePlayerId) {
          return {
            ...p,
            budget: p.budget - claimCost,
            territoryIds: p.territoryIds.includes(territoryId) ? p.territoryIds : [...p.territoryIds, territoryId],
          };
        }
        return p;
      });

      // 2. Mark territory as claimed by effectivePlayerId
      const updatedTerritories = currentTerritories.map(t => {
        if (t.id === territoryId) {
          return {
            ...t,
            ownerId: effectivePlayerId,
            claimedAtRound: currentSettings.currentRound,
            claimedAtTime: nowTime,
          };
        }
        return t;
      });

      // 3. Mark policy card as used by effectivePlayerId
      const updatedPolicyCards = currentPolicyCards.map(c => {
        if (c.id === card!.id) {
          return {
            ...c,
            isUsed: true,
            usedByPlayerId: effectivePlayerId,
            usedAtRound: currentSettings.currentRound,
          };
        }
        return c;
      });

      // 4. Record claim in Game History. The owner may differ from the roller;
      // every financial/VP effect is still applied by the selected Player ID.
      const rollerNote = rollerId !== effectivePlayerId ? ` atas hak lemparan dadu ${roller.name}` : '';
      const intervalLabel = formatEconomicInterval(currentSettings.economicIntervalSeconds);
      const claimLogEntry: GameLog = {
        id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        round: currentSettings.currentRound,
        type: 'claim',
        description: `${player.name} berhasil mengklaim ${territory.name} (${territory.category.toUpperCase()}) seharga ${claimCost} GB menggunakan kartu ${card.code}${rollerNote}. Base +${basePoints} VP, +${baseIncome} GB / ${intervalLabel}.`,
        playerId: effectivePlayerId,
        playerName: player.name,
        playerColor: player.color,
        gbChange: -claimCost,
        pointChange: basePoints,
        territoryId,
        cardCode: card.code,
      };

      // 5. Consume exactly this claim right. Other pending claims (including an
      // older player's claim) stay available until they are used or skipped.
      const claimQueue = currentDice.pendingClaims || [];
      const remainingClaims = claimQueue.filter(c => c.id !== authorisedClaim.id);
      const isLegacyClaim = authorisedClaim.id.startsWith('legacy-');
      const isCurrentTurnClaim =
        rollerId === (currentSettings.activePlayerId || currentPlayers[0]?.id) &&
        (isLegacyClaim
          ? (currentDice.hasRolledThisTurn &&
             currentDice.lastRolledByPlayerId === rollerId &&
             (currentDice.lastRolledAtTurn == null || currentDice.lastRolledAtTurn === currentTurnNum))
          : authorisedClaim.turn === currentTurnNum);

      let updatedSettings: GameSettings = currentSettings;
      let updatedDiceState: DiceState;
      const newLogs: GameLog[] = [];

      if (isCurrentTurnClaim) {
        // Only resolving the active turn's own claim advances the turn order.
        const rollerIndex = updatedPlayers.findIndex(p => p.id === rollerId);
        const nextIndex = rollerIndex >= 0 ? (rollerIndex + 1) % updatedPlayers.length : 0;
        const nextPlayer = updatedPlayers[nextIndex] || updatedPlayers[0];
        const nextTurnNum = (currentSettings.currentTurn || 1) + 1;

        updatedSettings = {
          ...currentSettings,
          activePlayerId: nextPlayer.id,
          currentTurn: nextTurnNum,
        };

        updatedDiceState = {
          ...currentDice,
          currentValue: null,
          hasRolledThisTurn: false,
          isRolling: false,
          rollingPlayerId: null,
          lastRolledByPlayerId: null,
          lastRolledAtRound: null,
          lastRolledAtTurn: null,
          turnPhase: 'waiting_roll',
          pendingClaims: remainingClaims,
        };

        newLogs.push({
          id: `log-${Date.now() + 1}-${Math.random().toString(36).substring(2, 6)}`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
          round: currentSettings.currentRound,
          type: 'game_control',
          description: `Giliran #${nextTurnNum}: Sekarang giliran ${nextPlayer.name} (${nextPlayer.color.toUpperCase()}).`,
        });
      } else {
        // An old claim is being resolved while another player is active. Do not
        // touch the active player's roll/turn state or advance twice.
        updatedDiceState = {
          ...currentDice,
          pendingClaims: remainingClaims,
        };
      }

      const updatedLogs: GameLog[] = [claimLogEntry, ...newLogs, ...currentLogs];

      // Update synchronous refs immediately before React state setters
      playersRef.current = updatedPlayers;
      territoriesRef.current = updatedTerritories;
      policyCardsRef.current = updatedPolicyCards;
      logsRef.current = updatedLogs;
      settingsRef.current = updatedSettings;
      diceStateRef.current = updatedDiceState;

      setPlayersState(updatedPlayers);
      setTerritoriesState(updatedTerritories);
      setPolicyCardsState(updatedPolicyCards);
      setLogsState(updatedLogs);
      setSettingsState(updatedSettings);
      setDiceState(updatedDiceState);
      setActivePolicySelectionState(null);

      saveLocalState('pt_players', updatedPlayers);
      saveLocalState('pt_territories', updatedTerritories);
      saveLocalState('pt_policy_cards', updatedPolicyCards);
      saveLocalState('pt_logs', updatedLogs);
      saveLocalState('pt_settings', updatedSettings);
      saveLocalState('pt_dice', updatedDiceState);

      broadcastGameEvent({
        type: 'STATE_SYNC',
        payload: {
          players: updatedPlayers,
          territories: updatedTerritories,
          policyCards: updatedPolicyCards,
          logs: updatedLogs,
          settings: updatedSettings,
          diceState: updatedDiceState,
        }
      });

      return {
        success: true,
        message: `Berhasil mengklaim ${territory.name} untuk ${player.name}! Terpotong ${claimCost} GB (+${basePoints} VP).`
      };
    } finally {
      isClaimingRef.current = false;
    }
  };

  const revokeTerritoryClaim = (territoryId: string, refundGB: boolean = false): { success: boolean; message: string } => {
    takeSnapshot();
    const currentTerritories = getLocalState<Territory[]>('pt_territories', territoriesRef.current) || territoriesRef.current;
    const currentPlayers = getLocalState<Player[]>('pt_players', playersRef.current) || playersRef.current;
    const currentPolicyCards = getLocalState<PolicyCard[]>('pt_policy_cards', policyCardsRef.current) || policyCardsRef.current;

    const territory = currentTerritories.find(t => t.id === territoryId);
    if (!territory) return { success: false, message: 'Territory not found.' };
    if (!territory.ownerId) return { success: false, message: 'Territory is not currently claimed.' };

    const oldOwnerId = territory.ownerId;
    const player = currentPlayers.find(p => p.id === oldOwnerId);
    const refundAmount = refundGB ? territory.claimCost : 0;

    const updatedPlayers = currentPlayers.map(p => {
      if (p.id === oldOwnerId) {
        return {
          ...p,
          budget: p.budget + refundAmount,
          territoryIds: p.territoryIds.filter(id => id !== territoryId)
        };
      }
      return p;
    });

    const updatedTerritories = currentTerritories.map(t => {
      if (t.id === territoryId) {
        return {
          ...t,
          ownerId: null,
          claimedAtRound: null,
          claimedAtTime: undefined,
          activeBonuses: []
        };
      }
      return t;
    });

    const updatedPolicyCards = currentPolicyCards.map(c => {
      if (c.targetTerritoryId === territoryId && c.usedByPlayerId === oldOwnerId) {
        return {
          ...c,
          isUsed: false,
          usedByPlayerId: undefined,
          usedAtRound: undefined
        };
      }
      return c;
    });

    playersRef.current = updatedPlayers;
    territoriesRef.current = updatedTerritories;
    policyCardsRef.current = updatedPolicyCards;
    setPlayersState(updatedPlayers);
    setTerritoriesState(updatedTerritories);
    setPolicyCardsState(updatedPolicyCards);
    saveLocalState('pt_players', updatedPlayers);
    saveLocalState('pt_territories', updatedTerritories);
    saveLocalState('pt_policy_cards', updatedPolicyCards);

    addLog(
      'claim',
      `Territory "${territory.name}" claim by ${player?.name || oldOwnerId} was revoked${refundAmount > 0 ? ` (refunded ${refundAmount} GB)` : ''}.`,
      {
        playerId: oldOwnerId,
        playerName: player?.name,
        playerColor: player?.color,
        gbChange: refundAmount > 0 ? refundAmount : undefined,
        territoryId,
      }
    );

    broadcastGameEvent({
      type: 'STATE_SYNC',
      payload: {
        players: updatedPlayers,
        territories: updatedTerritories,
        policyCards: updatedPolicyCards,
        logs: logsRef.current,
      }
    });

    soundEffects.playClick();
    return { success: true, message: `Revoked claim on ${territory.name}.` };
  };

  const assignTerritoryOwner = (territoryId: string, newOwnerId: string | null) => {
    takeSnapshot();
    const currentTerritories = getLocalState<Territory[]>('pt_territories', territoriesRef.current) || territoriesRef.current;
    const currentPlayers = getLocalState<Player[]>('pt_players', playersRef.current) || playersRef.current;
    const currentSettings = settingsRef.current;

    const terr = currentTerritories.find(t => t.id === territoryId);
    if (!terr) return;
    const oldOwnerId = terr.ownerId;
    const oldPlayer = currentPlayers.find(p => p.id === oldOwnerId);
    const newPlayer = currentPlayers.find(p => p.id === newOwnerId);

    const updatedTerritories = currentTerritories.map(t => {
      if (t.id === territoryId) {
        return {
          ...t,
          ownerId: newOwnerId,
          claimedAtRound: newOwnerId ? (t.claimedAtRound || currentSettings.currentRound) : null,
          claimedAtTime: newOwnerId ? (t.claimedAtTime || new Date().toLocaleTimeString()) : undefined,
        };
      }
      return t;
    });

    const updatedPlayers = currentPlayers.map(p => {
      if (p.id === oldOwnerId && oldOwnerId !== newOwnerId) {
        return { ...p, territoryIds: p.territoryIds.filter(id => id !== territoryId) };
      }
      if (p.id === newOwnerId && !p.territoryIds.includes(territoryId)) {
        return { ...p, territoryIds: [...p.territoryIds, territoryId] };
      }
      return p;
    });

    territoriesRef.current = updatedTerritories;
    playersRef.current = updatedPlayers;
    setTerritoriesState(updatedTerritories);
    setPlayersState(updatedPlayers);
    saveLocalState('pt_territories', updatedTerritories);
    saveLocalState('pt_players', updatedPlayers);

    addLog(
      'claim',
      newOwnerId 
        ? `Territory "${terr.name}" manually assigned to ${newPlayer?.name || newOwnerId} by Host.`
        : `Territory "${terr.name}" ownership cleared (unclaimed) by Host.`,
      {
        playerId: newOwnerId || oldOwnerId || undefined,
        playerName: newPlayer?.name || oldPlayer?.name,
        playerColor: newPlayer?.color || oldPlayer?.color,
        territoryId
      }
    );

    broadcastGameEvent({
      type: 'STATE_SYNC',
      payload: {
        territories: updatedTerritories,
        players: updatedPlayers,
        logs: logsRef.current,
      }
    });
    soundEffects.playClick();
  };

  const updateTerritory = (territoryId: string, updates: Partial<Territory>) => {
    takeSnapshot();
    setTerritoriesState(prev => prev.map(t => t.id === territoryId ? { ...t, ...updates } : t));
  };

  const addTerritoryMarker = (category: TerritoryCategory, x: number, y: number): string => {
    takeSnapshot();
    const config = economyConfig[category] || { basePoints: 5, claimCost: 3, baseIncome: 1 };
    const id = `terr-custom-${Date.now()}`;
    const newTerritory: Territory = {
      id,
      code: `NEW-${Math.floor(100 + Math.random() * 900)}`,
      name: `Custom ${category.toUpperCase()} Zone`,
      category,
      basePoints: config.basePoints,
      claimCost: config.claimCost,
      baseIncome: config.baseIncome,
      x: Math.max(0.02, Math.min(0.98, x)),
      y: Math.max(0.02, Math.min(0.98, y)),
      ownerId: null,
      claimedAtRound: null,
      activeBonuses: [],
    };
    setTerritoriesState(prev => [...prev, newTerritory]);
    soundEffects.playClick();
    return id;
  };

  const deleteTerritoryMarker = (territoryId: string) => {
    takeSnapshot();
    setTerritoriesState(prev => prev.filter(t => t.id !== territoryId));
    soundEffects.playClick();
  };

  // Code Verification
  const verifyCardCode = (rawCode: string) => {
    const cleanInput = rawCode.trim().toUpperCase();
    const normalize = (s: string) => s.replace(/[\s\-_]/g, '').toUpperCase();
    const inputNorm = normalize(cleanInput);

    const matchCode = (cardCode: string) => {
      if (cardCode.toUpperCase() === cleanInput) return true;
      if (normalize(cardCode) === inputNorm) return true;
      const cDigits = cardCode.match(/\d+/)?.[0];
      const inputDigits = cleanInput.match(/\d+/)?.[0];
      const cPrefix = cardCode.replace(/[\d\-_]/g, '').toUpperCase();
      const inputPrefix = cleanInput.replace(/[\d\-_]/g, '').toUpperCase();
      if (cPrefix === inputPrefix && cDigits && inputDigits && parseInt(cDigits, 10) === parseInt(inputDigits, 10)) {
        return true;
      }
      return false;
    };

    // Check policy cards
    const pol = policyCards.find(c => matchCode(c.code));
    if (pol) {
      return { type: 'policy' as const, card: pol, isUsed: pol.isUsed };
    }

    // Check crisis cards
    const cri = crisisCards.find(c => matchCode(c.code));
    if (cri) {
      return { type: 'crisis' as const, card: cri, isUsed: cri.isUsed };
    }

    // Check mission cards
    const mis = missionCards.find(c => matchCode(c.code));
    if (mis) {
      return { type: 'mission' as const, card: mis, isUsed: mis.isUsed };
    }

    // Check opportunity cards
    const opp = opportunityCards.find(c => matchCode(c.code));
    if (opp) {
      return { type: 'opportunity' as const, card: opp, isUsed: opp.isUsed };
    }

    return { type: 'not_found' as const };
  };

  // Crisis Resolution
  const resolveCrisis = (crisisId: string, playerId: string, optionId: 'A' | 'B' | 'C' | 'DECLINE'): { success: boolean; message: string } => {
    if (isResolvingCrisisRef.current) {
      return { success: false, message: 'Proses resolusi Crisis sedang berlangsung.' };
    }

    isResolvingCrisisRef.current = true;
    try {
      const latestPlayers = getLocalState<Player[]>('pt_players', playersRef.current) || playersRef.current;
      const latestCrisisCards = getLocalState<CrisisCard[]>('pt_crisis_cards', crisisCardsRef.current) || crisisCardsRef.current;
      const latestSettings = getLocalState<GameSettings>('pt_settings', settingsRef.current) || settingsRef.current;
      const latestLogs = logsRef.current;

      const crisis = latestCrisisCards.find(c => c.id === crisisId);
      if (!crisis) return { success: false, message: 'Crisis card not found.' };
      const player = latestPlayers.find(p => p.id === playerId);
      if (!player) return { success: false, message: 'Player not found.' };

      if (crisis.isUsed && !crisis.isReusable) {
        return { success: false, message: `Crisis card ${crisis.code} has already been used!` };
      }

      let costGB = 0;
      let rewardGB = 0;
      let pointChange = 0;
      let choiceText = '';

      if (optionId === 'DECLINE') {
        costGB = Number(crisis.declineOption.costGB) || 0;
        rewardGB = Number(crisis.declineOption.rewardGB) || 0;
        pointChange = Number(crisis.declineOption.pointChange) || 0;
        choiceText = `DECLINE ALL: ${crisis.declineOption.text}`;
      } else {
        const opt = crisis.options.find(o => o.id === optionId);
        if (!opt) return { success: false, message: 'Invalid option selected.' };
        costGB = Number(opt.costGB) || 0;
        rewardGB = Number(opt.rewardGB) || 0;
        pointChange = Number(opt.pointChange) || 0;
        choiceText = `Option ${optionId}: ${opt.text}`;
      }

      const netGB = rewardGB - costGB;
      // Check if player has enough GB to pay
      if (costGB > 0 && player.budget < costGB) {
        return {
          success: false,
          message: `Insufficient Government Budget! ${player.name} needs ${costGB} GB, but only has ${player.budget} GB.`
        };
      }

      takeSnapshot();
      soundEffects.playCrisisAlert();

      // Apply effects strictly by Player ID using the shared player.victoryPoints ledger.
      const updatedPlayers = latestPlayers.map(p => {
        if (p.id === playerId) {
          return {
            ...p,
            budget: Math.max(0, (Number(p.budget) || 0) + netGB),
            victoryPoints: (Number(p.victoryPoints) || 0) + pointChange,
          };
        }
        return p;
      });

      const updatedCrisisCards = latestCrisisCards.map(c => {
        if (c.id === crisisId) {
          return {
            ...c,
            isUsed: true,
            usedByPlayerId: playerId,
            selectedOption: optionId,
            usedAtRound: latestSettings.currentRound,
          };
        }
        return c;
      });

      const crisisLog: GameLog = {
        id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        round: latestSettings.currentRound,
        type: 'crisis',
        description: `${player.name} resolved ${crisis.title} (${crisis.code}) selecting ${choiceText}. GB: ${netGB >= 0 ? '+' : ''}${netGB}, VP: ${pointChange >= 0 ? '+' : ''}${pointChange}.`,
        playerId,
        playerName: player.name,
        playerColor: player.color,
        gbChange: netGB,
        pointChange,
        cardCode: crisis.code,
      };
      const updatedLogs = [crisisLog, ...latestLogs];

      playersRef.current = updatedPlayers;
      crisisCardsRef.current = updatedCrisisCards;
      logsRef.current = updatedLogs;
      setPlayersState(updatedPlayers);
      setCrisisCardsState(updatedCrisisCards);
      setLogsState(updatedLogs);
      saveLocalState('pt_players', updatedPlayers);
      saveLocalState('pt_crisis_cards', updatedCrisisCards);
      saveLocalState('pt_logs', updatedLogs);
      broadcastGameEvent({
        type: 'STATE_SYNC',
        payload: { players: updatedPlayers, crisisCards: updatedCrisisCards, logs: updatedLogs }
      });

      return {
        success: true,
        message: `Crisis "${crisis.title}" resolved! Applied: GB ${netGB >= 0 ? '+' : ''}${netGB}, VP ${pointChange >= 0 ? '+' : ''}${pointChange}.`
      };
    } finally {
      isResolvingCrisisRef.current = false;
    }
  };

  // Mission Activation & Completion
  const activateMission = (missionId: string, playerId: string): { success: boolean; message: string } => {
    const latestPlayers = getLocalState<Player[]>('pt_players', playersRef.current) || playersRef.current;
    const latestMissionCards = getLocalState<MissionCard[]>('pt_mission_cards', missionCards) || missionCards;
    const latestSettings = getLocalState<GameSettings>('pt_settings', settingsRef.current) || settingsRef.current;
    const latestLogs = logsRef.current;

    const mission = latestMissionCards.find(m => m.id === missionId);
    if (!mission) return { success: false, message: 'Mission card not found.' };
    const player = latestPlayers.find(p => p.id === playerId);
    if (!player) return { success: false, message: 'Player not found.' };

    if (mission.status === 'completed') {
      return { success: false, message: 'Mission ini sudah diselesaikan.' };
    }
    if (mission.assignedPlayerId && mission.assignedPlayerId !== playerId) {
      const assigned = latestPlayers.find(p => p.id === mission.assignedPlayerId);
      return {
        success: false,
        message: `Mission "${mission.title}" sudah diambil oleh ${assigned?.name || mission.assignedPlayerId}.`
      };
    }
    if (mission.status === 'active' && mission.assignedPlayerId === playerId) {
      return { success: false, message: `Mission "${mission.title}" sudah aktif untuk ${player.name}.` };
    }
    if (mission.isUsed && !mission.isReusable) {
      return { success: false, message: 'Mission card has already been claimed/used!' };
    }

    takeSnapshot();
    soundEffects.playOpportunity();

    const updatedMissionCards = latestMissionCards.map(m => {
      if (m.id === missionId) {
        return {
          ...m,
          status: 'active' as const,
          assignedPlayerId: playerId,
          isUsed: true,
        };
      }
      return m;
    });

    // Add to player active missions
    const newActiveMission = {
      id: mission.id,
      code: mission.code,
      title: mission.title,
      conditionType: mission.conditionType,
      targetCategory: mission.targetCategory,
      targetCount: mission.targetCount,
      targetValue: mission.targetValue,
      rewardPoints: mission.rewardPoints,
      rewardGB: mission.rewardGB,
      status: 'active' as const,
      activatedAtRound: latestSettings.currentRound,
      description: mission.description,
      progressPercent: 0,
    };

    const updatedPlayers = latestPlayers.map(p => {
      if (p.id === playerId) {
        return {
          ...p,
          activeMissions: [...(p.activeMissions || []), newActiveMission],
        };
      }
      return p;
    });

    const missionLog: GameLog = {
      id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      round: latestSettings.currentRound,
      type: 'mission_activated',
      description: `${player.name} activated Mission "${mission.title}" (${mission.code}).`,
      playerId,
      playerName: player.name,
      playerColor: player.color,
      cardCode: mission.code,
    };
    const updatedLogs = [missionLog, ...latestLogs];

    playersRef.current = updatedPlayers;
    logsRef.current = updatedLogs;
    setPlayersState(updatedPlayers);
    setMissionCardsState(updatedMissionCards);
    setLogsState(updatedLogs);
    saveLocalState('pt_players', updatedPlayers);
    saveLocalState('pt_mission_cards', updatedMissionCards);
    saveLocalState('pt_logs', updatedLogs);
    broadcastGameEvent({
      type: 'STATE_SYNC',
      payload: { players: updatedPlayers, missionCards: updatedMissionCards, logs: updatedLogs }
    });

    return {
      success: true,
      message: `Mission "${mission.title}" activated for ${player.name}!`
    };
  };

  const completeMission = (missionId: string, playerId: string): { success: boolean; message: string } => {
    const latestPlayers = getLocalState<Player[]>('pt_players', playersRef.current) || playersRef.current;
    const latestMissionCards = getLocalState<MissionCard[]>('pt_mission_cards', missionCards) || missionCards;
    const latestSettings = getLocalState<GameSettings>('pt_settings', settingsRef.current) || settingsRef.current;
    const latestLogs = logsRef.current;

    const mission = latestMissionCards.find(m => m.id === missionId);
    if (!mission) return { success: false, message: 'Mission not found.' };
    const player = latestPlayers.find(p => p.id === playerId);
    if (!player) return { success: false, message: 'Player not found.' };

    if (mission.assignedPlayerId !== playerId) {
      const assigned = latestPlayers.find(p => p.id === mission.assignedPlayerId);
      return {
        success: false,
        message: `Mission ini bukan milik ${player.name}. Mission sedang dipegang oleh ${assigned?.name || 'pemain lain'}.`
      };
    }
    if (mission.status === 'completed') {
      return { success: false, message: 'Mission ini sudah diselesaikan.' };
    }
    if (!(player.activeMissions || []).some(m => m.id === missionId && m.status === 'active')) {
      return { success: false, message: `Mission "${mission.title}" belum diaktifkan oleh ${player.name}.` };
    }

    takeSnapshot();
    soundEffects.playMissionComplete();

    // Reward the assigned player strictly by ID.
    const updatedPlayers = latestPlayers.map(p => {
      if (p.id === playerId) {
        const updatedMissions = (p.activeMissions || []).map(m => {
          if (m.id === missionId) return { ...m, status: 'completed' as const, progressPercent: 100 };
          return m;
        });
        return {
          ...p,
          budget: p.budget + mission.rewardGB,
          victoryPoints: p.victoryPoints + mission.rewardPoints,
          activeMissions: updatedMissions,
        };
      }
      return p;
    });

    const updatedMissionCards = latestMissionCards.map(m => {
      if (m.id === missionId) {
        return { ...m, status: 'completed' as const };
      }
      return m;
    });

    const missionLog: GameLog = {
      id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      round: latestSettings.currentRound,
      type: 'mission_completed',
      description: `MISSION COMPLETED: ${player.name} completed "${mission.title}"! Received +${mission.rewardPoints} VP and +${mission.rewardGB} GB.`,
      playerId,
      playerName: player.name,
      playerColor: player.color,
      gbChange: mission.rewardGB,
      pointChange: mission.rewardPoints,
      cardCode: mission.code,
    };
    const updatedLogs = [missionLog, ...latestLogs];

    playersRef.current = updatedPlayers;
    logsRef.current = updatedLogs;
    setPlayersState(updatedPlayers);
    setMissionCardsState(updatedMissionCards);
    setLogsState(updatedLogs);
    saveLocalState('pt_players', updatedPlayers);
    saveLocalState('pt_mission_cards', updatedMissionCards);
    saveLocalState('pt_logs', updatedLogs);
    broadcastGameEvent({
      type: 'STATE_SYNC',
      payload: { players: updatedPlayers, missionCards: updatedMissionCards, logs: updatedLogs }
    });

    return {
      success: true,
      message: `Mission completed! Awarded +${mission.rewardPoints} VP and +${mission.rewardGB} GB to ${player.name}.`
    };
  };

  // Opportunity Activation
  const activateOpportunity = (
    opportunityId: string, 
    playerId: string,
    targetTerritoryId?: string
  ): { success: boolean; message: string } => {
    const latestPlayers = getLocalState<Player[]>('pt_players', playersRef.current) || playersRef.current;
    const latestTerritories = getLocalState<Territory[]>('pt_territories', territoriesRef.current) || territoriesRef.current;
    const latestOpportunityCards = getLocalState<OpportunityCard[]>('pt_opp_cards', opportunityCards) || opportunityCards;
    const latestSettings = getLocalState<GameSettings>('pt_settings', settingsRef.current) || settingsRef.current;
    const latestLogs = logsRef.current;

    const opp = latestOpportunityCards.find(o => o.id === opportunityId);
    if (!opp) return { success: false, message: 'Kartu Opportunity tidak ditemukan.' };
    const player = latestPlayers.find(p => p.id === playerId);
    if (!player) return { success: false, message: 'Pemain tidak ditemukan.' };

    if (opp.isUsed && !opp.isReusable) {
      return { success: false, message: 'Kartu Opportunity ini sudah digunakan sebelumnya!' };
    }

    // Strategic Investment cards (OPP-01, OPP-04, OPP-07, OPP-08) require at least 1 claimed territory owned by this player
    const prerequisiteCheck = validateStrategicInvestmentPrerequisite(opp, latestTerritories, playerId);
    if (!prerequisiteCheck.valid) {
      return {
        success: false,
        message: prerequisiteCheck.message!
      };
    }

    if (opp.costGB > 0 && player.budget < opp.costGB) {
      return {
        success: false,
        message: `Saldo GB tidak mencukupi! ${player.name} memerlukan ${opp.costGB} GB untuk mengaktifkan kartu ini, tetapi hanya memiliki ${player.budget} GB.`
      };
    }

    // 1. Validation for category-specific Opportunity (Logo Wilayah)
    let targetTerritory: Territory | undefined;
    if (opp.targetCategory) {
      if (!targetTerritoryId) {
        return {
          success: false,
          message: `Kartu ini memiliki logo kategori ${opp.targetCategory.toUpperCase()}. Anda wajib memilih satu wilayah milik Anda dengan kategori yang sama!`
        };
      }
      targetTerritory = latestTerritories.find(t => t.id === targetTerritoryId);
      if (!targetTerritory) {
        return { success: false, message: 'Wilayah sasaran yang dipilih tidak ditemukan.' };
      }
      if (targetTerritory.ownerId !== playerId) {
        return {
          success: false,
          message: `Wilayah "${targetTerritory.name}" bukan milik ${player.name}! Kartu hanya boleh diterapkan pada 1 wilayah milik pemain sendiri.`
        };
      }
      if (targetTerritory.category !== opp.targetCategory) {
        return {
          success: false,
          message: `Kategori wilayah "${targetTerritory.name}" (${targetTerritory.category.toUpperCase()}) tidak cocok dengan logo kartu (${opp.targetCategory.toUpperCase()})!`
        };
      }
    }

    takeSnapshot();
    soundEffects.playOpportunity();

    // 2. Financial & VP changes
    const netImmediateGB = (opp.immediateGB || 0) - opp.costGB;
    const immediateVP = opp.immediatePoints || 0;
    const isPerm = opp.isPermanent || opp.durationCycles === 0;

    // 3. Create active opportunity record
    const newActiveOpp: ActiveOpportunity = {
      id: `${opp.id}-${Date.now()}`,
      code: opp.code,
      title: opp.title,
      recurringGB: opp.recurringGB || 0,
      remainingCycles: isPerm ? 0 : opp.durationCycles,
      isPermanent: isPerm,
      targetCategory: opp.targetCategory,
      targetTerritoryId: targetTerritory?.id,
      targetTerritoryName: targetTerritory?.name,
      activatedAtRound: latestSettings.currentRound,
      description: opp.description,
    };

    // 4. Update player state strictly by Player ID.
    const updatedPlayers = latestPlayers.map(p => {
      if (p.id === playerId) {
        return {
          ...p,
          budget: p.budget + netImmediateGB,
          victoryPoints: p.victoryPoints + immediateVP,
          activeOpportunities: (opp.recurringGB > 0 || isPerm || targetTerritory)
            ? [...(p.activeOpportunities || []), newActiveOpp]
            : (p.activeOpportunities || []),
        };
      }
      return p;
    });

    // 5. If card targeted a single territory, attach bonus to ONLY that single territory
    let updatedTerritories = latestTerritories;
    if (targetTerritory) {
      updatedTerritories = latestTerritories.map(t => {
        if (t.id === targetTerritory!.id) {
          const newBonus: TerritoryBonus = {
            id: `bonus-${opp.id}-${Date.now()}`,
            sourceCardCode: opp.code,
            sourceTitle: opp.title,
            incomeBonus: opp.recurringGB || 0,
            pointBonus: 0,
            description: `Opportunity: ${opp.title}`,
            durationCycles: opp.durationCycles,
            remainingCycles: isPerm ? 0 : opp.durationCycles,
            isPermanent: isPerm,
          };
          return {
            ...t,
            activeBonuses: [...(t.activeBonuses || []), newBonus],
          };
        }
        return t;
      });
    }

    // 6. Mark card as used by the selected Player ID.
    const updatedOpportunityCards = latestOpportunityCards.map(o => {
      if (o.id === opportunityId) {
        return {
          ...o,
          isUsed: true,
          assignedPlayerId: playerId,
        };
      }
      return o;
    });

    // 7. Add log to Game History
    const targetDesc = targetTerritory 
      ? ` pada 1 wilayah: "${targetTerritory.name}" (${opp.targetCategory?.toUpperCase()})` 
      : ' (Skala Umum Seluruh Wilayah Pemain)';

    let effectSummary = `Biaya: ${opp.costGB > 0 ? `-${opp.costGB} GB` : '0 GB'}, VP: +${immediateVP}`;
    if (opp.recurringGB > 0) {
      effectSummary += `, Pendapatan: +${opp.recurringGB} GB/putaran (${isPerm ? 'Permanen' : `${opp.durationCycles} putaran`})`;
    }

    const opportunityLog: GameLog = {
      id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      round: latestSettings.currentRound,
      type: 'opportunity',
      description: `${player.name} menggunakan Opportunity "${opp.title}" (${opp.code})${targetDesc}. ${effectSummary}.`,
      playerId,
      playerName: player.name,
      playerColor: player.color,
      gbChange: netImmediateGB,
      pointChange: immediateVP,
      cardCode: opp.code,
      territoryId: targetTerritory?.id,
    };
    const updatedLogs = [opportunityLog, ...latestLogs];

    playersRef.current = updatedPlayers;
    territoriesRef.current = updatedTerritories;
    logsRef.current = updatedLogs;
    setPlayersState(updatedPlayers);
    setTerritoriesState(updatedTerritories);
    setOpportunityCardsState(updatedOpportunityCards);
    setLogsState(updatedLogs);
    saveLocalState('pt_players', updatedPlayers);
    saveLocalState('pt_territories', updatedTerritories);
    saveLocalState('pt_opp_cards', updatedOpportunityCards);
    saveLocalState('pt_logs', updatedLogs);
    broadcastGameEvent({
      type: 'STATE_SYNC',
      payload: {
        players: updatedPlayers,
        territories: updatedTerritories,
        opportunityCards: updatedOpportunityCards,
        logs: updatedLogs,
      }
    });

    return {
      success: true,
      message: `Opportunity "${opp.title}" berhasil diaktifkan untuk ${player.name}${targetDesc}! Saldo GB ${netImmediateGB >= 0 ? '+' : ''}${netImmediateGB}, VP +${immediateVP}.`
    };
  };

  // Modals
  const openModal = (modalName: string, data?: any) => {
    setActiveModal(modalName);
    setActiveModalData(data || null);
    soundEffects.playClick();
  };

  const closeModal = () => {
    setActiveModal(null);
    setActiveModalData(null);
  };

  const toggleSound = () => {
    const nextVal = !settings.soundEnabled;
    setSettingsState(s => ({ ...s, soundEnabled: nextVal }));
    soundEffects.enabled = nextVal;
    if (nextVal) soundEffects.playClick();
  };

  // Admin CRUD
  const updatePolicyCard = (id: string, updates: Partial<PolicyCard>) => {
    takeSnapshot();
    setPolicyCardsState(prev => prev.map(c => c.id === id ? { ...c, ...updates } : c));
  };

  const updateCrisisCard = (id: string, updates: Partial<CrisisCard>) => {
    takeSnapshot();
    const updated = crisisCardsRef.current.map(c => c.id === id ? { ...c, ...updates } : c);
    crisisCardsRef.current = updated;
    setCrisisCardsState(updated);
    saveLocalState('pt_crisis_cards', updated);
    broadcastGameEvent({ type: 'STATE_SYNC', payload: { crisisCards: updated } });
  };

  const updateMissionCard = (id: string, updates: Partial<MissionCard>) => {
    takeSnapshot();
    setMissionCardsState(prev => prev.map(c => c.id === id ? { ...c, ...updates } : c));
  };

  const updateOpportunityCard = (id: string, updates: Partial<OpportunityCard>) => {
    takeSnapshot();
    setOpportunityCardsState(prev => prev.map(c => c.id === id ? { ...c, ...updates } : c));
  };

  const resetDeckCards = (deckType: 'policy' | 'crisis' | 'mission' | 'opportunity') => {
    takeSnapshot();
    if (deckType === 'policy') {
      setPolicyCardsState(prev => prev.map(c => ({ ...c, isUsed: false, usedByPlayerId: undefined, usedAtRound: undefined })));
    } else if (deckType === 'crisis') {
      const updated = crisisCardsRef.current.map(c => ({ ...c, isUsed: false, usedByPlayerId: undefined, selectedOption: undefined, usedAtRound: undefined }));
      crisisCardsRef.current = updated;
      setCrisisCardsState(updated);
      saveLocalState('pt_crisis_cards', updated);
      broadcastGameEvent({ type: 'STATE_SYNC', payload: { crisisCards: updated } });
    } else if (deckType === 'mission') {
      setMissionCardsState(prev => prev.map(c => ({ ...c, status: 'available', assignedPlayerId: undefined, isUsed: false })));
    } else if (deckType === 'opportunity') {
      setOpportunityCardsState(prev => prev.map(c => ({ ...c, isUsed: false, assignedPlayerId: undefined })));
    }
    addLog('game_control', `Reset ${deckType.toUpperCase()} deck cards to available.`);
    soundEffects.playClick();
  };

  const updateCardImage = async (deckType: 'policy' | 'crisis' | 'mission' | 'opportunity', cardId: string, dataUrl: string) => {
    takeSnapshot();
    await saveImageToDB(`card_${cardId}`, dataUrl);
    if (deckType === 'policy') {
      setPolicyCardsState(prev => prev.map(c => c.id === cardId ? { ...c, image: dataUrl } : c));
    } else if (deckType === 'crisis') {
      setCrisisCardsState(prev => prev.map(c => c.id === cardId ? { ...c, image: dataUrl } : c));
    } else if (deckType === 'mission') {
      setMissionCardsState(prev => prev.map(c => c.id === cardId ? { ...c, image: dataUrl } : c));
    } else if (deckType === 'opportunity') {
      setOpportunityCardsState(prev => prev.map(c => c.id === cardId ? { ...c, image: dataUrl } : c));
    }
    soundEffects.playClick();
  };

  const updateEconomyConfig = (updates: Partial<EconomyConfig>) => {
    takeSnapshot();
    const updatedEconomy = { ...economyConfigRef.current, ...updates };
    economyConfigRef.current = updatedEconomy;
    setEconomyConfigState(updatedEconomy);
    saveLocalState('pt_economy', updatedEconomy);
    broadcastGameEvent({
      type: 'STATE_SYNC',
      payload: { economyConfig: updatedEconomy },
    });
  };

  const updateGameSettings = (updates: Partial<GameSettings>) => {
    takeSnapshot();
    const updatedSettings = { ...settingsRef.current, ...updates };
    settingsRef.current = updatedSettings;
    setSettingsState(updatedSettings);
  };

  // Image assets
  const setCustomMapImage = async (dataUrl: string) => {
    takeSnapshot();
    await saveImageToDB('custom_map', dataUrl);
    setSettingsState(s => ({ ...s, boardMapImage: dataUrl }));
  };

  const setCustomCardBack = async (type: 'policy' | 'event', dataUrl: string) => {
    takeSnapshot();
    const key = type === 'policy' ? 'policy_back' : 'event_back';
    await saveImageToDB(key, dataUrl);
    setSettingsState(s => ({
      ...s,
      [type === 'policy' ? 'policyBackImage' : 'eventBackImage']: dataUrl
    }));
  };

  // Recover if diceState was persisted with isRolling: true (e.g. page refreshed mid-roll)
  useEffect(() => {
    if (!diceState.isRolling || isRollingRef.current) return;
    const recoveryTimer = setTimeout(() => {
      if (!isRollingRef.current && diceStateRef.current.isRolling) {
        const recovered: DiceState = {
          ...diceStateRef.current,
          isRolling: false,
          rollingPlayerId: null,
          turnPhase: diceStateRef.current.hasRolledThisTurn ? 'claim_pending' : 'waiting_roll',
        };
        diceStateRef.current = recovered;
        setDiceState(recovered);
        saveLocalState('pt_dice', recovered);
      }
    }, 2000);
    return () => clearTimeout(recoveryTimer);
  }, [diceState.isRolling]);

  // Dice System & Turn Management
  const rollDice = async (playerId?: string): Promise<number> => {
    const currentSettings = getLocalState<GameSettings>('pt_settings', settingsRef.current) || settingsRef.current;
    const currentPlayers = getLocalState<Player[]>('pt_players', playersRef.current) || playersRef.current;
    const currentDice = getLocalState<DiceState>('pt_dice', diceStateRef.current) || diceStateRef.current;
    const currentDeviceId = devicePlayerIdRef.current;

    if (currentSettings.status !== 'active') {
      throw new Error('Pertandingan belum aktif. Silakan mulai game terlebih dahulu.');
    }

    if (isRollingRef.current || currentDice.isRolling) {
      return currentDice.currentValue || 1;
    }

    const currentActive = currentPlayers.find(p => p.id === (currentSettings.activePlayerId || currentPlayers[0]?.id)) || currentPlayers[0] || INITIAL_PLAYERS[0];
    if (!currentActive) {
      throw new Error('Pemain aktif tidak ditemukan.');
    }

    if (currentDeviceId !== 'all' && currentDeviceId !== currentActive.id) {
      throw new Error(`Bukan giliran perangkat ini. Giliran saat ini milik ${currentActive.name} (${currentActive.color.toUpperCase()}).`);
    }

    if (playerId && playerId !== currentActive.id) {
      throw new Error(`Bukan giliran Anda. Giliran saat ini milik ${currentActive.name} (${currentActive.color.toUpperCase()}).`);
    }

    const currentTurnNum = currentSettings.currentTurn || 1;
    const currentRoundNum = currentSettings.currentRound || 1;
    const currentTurnClaim = getCurrentTurnPendingClaim(
      currentDice,
      currentActive.id,
      currentTurnNum
    );

    if (
      currentTurnClaim ||
      (currentDice.hasRolledThisTurn && currentDice.lastRolledByPlayerId === currentActive.id) ||
      (currentDice.lastRolledAtTurn === currentTurnNum && currentDice.lastRolledByPlayerId === currentActive.id)
    ) {
      throw new Error(`${currentActive.name} sudah melakukan lemparan dadu pada giliran ini. Klaim wilayah atau oper giliran terlebih dahulu.`);
    }

    isRollingRef.current = true;
    const rollToken = `roll-${currentActive.id}-${currentTurnNum}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    activeRollTokenRef.current = rollToken;
    takeSnapshot();

    try {
      // 1. Clear any stale currentValue, enter rolling animation state, and lock roller identity
      const rollingDiceState: DiceState = {
        ...currentDice,
        currentValue: null,
        hasRolledThisTurn: false,
        isRolling: true,
        rollingPlayerId: currentActive.id,
        turnPhase: 'rolling',
      };
      diceStateRef.current = rollingDiceState;
      setDiceState(rollingDiceState);
      saveLocalState('pt_dice', rollingDiceState);
      broadcastGameEvent({
        type: 'DICE_START_ROLL',
        payload: {
          playerId: currentActive.id,
          turn: currentTurnNum,
          round: currentRoundNum,
        }
      });
      soundEffects.playDiceRoll();

      // 2. Fresh unbiased random number generator (1 to 6) for every single roll
      const rollValue = rollDieValue();

      // 3. Animation duration delay (850ms) to allow dice roll animation to play out
      await new Promise(resolve => setTimeout(resolve, 850));

      if (settingsRef.current.status !== 'active' || activeRollTokenRef.current !== rollToken) {
        return diceStateRef.current.currentValue ?? rollValue;
      }

      const latestDice = getLocalState<DiceState>('pt_dice', diceStateRef.current) || diceStateRef.current;
      const latestLogs = logsRef.current;

      const newLog: DiceRollLog = {
        id: `dice-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        playerId: currentActive.id,
        playerName: currentActive.name,
        playerColor: currentActive.color,
        value: rollValue,
        round: currentRoundNum,
        turn: currentTurnNum,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      };

      const pendingClaim: PendingClaim = {
        id: `claim-${currentActive.id}-${currentTurnNum}-${Date.now()}`,
        playerId: currentActive.id,
        diceValue: rollValue,
        round: currentRoundNum,
        turn: currentTurnNum,
        createdAt: new Date().toISOString(),
      };

      const updatedDiceState: DiceState = {
        ...latestDice,
        currentValue: rollValue,
        isRolling: false,
        rollingPlayerId: null,
        lastRolledByPlayerId: currentActive.id,
        lastRolledAtRound: currentRoundNum,
        lastRolledAtTurn: currentTurnNum,
        hasRolledThisTurn: true,
        turnPhase: 'claim_pending',
        pendingClaims: [
          ...(latestDice.pendingClaims || []).filter(
            c => !(c.playerId === currentActive.id && c.turn === currentTurnNum)
          ),
          pendingClaim,
        ],
        history: [newLog, ...(latestDice.history || [])].slice(0, 50),
      };

      const diceLogEntry: GameLog = {
        id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        round: currentRoundNum,
        type: 'dice_roll',
        description: `${currentActive.name} melempar dadu dan mendapatkan angka [${rollValue}] pada Giliran #${currentTurnNum}.`,
        playerId: currentActive.id,
        playerName: currentActive.name,
        playerColor: currentActive.color,
        diceValue: rollValue,
      };
      const updatedLogs = [diceLogEntry, ...latestLogs];

      diceStateRef.current = updatedDiceState;
      logsRef.current = updatedLogs;
      setDiceState(updatedDiceState);
      setLogsState(updatedLogs);
      saveLocalState('pt_dice', updatedDiceState);
      saveLocalState('pt_logs', updatedLogs);

      broadcastGameEvent({
        type: 'DICE_ROLLED',
        payload: {
          diceState: updatedDiceState,
          rollLog: newLog,
          activePlayerId: currentActive.id,
          currentTurn: currentTurnNum,
          currentRound: currentRoundNum,
          logs: updatedLogs,
        }
      });

      soundEffects.playDiceLand();
      return rollValue;
    } finally {
      if (activeRollTokenRef.current === rollToken) {
        activeRollTokenRef.current = null;
      }
      isRollingRef.current = false;
    }
  };

  const nextTurn = () => {
    const currentPlayers = getLocalState<Player[]>('pt_players', playersRef.current) || playersRef.current;
    const currentSettings = getLocalState<GameSettings>('pt_settings', settingsRef.current) || settingsRef.current;
    const currentDice = getLocalState<DiceState>('pt_dice', diceStateRef.current) || diceStateRef.current;
    const currentDeviceId = devicePlayerIdRef.current;

    if (currentSettings.status !== 'active') return;
    if (currentPlayers.length === 0) return;
    // Do not allow turn switch while dice animation is running.
    if (isRollingRef.current || currentDice.isRolling) return;

    const currentOwnerId = currentSettings.activePlayerId || currentPlayers[0]?.id;
    const currentTurnNum = currentSettings.currentTurn || 1;
    const activeClaim = getCurrentTurnPendingClaim(currentDice, currentOwnerId, currentTurnNum);
    // The active player must roll on this turn before passing.
    if (!currentDice.hasRolledThisTurn && !activeClaim) return;

    // Prevent other player devices from skipping the active player's turn.
    if (currentDeviceId !== 'all' && currentDeviceId !== currentOwnerId) return;

    takeSnapshot();
    const currentIndex = currentPlayers.findIndex(p => p.id === currentOwnerId);
    const nextIndex = currentIndex >= 0 ? (currentIndex + 1) % currentPlayers.length : 0;
    const nextPlayer = currentPlayers[nextIndex];
    const nextTurnNum = (currentSettings.currentTurn || 1) + 1;

    const updatedSettings: GameSettings = {
      ...currentSettings,
      activePlayerId: nextPlayer.id,
      currentTurn: nextTurnNum,
    };

    // Pending claims intentionally survive the turn change so the previous
    // player can still claim after "next turn" is pressed.
    const updatedDiceState: DiceState = {
      ...currentDice,
      currentValue: null,
      lastRolledByPlayerId: null,
      lastRolledAtRound: null,
      lastRolledAtTurn: null,
      hasRolledThisTurn: false,
      isRolling: false,
      rollingPlayerId: null,
      turnPhase: 'waiting_roll',
      pendingClaims: currentDice.pendingClaims || [],
    };

    const turnLogEntry: GameLog = {
      id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      round: currentSettings.currentRound,
      type: 'game_control',
      description: `Giliran #${nextTurnNum}: Sekarang giliran ${nextPlayer.name} (${nextPlayer.color.toUpperCase()}).`,
    };
    const updatedLogs = [turnLogEntry, ...logsRef.current];

    settingsRef.current = updatedSettings;
    diceStateRef.current = updatedDiceState;
    logsRef.current = updatedLogs;
    setSettingsState(updatedSettings);
    setDiceState(updatedDiceState);
    setLogsState(updatedLogs);
    saveLocalState('pt_settings', updatedSettings);
    saveLocalState('pt_dice', updatedDiceState);
    saveLocalState('pt_logs', updatedLogs);
    setActivePolicySelectionState(null);

    broadcastGameEvent({
      type: 'TURN_CHANGED',
      payload: {
        activePlayerId: nextPlayer.id,
        currentTurn: nextTurnNum,
        currentRound: currentSettings.currentRound,
        diceState: updatedDiceState,
        logs: updatedLogs,
      }
    });

    soundEffects.playClick();
  };

  const setActiveTurnPlayer = (playerId: string) => {
    const currentPlayers = getLocalState<Player[]>('pt_players', playersRef.current) || playersRef.current;
    const currentSettings = getLocalState<GameSettings>('pt_settings', settingsRef.current) || settingsRef.current;
    const currentDice = getLocalState<DiceState>('pt_dice', diceStateRef.current) || diceStateRef.current;
    const currentDeviceId = devicePlayerIdRef.current;

    // Prevent switching turn mid-roll. Existing claims are preserved and do
    // not block manual turn control.
    if (isRollingRef.current || currentDice.isRolling) return;

    const currentActiveId = currentSettings.activePlayerId || currentPlayers[0]?.id;
    if (currentDeviceId !== 'all' && currentDeviceId !== currentActiveId) return;

    const target = currentPlayers.find(p => p.id === playerId);
    if (!target) return;
    takeSnapshot();
    const nextTurnNum =
      target.id !== currentActiveId
        ? (currentSettings.currentTurn || 1) + 1
        : (currentSettings.currentTurn || 1);

    const updatedSettings: GameSettings = {
      ...currentSettings,
      activePlayerId: target.id,
      currentTurn: nextTurnNum,
    };

    const updatedDiceState: DiceState = {
      ...currentDice,
      currentValue: null,
      lastRolledByPlayerId: null,
      lastRolledAtRound: null,
      lastRolledAtTurn: null,
      hasRolledThisTurn: false,
      isRolling: false,
      rollingPlayerId: null,
      turnPhase: 'waiting_roll',
      pendingClaims: currentDice.pendingClaims || [],
    };

    const turnLogEntry: GameLog = {
      id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      round: currentSettings.currentRound,
      type: 'game_control',
      description: `Host mengatur giliran aktif ke ${target.name} (${target.color.toUpperCase()}).`,
    };
    const updatedLogs = [turnLogEntry, ...logsRef.current];

    settingsRef.current = updatedSettings;
    diceStateRef.current = updatedDiceState;
    logsRef.current = updatedLogs;
    setSettingsState(updatedSettings);
    setDiceState(updatedDiceState);
    setLogsState(updatedLogs);
    saveLocalState('pt_settings', updatedSettings);
    saveLocalState('pt_dice', updatedDiceState);
    saveLocalState('pt_logs', updatedLogs);
    if (target.id !== currentActiveId) {
      setActivePolicySelectionState(null);
    }

    broadcastGameEvent({
      type: 'TURN_CHANGED',
      payload: {
        activePlayerId: target.id,
        currentTurn: nextTurnNum,
        currentRound: currentSettings.currentRound,
        diceState: updatedDiceState,
        logs: updatedLogs,
      }
    });

    soundEffects.playClick();
  };

  // Explicitly discard one dice claim without touching the other pending
  // claims or the active player's turn.
  const skipPendingClaim = (claimId?: string) => {
    const currentSettings = getLocalState<GameSettings>('pt_settings', settingsRef.current) || settingsRef.current;
    const currentDice = getLocalState<DiceState>('pt_dice', diceStateRef.current) || diceStateRef.current;
    const currentPlayers = getLocalState<Player[]>('pt_players', playersRef.current) || playersRef.current;
    const currentDeviceId = devicePlayerIdRef.current;

    if (currentDice.isRolling || isRollingRef.current) return;

    const queue = currentDice.pendingClaims || [];
    const activeId = currentSettings.activePlayerId || currentPlayers[0]?.id;
    const claim = claimId
      ? queue.find(c => c.id === claimId)
      : (queue.find(c => c.playerId === activeId) || queue[0]);

    if (!claim) return;
    if (currentDeviceId !== 'all' && currentDeviceId !== claim.playerId && currentDeviceId !== activeId) return;

    takeSnapshot();
    const remainingClaims = queue.filter(c => c.id !== claim.id);
    const currentTurnNum = currentSettings.currentTurn || 1;
    const isActiveClaim = claim.playerId === activeId && claim.turn === currentTurnNum && (
      currentDice.hasRolledThisTurn ||
      currentDice.lastRolledByPlayerId === claim.playerId
    );

    const updatedDiceState: DiceState = {
      ...currentDice,
      pendingClaims: remainingClaims,
      ...(isActiveClaim ? {
        currentValue: null,
        lastRolledByPlayerId: null,
        lastRolledAtRound: null,
        lastRolledAtTurn: null,
        hasRolledThisTurn: false,
        isRolling: false,
        rollingPlayerId: null,
        turnPhase: 'waiting_roll' as const,
      } : {}),
    };

    const claimPlayer = currentPlayers.find(p => p.id === claim.playerId);
    const skipLog: GameLog = {
      id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      round: currentSettings.currentRound,
      type: 'game_control',
      description: `Hak klaim dadu ${claimPlayer?.name || claim.playerId} (angka ${claim.diceValue}, giliran #${claim.turn}) dilewati.`,
    };
    const updatedLogs = [skipLog, ...logsRef.current];

    diceStateRef.current = updatedDiceState;
    logsRef.current = updatedLogs;
    setDiceState(updatedDiceState);
    setLogsState(updatedLogs);
    saveLocalState('pt_dice', updatedDiceState);
    saveLocalState('pt_logs', updatedLogs);
    if (activePolicySelection && activePolicySelection.claimId === claim.id) {
      setActivePolicySelectionState(null);
    }
    broadcastGameEvent({
      type: 'STATE_SYNC',
      payload: { diceState: updatedDiceState, logs: updatedLogs }
    });
    soundEffects.playClick();
  };

  // Export / Import
  const exportGameState = (): string => {
    return JSON.stringify({
      version: '1.0.0',
      exportedAt: new Date().toISOString(),
      players,
      territories,
      policyCards,
      crisisCards,
      missionCards,
      opportunityCards,
      logs,
      settings,
      economyConfig,
      diceState,
    }, null, 2);
  };

  const importGameState = (jsonStr: string): boolean => {
    try {
      const data = JSON.parse(jsonStr);
      if (!data.players || !data.territories) return false;
      takeSnapshot();
      isRollingRef.current = false;
      activeRollTokenRef.current = null;
      if (data.players) {
        playersRef.current = data.players;
        setPlayersState(data.players);
        saveLocalState('pt_players', data.players);
      }
      if (data.territories) {
        territoriesRef.current = data.territories;
        setTerritoriesState(data.territories);
        saveLocalState('pt_territories', data.territories);
      }
      if (data.policyCards) {
        policyCardsRef.current = data.policyCards;
        setPolicyCardsState(data.policyCards);
        saveLocalState('pt_policy_cards', data.policyCards);
      }
      if (data.crisisCards) {
        crisisCardsRef.current = data.crisisCards;
        setCrisisCardsState(data.crisisCards);
        saveLocalState('pt_crisis_cards', data.crisisCards);
      }
      if (data.missionCards) {
        setMissionCardsState(data.missionCards);
        saveLocalState('pt_mission_cards', data.missionCards);
      }
      if (data.opportunityCards) {
        setOpportunityCardsState(data.opportunityCards);
        saveLocalState('pt_opp_cards', data.opportunityCards);
      }
      if (data.logs) {
        logsRef.current = data.logs;
        setLogsState(data.logs);
        saveLocalState('pt_logs', data.logs);
      }
      if (data.settings) {
        settingsRef.current = data.settings;
        setSettingsState(data.settings);
        saveLocalState('pt_settings', data.settings);
      }
      if (data.economyConfig) {
        economyConfigRef.current = data.economyConfig;
        setEconomyConfigState(data.economyConfig);
        saveLocalState('pt_economy', data.economyConfig);
      }
      if (data.diceState) {
        const sanitizedDice: DiceState = {
          ...data.diceState,
          isRolling: false,
          rollingPlayerId: null,
        };
        diceStateRef.current = sanitizedDice;
        setDiceState(sanitizedDice);
        saveLocalState('pt_dice', sanitizedDice);
      }
      addLog('game_control', 'Imported game state from backup file.');
      return true;
    } catch (e) {
      console.error('Import failed', e);
      return false;
    }
  };

  return (
    <GameContext.Provider value={{
      players,
      territories,
      policyCards,
      crisisCards,
      missionCards,
      opportunityCards,
      logs,
      settings,
      economyConfig,
      latestIncomeSummary,
      activeModal,
      activeModalData,
      undoAvailable: undoHistory.length > 0,

      // Turn & Dice
      activePolicySelection,
      setActivePolicySelection,
      clearActivePolicySelection,
      activePlayer,
      claimTurnPlayer,
      pendingClaims,
      activePendingClaim,
      isTurnLocked,
      devicePlayerId,
      setDevicePlayerId,
      diceState,
      rollDice,
      nextTurn,
      setActiveTurnPlayer,
      skipPendingClaim,

      setPlayers: setPlayersState,
      updatePlayer,
      adjustPlayerBudget,
      adjustPlayerVP,
      addPlayer,
      removePlayer,

      startGame,
      pauseGame,
      resumeGame,
      endGame,
      resetGame,

      triggerEconomicRound,
      resetEconomicTimer,
      setEconomicInterval,
      closeIncomeSummary,

      claimTerritory,
      revokeTerritoryClaim,
      assignTerritoryOwner,
      updateTerritory,
      addTerritoryMarker,
      deleteTerritoryMarker,

      verifyCardCode,
      resolveCrisis,
      activateMission,
      completeMission,
      activateOpportunity,

      updatePolicyCard,
      updateCrisisCard,
      updateMissionCard,
      updateOpportunityCard,
      resetDeckCards,
      updateCardImage,
      updateEconomyConfig,
      updateGameSettings,

      openModal,
      closeModal,
      undoLastAction,
      toggleSound,

      setCustomMapImage,
      setCustomCardBack,
      exportGameState,
      importGameState,

      calculatePlayerIncome,
      calculatePlayerVictoryPoints,
    }}>
      {children}
    </GameContext.Provider>
  );
};

export const useGame = () => {
  const context = useContext(GameContext);
  if (!context) {
    throw new Error('useGame must be used within a GameProvider');
  }
  return context;
};
