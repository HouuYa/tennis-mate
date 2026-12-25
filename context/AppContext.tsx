import React, { createContext, useContext, useEffect, useMemo, useState, ReactNode, PropsWithChildren } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { Player, Match, AppState, FeedMessage } from '../types';
import { APP_STORAGE_KEY, INITIAL_PLAYERS } from '../constants';
import { generateNextMatch, generateSessionSchedule } from '../utils/matchmaking';
import { recalculatePlayerStats } from '../utils/statsUtils';
import { DataService } from '../services/DataService';
import { LocalDataService } from '../services/LocalDataService';
import { SupabaseDataService } from '../services/SupabaseDataService';
import { GoogleSheetsDataService, isSheetMatch } from '../services/GoogleSheetsDataService';
import { buildShareLink } from '../utils/shareLink';
import {
  SessionDraft, SHEETS_DRAFT_KEY, cloudDraftKey, getUnsavedMatches, markSaved, mergeDraft, pruneCloudDrafts, readDraft, writeDraft
} from '../utils/sessionDraft';

interface AppContextType {
  players: Player[];
  matches: Match[];
  feed: FeedMessage[];
  activeMatch: Match | null;
  mode: 'LOCAL' | 'CLOUD' | 'GOOGLE_SHEETS' | null;
  switchMode: (mode: 'LOCAL' | 'CLOUD' | 'GOOGLE_SHEETS') => void;
  startCloudSession: (location?: string, playedAt?: string) => Promise<void>;
  loadCloudSession: (sessionId: string) => Promise<void>;

  // Google Sheets specific methods
  setGoogleSheetsUrl: (url: string) => Promise<void>;
  testGoogleSheetsConnection: () => Promise<boolean>;
  loadGoogleSheetsData: () => Promise<void>;
  getGoogleSheetsUrl: () => string | null;

  addPlayer: (name: string, fromDB?: Player) => Promise<void>;
  getAllPlayers: () => Promise<Player[]>;
  updatePlayerName: (id: string, name: string) => void;
  reorderPlayers: (fromIndex: number, toIndex: number) => void;
  shufflePlayers: () => void;
  togglePlayerActive: (id: string) => void;
  deletePlayer: (id: string) => boolean;
  createNextMatch: () => boolean;
  generateSchedule: (count: number, overwrite?: boolean) => void;
  finishMatch: (matchId: string, scoreA: number, scoreB: number) => void;
  undoFinishMatch: (matchId: string) => void;
  updateMatchScore: (matchId: string, scoreA: number, scoreB: number) => void;
  deleteMatch: (matchId: string) => void;
  postAnnouncement: (text: string, author?: string) => void;
  resetData: () => void;
  exportData: () => string;
  importData: (jsonString: string) => boolean;
  getShareableLink: () => string;
  sessionLocation: string;
  setSessionLocation: (loc: string) => void;
  sessionDate: string;
  setSessionDate: (date: string) => void;
  getRecentLocations: () => Promise<string[]>;
  exitMode: () => void;
  saveAllToSheets: () => Promise<void>;
  saveAllToCloud: () => Promise<void>;
  getPlayerAllTimeMatches: (playerId: string) => Promise<Match[]>;
  getAllRecords: () => Promise<{ players: Player[]; matches: Match[] }>;

  // Unsaved work (Cloud / Google Sheets)
  sessionActive: boolean;
  unsavedCount: number;
  hasSheetsDraft: boolean;
  resumeSheetsDraft: () => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

const MODE_STORAGE_KEY = 'tennis-mate-mode';

type Mode = AppContextType['mode'];

const createDataService = (mode: Mode): DataService =>
  mode === 'CLOUD' ? new SupabaseDataService()
    : mode === 'GOOGLE_SHEETS' ? new GoogleSheetsDataService()
      : new LocalDataService();

const createLog = (type: FeedMessage['type'], content: string, author?: string): FeedMessage => ({
  id: uuidv4(),
  timestamp: Date.now(),
  type,
  content,
  author
});

const createDefaults = (): AppState => ({
  players: INITIAL_PLAYERS.map(name => ({
    id: uuidv4(),
    name,
    active: true,
    stats: { matchesPlayed: 0, wins: 0, losses: 0, draws: 0, gamesWon: 0, gamesLost: 0, restCount: 0 }
  })),
  matches: [],
  feed: [createLog('SYSTEM', '테니스 메이트에 오신 것을 환영합니다! 선수를 추가하고 경기를 시작하세요.')]
});

const readGuestState = (): AppState => {
  try {
    const parsed = JSON.parse(localStorage.getItem(APP_STORAGE_KEY) || 'null') as AppState | null;
    if (parsed) {
      const players = parsed.players || [];
      const matches = parsed.matches || [];
      return { players: recalculatePlayerStats(players, matches), matches, feed: parsed.feed || [] };
    }
  } catch (e) {
    console.error("Failed to parse saved data", e);
  }
  return createDefaults();
};

const EMPTY_STATE: AppState = { players: [], matches: [], feed: [] };

// Everything needed for the first render, so a refresh puts the user back where they were
const loadInitial = () => {
  const savedMode = localStorage.getItem(MODE_STORAGE_KEY);
  const mode: Mode = savedMode === 'LOCAL' || savedMode === 'CLOUD' || savedMode === 'GOOGLE_SHEETS' ? savedMode : null;
  const dataService = createDataService(mode);

  if (mode !== 'CLOUD' && mode !== 'GOOGLE_SHEETS') {
    return { mode, dataService, draftKey: null, draft: null, state: readGuestState() };
  }
  const sessionId = mode === 'CLOUD' ? (dataService as SupabaseDataService).getCurrentSessionId() : null;
  const key = mode === 'GOOGLE_SHEETS' ? SHEETS_DRAFT_KEY : sessionId && cloudDraftKey(sessionId);
  // Restore only a session that was open; otherwise the session manager must offer it first
  const wasOpen = localStorage.getItem(mode === 'CLOUD' ? 'tennis-mate-cloud-session-ready' : 'tennis-mate-sheets-session-ready') === 'true';
  const draft = key && wasOpen ? readDraft(key) : null;
  // Without a draft the session manager asks the user to continue or start a session
  return { mode, dataService, draftKey: draft ? key : null, draft, state: draft ?? EMPTY_STATE };
};

export const AppProvider = ({ children }: PropsWithChildren<{}>) => {
  const [initial] = useState(loadInitial);
  const [mode, setMode] = useState<Mode>(initial.mode);
  const [dataService, setDataService] = useState<DataService>(initial.dataService);
  const [players, setPlayers] = useState<Player[]>(initial.state.players);
  const [matches, setMatches] = useState<Match[]>(initial.state.matches);
  const [feed, setFeed] = useState<FeedMessage[]>(initial.state.feed);
  const [sessionLocation, setSessionLocation] = useState<string>(initial.draft?.location || '');
  const [sessionDate, setSessionDate] = useState<string>(initial.draft?.date || '');
  // Where the running Cloud/Sheets session is kept on this phone (null = no session running)
  const [draftKey, setDraftKey] = useState<string | null>(initial.draftKey);
  // Finished matches already on the server
  const [saved, setSaved] = useState<Record<string, string>>(initial.draft?.saved || {});

  const applyState = (state: AppState) => {
    setPlayers(state.players);
    setMatches(state.matches);
    setFeed(state.feed);
  };

  const restoreDraft = (draft: SessionDraft) => {
    applyState(draft);
    setSaved(draft.saved);
    setSessionLocation(draft.location || '');
    setSessionDate(draft.date || '');
  };

  // Helper function to reset session state
  const resetSessionState = () => {
    setPlayers([]);
    setMatches([]);
    setSaved({});
    setDraftKey(null);
  };

  // Save to local storage on change (ONLY IN LOCAL MODE)
  useEffect(() => {
    if (mode === 'LOCAL' && (players.length > 0 || feed.length > 0)) {
      const state: AppState = { players, matches, feed };
      dataService.saveState(state);
    }
  }, [players, matches, feed, mode, dataService]);

  // Cloud/Sheets results reach the server only when the session ends, so keep a copy on this phone
  useEffect(() => {
    if (draftKey) {
      writeDraft(draftKey, { players, matches, feed, saved, location: sessionLocation, date: sessionDate });
    }
  }, [draftKey, players, matches, feed, saved, sessionLocation, sessionDate]);

  const unsavedMatches = draftKey ? getUnsavedMatches(matches, saved, mode === 'GOOGLE_SHEETS') : [];

  const hasSheetsDraft = useMemo(() => {
    if (mode !== 'GOOGLE_SHEETS' || draftKey) return false;
    const draft = readDraft(SHEETS_DRAFT_KEY);
    return !!draft && (draft.matches.some(m => !m.isFinished) || getUnsavedMatches(draft.matches, draft.saved, true).length > 0);
  }, [mode, draftKey]);

  const resumeSheetsDraft = () => {
    const draft = readDraft(SHEETS_DRAFT_KEY);
    if (!draft) return;
    restoreDraft(draft);
    setDraftKey(SHEETS_DRAFT_KEY);
  };

  // Google Sheets specific methods
  const setGoogleSheetsUrl = async (url: string): Promise<void> => {
    if (mode !== 'GOOGLE_SHEETS' || dataService.type !== 'GOOGLE_SHEETS') return;
    const service = dataService as GoogleSheetsDataService;
    service.setWebAppUrl(url);
  };

  const testGoogleSheetsConnection = async (): Promise<boolean> => {
    if (mode !== 'GOOGLE_SHEETS' || dataService.type !== 'GOOGLE_SHEETS') return false;
    const service = dataService as GoogleSheetsDataService;
    return await service.testConnection();
  };

  const loadGoogleSheetsData = async (): Promise<void> => {
    if (mode !== 'GOOGLE_SHEETS' || dataService.type !== 'GOOGLE_SHEETS') return;
    const service = dataService as GoogleSheetsDataService;
    const state = await service.loadSession();
    if (state) {
      applyState(state);
      setSaved(markSaved(state.matches));
      setDraftKey(SHEETS_DRAFT_KEY);
      addLog('SYSTEM', '구글 시트에서 기록을 불러왔습니다.');
    }
  };

  const getGoogleSheetsUrl = (): string | null => {
    if (mode !== 'GOOGLE_SHEETS' || dataService.type !== 'GOOGLE_SHEETS') return null;
    const service = dataService as GoogleSheetsDataService;
    return service.getWebAppUrl();
  };

  const switchMode = (newMode: 'LOCAL' | 'CLOUD' | 'GOOGLE_SHEETS') => {
    setMode(newMode);
    // Persist mode to localStorage
    localStorage.setItem(MODE_STORAGE_KEY, newMode);

    setDataService(createDataService(newMode));

    // The session managers handle continuing, loading or starting a Cloud/Sheets session
    resetSessionState();
    if (newMode === 'LOCAL') {
      applyState(readGuestState());
    } else {
      setFeed([]);
    }
  };

  const exitMode = () => {
    setMode(null);
    localStorage.removeItem(MODE_STORAGE_KEY);
    localStorage.removeItem('tennis-mate-guest-session-ready');
    localStorage.removeItem('tennis-mate-cloud-session-ready');
    localStorage.removeItem('tennis-mate-sheets-session-ready');
    resetSessionState();
  };

  const startCloudSession = async (location?: string, playedAt?: string) => {
    if (mode !== 'CLOUD') return;
    try {
      const id = await dataService.createSession?.(location, playedAt || sessionDate);
      pruneCloudDrafts();
      applyState(EMPTY_STATE);
      setSaved({});
      setDraftKey(id ? cloudDraftKey(id) : null);
      if (location) setSessionLocation(location);
      addLog('SYSTEM', '새 모임 기록을 시작했습니다.');
    } catch (e) {
      console.error(e);
      throw e; // CloudSessionManager shows the error
    }
  };

  const loadCloudSession = async (sessionId: string) => {
    if (mode !== 'CLOUD') return;
    const key = cloudDraftKey(sessionId);
    const draft = readDraft(key);
    const state = await dataService.loadSession(sessionId); // errors are shown by CloudSessionManager
    if (!state) return;

    if (draft) {
      // Matches recorded on this phone but not saved yet must survive loading from the server
      restoreDraft(draft);
      const merged = mergeDraft(state, draft);
      applyState({ ...merged, players: recalculatePlayerStats(merged.players, merged.matches) });
    } else {
      applyState(state);
    }
    setSaved(markSaved(state.matches.filter(m => m.isFinished)));
    setDraftKey(key);
    addLog('SYSTEM', '모임 기록을 불러왔습니다.');
  };

  const addLog = (type: FeedMessage['type'], content: string, author?: string) => {
    setFeed(prev => [...prev, createLog(type, content, author)]);
  };

  const activeMatch = matches.find(m => !m.isFinished) || null;

  const addPlayer = async (name: string, fromDB?: Player) => {
    if (mode === 'CLOUD' && !fromDB) {
      // A typed name that is already registered must reuse that player, not create a duplicate
      const sameName = (p: Player) => p.name.trim().toLowerCase() === name.trim().toLowerCase();
      fromDB = (await getAllPlayers()).find(sameName);
      if (fromDB && players.some(p => p.id === fromDB!.id)) return;
    }

    // When adding a player to the session, always set active: true
    // User can toggle inactive later if needed via UI
    const newPlayer: Player = fromDB ? {
      ...fromDB,
      active: true, // Force active when adding to session (semantic: "I want this player today")
      stats: fromDB.stats || { matchesPlayed: 0, wins: 0, losses: 0, draws: 0, gamesWon: 0, gamesLost: 0, restCount: 0 }
    } : {
      id: uuidv4(),
      name,
      active: true,
      stats: { matchesPlayed: 0, wins: 0, losses: 0, draws: 0, gamesWon: 0, gamesLost: 0, restCount: 0 }
    };

    try {
      setPlayers(prev => [...prev, newPlayer]);
      addLog('SYSTEM', `${newPlayer.name} 선수가 합류했습니다.`);

      if (mode === 'CLOUD') {
        await dataService.addPlayer?.(newPlayer);
      }
    } catch (error) {
      console.error('Failed to add player:', error);
      addLog('SYSTEM', '⚠️ 선수를 추가하지 못했습니다. 다시 시도해 주세요.');
      // Rollback
      setPlayers(prev => prev.filter(p => p.id !== newPlayer.id));
      throw error;
    }
  };

  const getAllPlayers = async (): Promise<Player[]> => {
    if (dataService.getAllPlayers) {
      return await dataService.getAllPlayers();
    }
    return [];
  };

  const getRecentLocations = async (): Promise<string[]> => {
    if (dataService.getRecentLocations) {
      return await dataService.getRecentLocations();
    }
    return [];
  };

  const updatePlayerName = (id: string, name: string) => {
    setPlayers(prev => prev.map(p => p.id === id ? { ...p, name } : p));
    if (mode === 'CLOUD') {
      const p = players.find(p => p.id === id);
      if (p) dataService.updatePlayer?.({ ...p, name });
    }
  };

  const reorderPlayers = (fromIndex: number, toIndex: number) => {
    setPlayers(prev => {
      const result = Array.from(prev);
      const [removed] = result.splice(fromIndex, 1);
      result.splice(toIndex, 0, removed);
      return result;
    });
  };

  const shufflePlayers = () => {
    setPlayers(prev => {
      const shuffled = [...prev];
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }
      return shuffled;
    });
    addLog('SYSTEM', '선수 순서를 무작위로 섞었습니다.');
  };

  const togglePlayerActive = (id: string) => {
    setPlayers(prev => prev.map(p => p.id === id ? { ...p, active: !p.active } : p));
  };

  const deletePlayer = (id: string): boolean => {
    const player = players.find(p => p.id === id);
    if (!player) return false;

    // Check if player is in any unfinished matches
    const isInUnfinishedMatch = matches.some(m => {
      if (m.isFinished) return false;
      const playerIds = [
        m.teamA.player1Id,
        m.teamA.player2Id,
        m.teamB.player1Id,
        m.teamB.player2Id
      ];
      return playerIds.includes(id);
    });

    if (isInUnfinishedMatch) {
      addLog('SYSTEM', `${player.name} 선수는 진행 중이거나 대기 중인 경기가 있어 삭제할 수 없습니다.`);
      return false;
    }

    // Safe to delete
    setPlayers(prev => prev.filter(p => p.id !== id));
    addLog('SYSTEM', `${player.name} 선수를 명단에서 삭제했습니다.`);
    return true;
  };

  // Past matches loaded from the sheet must not decide who plays today
  const todaysMatches = matches.filter(m => !isSheetMatch(m));

  const createNextMatch = (): boolean => {
    if (activeMatch) return false; // Already playing

    const nextParams = generateNextMatch(players, todaysMatches);
    if (!nextParams) {
      addLog('SYSTEM', '경기를 시작하려면 참가 선수가 4명 이상 필요합니다.');
      return false;
    }

    const newMatch: Match = {
      id: uuidv4(),
      timestamp: Date.now(),
      teamA: { player1Id: nextParams.teamA[0], player2Id: nextParams.teamA[1] },
      teamB: { player1Id: nextParams.teamB[0], player2Id: nextParams.teamB[1] },
      scoreA: 0,
      scoreB: 0,
      isFinished: false,
      courtNumber: 1
    };

    setMatches(prev => [...prev, newMatch]); // Append to end

    const p1 = players.find(p => p.id === nextParams.teamA[0])?.name;
    const p2 = players.find(p => p.id === nextParams.teamA[1])?.name;
    const p3 = players.find(p => p.id === nextParams.teamB[0])?.name;
    const p4 = players.find(p => p.id === nextParams.teamB[1])?.name;

    let msg = `새 경기: ${p1} & ${p2} vs ${p3} & ${p4}`;
    if (nextParams.restingPlayerName) {
      msg += `\n(휴식: ${nextParams.restingPlayerName})`;
    }

    addLog('MATCH_START', msg);
    return true;
  };

  const generateSchedule = (count: number, overwrite: boolean = false) => {
    // Matches about to be replaced must not count as already scheduled
    const kept = overwrite ? todaysMatches.filter(m => m.isFinished) : todaysMatches;
    const scheduled = generateSessionSchedule(players, kept, count);
    if (scheduled.length === 0) {
      addLog('SYSTEM', '대진표를 만들려면 참가 선수가 4명 이상 필요합니다.');
      return;
    }

    const newMatches: Match[] = scheduled.map((s, i) => ({
      id: uuidv4(),
      timestamp: Date.now() + i * 1000, // Slight offset
      teamA: { player1Id: s.teamA[0], player2Id: s.teamA[1] },
      teamB: { player1Id: s.teamB[0], player2Id: s.teamB[1] },
      scoreA: 0,
      scoreB: 0,
      isFinished: false,
      courtNumber: 1
    }));

    setMatches(prev => {
      let updatedMatches = prev;
      if (overwrite) {
        // Keep finished matches, remove unfinished ones
        updatedMatches = prev.filter(m => m.isFinished);
      }
      return [...updatedMatches, ...newMatches];
    });

    addLog('SYSTEM', `대진표 ${scheduled.length}경기를 만들었습니다${overwrite ? '(이전 대진표 대체)' : ''}.`);
  };

  const finishMatch = async (matchId: string, scoreA: number, scoreB: number) => {
    const match = matches.find(m => m.id === matchId);
    if (!match) return;

    // Save original state for rollback
    const originalMatches = matches;
    const originalPlayers = players;

    try {
      // 1. Calculate the NEW match object
      const updatedMatch: Match = { ...match, scoreA, scoreB, isFinished: true, endTime: Date.now() };

      // 2. Update Matches State First
      let updatedMatches = matches.map(m => m.id === matchId ? updatedMatch : m);
      setMatches(updatedMatches);

      // 3. Recalculate Player Stats from the updated matches list
      // This ensures stats are always 100% in sync with match history
      const updatedPlayers = recalculatePlayerStats(players, updatedMatches); // players (current list)
      setPlayers(updatedPlayers);

      // Removed auto-save for both CLOUD and GOOGLE_SHEETS - user wants batch save at the end.
    } catch (error) {
      console.error('Failed to finish match:', error);
      addLog('SYSTEM', '⚠️ 경기 결과를 기록하지 못했습니다. 다시 시도해 주세요.');
      // Rollback state changes
      setMatches(originalMatches);
      setPlayers(originalPlayers);
      throw error; // Re-throw so components can handle it
    }

    const p1 = players.find(p => p.id === match.teamA.player1Id)?.name;
    const p2 = players.find(p => p.id === match.teamA.player2Id)?.name;
    const p3 = players.find(p => p.id === match.teamB.player1Id)?.name;
    const p4 = players.find(p => p.id === match.teamB.player2Id)?.name;

    let resultMsg = "";
    if (scoreA > scoreB) {
      resultMsg = `승리: ${p1} & ${p2}`;
    } else if (scoreB > scoreA) {
      resultMsg = `승리: ${p3} & ${p4}`;
    } else {
      resultMsg = `무승부`;
    }

    addLog('MATCH_END', `경기 종료 ${scoreA}:${scoreB}. ${resultMsg}`);
  };

  // The app can only append rows to the sheet, not correct them
  const warnIfInSheet = (matchId: string) => {
    if (mode === 'GOOGLE_SHEETS' && matchId in saved) {
      addLog('SYSTEM', '이미 구글 시트에 저장된 경기입니다. 시트에서도 점수를 직접 고쳐 주세요.');
    }
  };

  const undoFinishMatch = (matchId: string) => {
    const match = matches.find(m => m.id === matchId);
    if (!match || !match.isFinished) return;

    // 1. Revert Match State
    const revertedMatch = { ...match, isFinished: false, endTime: undefined };
    const updatedMatches = matches.map(m => m.id === matchId ? revertedMatch : m);

    setMatches(updatedMatches);

    // 2. Recalculate Stats from updated matches
    const updatedPlayers = recalculatePlayerStats(players, updatedMatches);
    setPlayers(updatedPlayers);

    if (mode === 'CLOUD' && matchId in saved) {
      setSaved(({ [matchId]: _, ...rest }) => rest);
      dataService.saveMatch?.(revertedMatch).catch(e => {
        // Not lost: finishing the match again marks it as unsaved
        console.error('Failed to undo match on server:', e);
      });
    }

    addLog('SYSTEM', '경기 결과를 되돌렸습니다.');
    warnIfInSheet(matchId);
  };

  const updateMatchScore = (matchId: string, newScoreA: number, newScoreB: number) => {
    // Check if match exists
    const match = matches.find(m => m.id === matchId);
    if (!match) return;

    // Updates
    const updatedMatch = { ...match, scoreA: newScoreA, scoreB: newScoreB };
    const updatedMatches = matches.map(m => m.id === matchId ? updatedMatch : m);

    setMatches(updatedMatches);

    // Only recalculate stats if the match was finished
    if (match.isFinished) {
      const updatedPlayers = recalculatePlayerStats(players, updatedMatches);
      setPlayers(updatedPlayers);
      addLog('SYSTEM', `점수를 ${newScoreA}:${newScoreB}(으)로 고쳤습니다.`);
      warnIfInSheet(matchId);
    }
  };

  const deleteMatch = async (matchId: string) => {
    const deletedMatch = matches.find(m => m.id === matchId);

    try {
      const updatedMatches = matches.filter(m => m.id !== matchId);
      setMatches(updatedMatches);

      // Recalculate stats cleanly
      const updatedPlayers = recalculatePlayerStats(players, updatedMatches);
      setPlayers(updatedPlayers);

      if (mode === 'CLOUD') {
        await dataService.deleteMatch?.(matchId);
      }

      addLog('SYSTEM', '경기 기록을 삭제했습니다.');
    } catch (error) {
      console.error('Failed to delete match:', error);
      addLog('SYSTEM', '⚠️ 경기를 삭제하지 못했습니다. 다시 시도해 주세요.');
      // Rollback
      if (deletedMatch) {
        setMatches(prev => [...prev, deletedMatch].sort((a, b) => a.timestamp - b.timestamp));
        const restoredPlayers = recalculatePlayerStats(players, [...matches]);
        setPlayers(restoredPlayers);
      }
      throw error;
    }
  };

  const postAnnouncement = (text: string, author?: string) => {
    addLog('ANNOUNCEMENT', text, author || '운영자');
  };

  const resetData = () => {
    // Only clear what this mode owns: resetting a Cloud session must not wipe guest records
    localStorage.removeItem(mode === 'LOCAL' ? APP_STORAGE_KEY : mode === 'GOOGLE_SHEETS' ? SHEETS_DRAFT_KEY : draftKey || '');
    setMatches([]);
    setFeed([]);
    setSaved({});
    setSessionLocation('');
    setSessionDate('');

    // In Cloud mode, clear everything and show SessionManager
    // In Local mode, initialize with default players
    if (mode === 'CLOUD') {
      setPlayers([]);
      setDraftKey(null);
      // Clear session ID from localStorage
      try {
        localStorage.removeItem('tennis-mate-current-session-id');
      } catch (e) {
        console.warn('Failed to clear session ID:', e);
      }
      addLog('SYSTEM', '기록을 초기화했습니다.');
    } else {
      applyState(createDefaults());
      if (mode === 'GOOGLE_SHEETS') setDraftKey(SHEETS_DRAFT_KEY);
    }
  };

  const exportData = () => JSON.stringify({ players, matches, feed });

  const importData = (json: string): boolean => {
    try {
      const data = JSON.parse(json);
      if (Array.isArray(data.players) && Array.isArray(data.matches)) {
        setPlayers(data.players);
        setMatches(data.matches);
        setFeed(data.feed || []);
        addLog('SYSTEM', '기록을 가져왔습니다.');
        return true;
      }
    } catch (e) {
      console.error(e);
    }
    return false;
  };

  const getShareableLink = () =>
    buildShareLink(players, matches, window.location.origin + window.location.pathname);

  // Sends the matches that are not on the server yet and remembers which ones arrived
  const saveUnsaved = async (send: (pending: Match[]) => Promise<PromiseSettledResult<void>[]>) => {
    const pending = unsavedMatches;
    if (pending.length === 0) return;

    const results = await send(pending);
    const arrived = pending.filter((_, i) => results[i].status === 'fulfilled');
    setSaved(prev => ({ ...prev, ...markSaved(arrived) }));
    if (arrived.length > 0) addLog('SYSTEM', `✅ 경기 ${arrived.length}건을 저장했습니다.`);

    const failed = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected');
    if (failed.length > 0) {
      console.error('Failures during batch save:', failed.map(r => r.reason));
      addLog('SYSTEM', `⚠️ 경기 ${failed.length}건을 저장하지 못했습니다. 인터넷 연결을 확인하고 다시 저장해 주세요.`);
      throw new Error(`Failed to save ${failed.length} of ${results.length} matches`);
    }
  };

  return (
    <AppContext.Provider value={{
      players,
      matches,
      feed,
      activeMatch,
      mode,
      switchMode,
      startCloudSession,
      loadCloudSession,
      setGoogleSheetsUrl,
      testGoogleSheetsConnection,
      loadGoogleSheetsData,
      getGoogleSheetsUrl,
      addPlayer,
      getAllPlayers,
      updatePlayerName,
      reorderPlayers,
      shufflePlayers,
      togglePlayerActive,
      deletePlayer,
      createNextMatch,
      generateSchedule,
      finishMatch,
      undoFinishMatch,
      updateMatchScore,
      deleteMatch,
      postAnnouncement,
      resetData,
      exportData,
      importData,
      getShareableLink,
      sessionLocation,
      setSessionLocation,
      sessionDate,
      setSessionDate,
      getRecentLocations,
      exitMode,
      saveAllToSheets: async () => {
        if (mode !== 'GOOGLE_SHEETS' || dataService.type !== 'GOOGLE_SHEETS') return;
        const service = dataService as GoogleSheetsDataService;
        await saveUnsaved(pending => service.saveBatchWithNames(pending, players, sessionLocation, sessionDate));
      },
      saveAllToCloud: async () => {
        if (mode !== 'CLOUD' || dataService.type !== 'CLOUD') return;
        const service = dataService as SupabaseDataService;
        await saveUnsaved(pending => Promise.allSettled(pending.map(match => service.saveMatch(match))));
      },
      sessionActive: draftKey !== null,
      unsavedCount: unsavedMatches.length,
      hasSheetsDraft,
      resumeSheetsDraft,
      getAllRecords: async () => {
        const local = matches.filter(m => m.isFinished).map(m => ({ ...m, location: m.location || sessionLocation }));
        if (mode !== 'CLOUD') return { players, matches: local };
        const server = await (dataService as SupabaseDataService).getAllRecords();
        // Today's results that are not saved yet belong here too
        const savedIds = new Set(server.matches.map(m => m.id));
        const playerIds = new Set(server.players.map(p => p.id));
        return {
          players: [...server.players, ...players.filter(p => !playerIds.has(p.id))],
          matches: [...server.matches, ...local.filter(m => !savedIds.has(m.id))]
        };
      },
      getPlayerAllTimeMatches: async (playerId: string) => {
        if (mode === 'CLOUD') {
          const service = dataService as SupabaseDataService;
          return await service.getPlayerMatches(playerId);
        }
        // Not implemented fully for other modes, fallback to current loaded matches
        return matches;
      }
    }}>
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) throw new Error("useApp must be used within AppProvider");
  return context;
};