import React, { createContext, useContext, useEffect, useMemo, useRef, useState, ReactNode, PropsWithChildren } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { Player, Match, AppState, FeedMessage } from '../types';
import { APP_STORAGE_KEY } from '../constants';
import { generateNextMatch, generateSessionSchedule } from '../utils/matchmaking';
import { assignCourts, getMatchesOnCourt, playerIdsOf } from '../utils/courts';
import { recalculatePlayerStats } from '../utils/statsUtils';
import { DataService } from '../services/DataService';
import { LocalDataService } from '../services/LocalDataService';
import { SupabaseDataService } from '../services/SupabaseDataService';
import { GoogleSheetsDataService, isSheetMatch, SheetEdit, sheetPlayerId } from '../services/GoogleSheetsDataService';
import { buildShareLink } from '../utils/shareLink';
import { archiveMeeting, Backup, clearGuestRecords, GUEST_PAST_KEY, mergeRecords, readPast, Records, stampMatches } from '../utils/guestRecords';
import { useToast } from './ToastContext';
import {
  SessionDraft, SHEETS_DRAFT_KEY, cloudDraftKey, getUnsavedMatches, markSaved, mergeDraft, pruneCloudDrafts, readDraft, writeDraft
} from '../utils/sessionDraft';

export interface MeetingStart {
  location: string;
  date: string;
  keepPlayers: boolean;
}

interface AppContextType {
  players: Player[];
  matches: Match[];
  feed: FeedMessage[];
  activeMatch: Match | null;
  /** Matches in play, by court */
  activeMatches: Match[];
  courts: number;
  /** False if the match on the second court has a score and must be finished first */
  changeCourts: (courts: number) => boolean;
  /** Plans the waiting matches again so that players who are resting now can use the free court */
  startWithResting: () => void;
  mode: 'LOCAL' | 'CLOUD' | 'GOOGLE_SHEETS' | null;
  switchMode: (mode: 'LOCAL' | 'CLOUD' | 'GOOGLE_SHEETS') => void;
  startCloudSession: (location?: string, playedAt?: string) => Promise<void>;
  loadCloudSession: (sessionId: string) => Promise<void>;

  // Google Sheets specific methods
  connectGoogleSheets: (url: string) => Promise<void>;
  getGoogleSheetsUrl: () => string | null;
  startSheetsSession: (start: MeetingStart) => void;

  // Guest mode: finished meetings move to the past records
  startGuestSession: (start: MeetingStart) => void;
  /** Close the running meeting so a new one can be started. Records stay on this phone. */
  leaveSession: () => void;

  addPlayer: (name: string, fromDB?: Player) => Promise<void>;
  getAllPlayers: () => Promise<Player[]>;
  updatePlayerName: (id: string, name: string) => void;
  reorderPlayers: (fromIndex: number, toIndex: number) => void;
  shufflePlayers: () => void;
  togglePlayerActive: (id: string) => void;
  deletePlayer: (id: string) => boolean;
  /** Take a player out of the matches still to come and plan those again. False if they are on court now. */
  leaveSchedule: (id: string) => boolean;
  createNextMatch: () => boolean;
  generateSchedule: (count: number, overwrite?: boolean) => void;
  finishMatch: (matchId: string, scoreA: number, scoreB: number) => void;
  undoFinishMatch: (matchId: string) => void;
  updateMatchScore: (matchId: string, scoreA: number, scoreB: number) => void;
  /** Only for matches that are not in the shared records yet; those are deleted on the admin page */
  deleteMatch: (matchId: string) => void;
  isInSharedRecords: (matchId: string) => boolean;
  postAnnouncement: (text: string, author?: string) => void;
  resetData: () => void;
  exportData: () => string;
  importData: (backup: Backup) => void;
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
  getAllRecords: (reload?: boolean) => Promise<Records & { truncated?: boolean; oldScript?: boolean }>;
  updateSheetMatch: (match: Match, edit: SheetEdit) => Promise<void>;

  // Unsaved work (Cloud / Google Sheets)
  sessionActive: boolean;
  unsavedCount: number;
  sheetsDraft: (SessionDraft & { unsaved: number }) | null;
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
  players: [],
  matches: [],
  feed: [createLog('SYSTEM', '테니스 메이트에 오신 것을 환영합니다! 선수를 추가하고 경기를 시작하세요.')]
});

const readGuestState = (): AppState => {
  try {
    const parsed = JSON.parse(localStorage.getItem(APP_STORAGE_KEY) || 'null') as AppState | null;
    if (parsed) {
      const players = parsed.players || [];
      const matches = parsed.matches || [];
      return {
        players: recalculatePlayerStats(players, matches), matches, feed: parsed.feed || [],
        location: parsed.location || '', date: parsed.date || '', courts: parsed.courts
      };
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
  const { showToast } = useToast();
  const [initial] = useState(loadInitial);
  const [mode, setMode] = useState<Mode>(initial.mode);
  const [dataService, setDataService] = useState<DataService>(initial.dataService);
  const [players, setPlayers] = useState<Player[]>(initial.state.players);
  const [matches, setMatches] = useState<Match[]>(initial.state.matches);
  const [feed, setFeed] = useState<FeedMessage[]>(initial.state.feed);
  const [sessionLocation, setSessionLocation] = useState<string>((initial.draft ?? initial.state).location || '');
  const [sessionDate, setSessionDate] = useState<string>((initial.draft ?? initial.state).date || '');
  const [courts, setCourts] = useState((initial.draft ?? initial.state).courts ?? 1);
  // Where the running Cloud/Sheets session is kept on this phone (null = no session running)
  const [draftKey, setDraftKey] = useState<string | null>(initial.draftKey);
  // Finished matches already on the server
  const [saved, setSaved] = useState<Record<string, string>>(initial.draft?.saved || {});

  // Whenever a court is free, the next match goes on. Doing it here covers finishing, deleting, undoing, loading and importing.
  const assigned = assignCourts(matches, courts);
  if (assigned !== matches) setMatches(assigned);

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
    setCourts(draft.courts ?? 1);
  };

  // Helper function to reset session state
  const resetSessionState = () => {
    setPlayers([]);
    setMatches([]);
    setSaved({});
    setDraftKey(null);
    setSessionLocation('');
    setSessionDate('');
    setCourts(1);
  };

  const storageWarned = useRef(false);
  const warnStorageFull = () => {
    if (storageWarned.current) return;
    storageWarned.current = true;
    showToast('이 폰에 기록을 저장하지 못했습니다. 저장 공간이 부족하거나 비공개 창일 수 있습니다. 기록 탭에서 백업해 주세요.', 'error', 0);
  };

  // Save to local storage on change (ONLY IN LOCAL MODE)
  useEffect(() => {
    if (mode === 'LOCAL' && (players.length > 0 || feed.length > 0)) {
      dataService.saveState({ players, matches, feed, location: sessionLocation, date: sessionDate, courts }).catch(e => {
        console.error('Failed to save guest records', e);
        warnStorageFull();
      });
    }
  }, [players, matches, feed, sessionLocation, sessionDate, courts, mode, dataService]);

  // Cloud/Sheets results reach the server only when the session ends, so keep a copy on this phone
  useEffect(() => {
    if (draftKey) {
      const kept = writeDraft(draftKey, { players, matches, feed, saved, location: sessionLocation, date: sessionDate, courts });
      if (!kept) warnStorageFull();
    }
  }, [draftKey, players, matches, feed, saved, sessionLocation, sessionDate, courts]);

  const unsavedMatches = draftKey ? getUnsavedMatches(matches, saved, mode === 'GOOGLE_SHEETS') : [];

  const sheetsDraft = useMemo(() => {
    if (mode !== 'GOOGLE_SHEETS' || draftKey) return null;
    const draft = readDraft(SHEETS_DRAFT_KEY);
    return draft && { ...draft, unsaved: getUnsavedMatches(draft.matches, draft.saved, true).length };
  }, [mode, draftKey]);

  const resumeSheetsDraft = () => {
    const draft = readDraft(SHEETS_DRAFT_KEY);
    if (!draft) return;
    restoreDraft(draft);
    setDraftKey(SHEETS_DRAFT_KEY);
  };

  // Google Sheets specific methods
  const connectGoogleSheets = async (url: string): Promise<void> => {
    if (dataService.type !== 'GOOGLE_SHEETS') return;
    const service = dataService as GoogleSheetsDataService;
    // A wrong address must not replace the one that works
    await service.testConnection(url);
    service.setWebAppUrl(url);
  };

  // A new meeting starts with last time's players (nobody has played yet) or with an empty list
  const beginMeeting = ({ location, date, keepPlayers }: MeetingStart, roster: Player[]) => {
    applyState({
      players: keepPlayers ? recalculatePlayerStats(roster.filter(p => p.active), []) : [],
      matches: [],
      feed: [createLog('SYSTEM', '새 모임 기록을 시작했습니다.')]
    });
    setSaved({});
    setSessionLocation(location);
    setSessionDate(date);
    if (!keepPlayers) setCourts(1);
  };

  const startSheetsSession = (start: MeetingStart) => {
    beginMeeting(start, sheetsDraft?.players ?? []);
    setDraftKey(SHEETS_DRAFT_KEY);
  };

  const startGuestSession = (start: MeetingStart) => {
    // Throws when the phone is full; the running meeting is then left as it is
    archiveMeeting({ players, matches, feed, location: sessionLocation, date: sessionDate });
    beginMeeting(start, players);
    // Ask the browser not to clear these records on its own
    navigator.storage?.persist?.().catch(() => {});
  };

  const leaveSession = () => {
    if (mode !== 'LOCAL') {
      resetSessionState();
      setFeed([]);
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
      const guest = readGuestState();
      applyState(guest);
      setSessionLocation(guest.location || '');
      setSessionDate(guest.date || '');
      setCourts(guest.courts ?? 1);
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

  const activeMatches = getMatchesOnCourt(matches);
  const activeMatch = activeMatches[0] ?? null;

  const addPlayer = async (name: string, fromDB?: Player) => {
    const sameName = (p: Player) => p.name.trim().toLowerCase() === name.trim().toLowerCase();

    // Someone who left earlier today comes back
    const gone = players.find(p => !p.active && (p.id === fromDB?.id || sameName(p)));
    if (gone) {
      setPlayers(prev => [...prev.filter(p => p.id !== gone.id), { ...gone, active: true }]);
      shareRoster(gone.id, true);
      addLog('SYSTEM', `${gone.name} 선수가 다시 합류했습니다.`);
      return;
    }

    if (mode !== 'GOOGLE_SHEETS' && !fromDB) {
      // A typed name that is already registered must reuse that player, not create a duplicate
      fromDB = (await getAllPlayers()).find(sameName);
      if (fromDB && players.some(p => p.id === fromDB!.id)) return;
    }

    // When adding a player to the session, always set active: true
    // User can toggle inactive later if needed via UI
    const newPlayer: Player = fromDB ? {
      ...fromDB,
      active: true, // Force active when adding to session (semantic: "I want this player today")
      stats: (mode === 'CLOUD' && fromDB.stats) || { matchesPlayed: 0, wins: 0, losses: 0, draws: 0, gamesWon: 0, gamesLost: 0, restCount: 0 }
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

  // Names in the shared records are changed on the admin page only
  const updatePlayerName = (id: string, name: string) => {
    if (mode === 'CLOUD') return;
    setPlayers(prev => prev.map(p => p.id === id ? { ...p, name } : p));
  };

  // Tells the shared records who is here, so another phone opens the same lineup
  const shareRoster = (id: string, active: boolean) => {
    if (mode !== 'CLOUD') return;
    (dataService as SupabaseDataService).setPlayerActive(id, active).catch(() => {
      showToast('명단이 바뀐 것을 공용 기록에 알리지 못했습니다. 다른 폰에서는 이전 명단으로 보일 수 있습니다.', 'warning', 8000);
    });
  };

  const reorderPlayers = (fromIndex: number, toIndex: number) => {
    // Indexes count only the players who are here
    setPlayers(prev => {
      const result = prev.filter(p => p.active);
      const [removed] = result.splice(fromIndex, 1);
      result.splice(toIndex, 0, removed);
      return [...result, ...prev.filter(p => !p.active)];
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

    shareRoster(id, false);

    // Finished matches still need this player's name, so they stay in the records as "left early"
    if (matches.some(m => [m.teamA.player1Id, m.teamA.player2Id, m.teamB.player1Id, m.teamB.player2Id].includes(id))) {
      setPlayers(prev => prev.map(p => p.id === id ? { ...p, active: false } : p));
      addLog('SYSTEM', `${player.name} 선수가 먼저 갔습니다. 지금까지의 기록은 남습니다.`);
      return true;
    }

    setPlayers(prev => prev.filter(p => p.id !== id));
    addLog('SYSTEM', `${player.name} 선수를 명단에서 삭제했습니다.`);
    return true;
  };

  // Past matches loaded from the sheet must not decide who plays today
  const todaysMatches = matches.filter(m => !isSheetMatch(m));

  const playersHere = players.filter(p => p.active);

  const createNextMatch = (): boolean => {
    if (activeMatches.length >= courts) return false; // No free court

    const nextParams = generateNextMatch(playersHere, todaysMatches, activeMatches.flatMap(playerIdsOf));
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
      courtNumber: 0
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

  const toMatches = (scheduled: ReturnType<typeof generateSessionSchedule>): Match[] => scheduled.map((s, i) => ({
    id: uuidv4(),
    timestamp: Date.now() + i * 1000, // Slight offset
    teamA: { player1Id: s.teamA[0], player2Id: s.teamA[1] },
    teamB: { player1Id: s.teamB[0], player2Id: s.teamB[1] },
    scoreA: 0,
    scoreB: 0,
    isFinished: false,
    courtNumber: 0
  }));

  const changeCourts = (count: number): boolean => {
    if (count < courts && activeMatches.some(m => m.courtNumber > count && m.scoreA + m.scoreB > 0)) return false;
    setCourts(count);
    if (count > courts) {
      // The matches planned for one court often share players, so plan those not started again
      const started = matches.some(m => m.isFinished ? !isSheetMatch(m) : m.scoreA + m.scoreB > 0);
      const kept = matches.filter(m => m.isFinished || started && (m.courtNumber > 0 || m.scoreA + m.scoreB > 0));
      const waiting = matches.length - kept.length;
      if (waiting > 0) {
        setMatches([...kept, ...toMatches(generateSessionSchedule(playersHere, kept.filter(m => !isSheetMatch(m)), waiting, count))]);
      }
    }
    return true;
  };

  const startWithResting = () => {
    const kept = matches.filter(m => m.isFinished || m.courtNumber > 0 || m.scoreA + m.scoreB > 0);
    const played = kept.filter(m => !isSheetMatch(m));
    const next = generateNextMatch(playersHere, played, activeMatches.flatMap(playerIdsOf));
    if (!next) return;
    const [first] = toMatches([next]);
    const rest = generateSessionSchedule(playersHere, [...played, first], matches.length - kept.length - 1, courts);
    setMatches([...kept, first, ...toMatches(rest)]);
  };

  const leaveSchedule = (id: string): boolean => {
    const player = players.find(p => p.id === id);
    const plays = (m: Match) => playerIdsOf(m).includes(id);
    if (!player || activeMatches.some(plays)) return false;

    const kept = matches.filter(m => m.isFinished || activeMatches.includes(m));
    const rest = playersHere.filter(p => p.id !== id);
    const scheduled = rest.length >= 4
      ? generateSessionSchedule(rest, kept.filter(m => !isSheetMatch(m)), matches.length - kept.length, courts)
      : [];
    setMatches([...kept, ...toMatches(scheduled)]);
    // Whoever has played stays in the records
    setPlayers(kept.some(plays) ? players.map(p => p.id === id ? { ...p, active: false } : p) : players.filter(p => p.id !== id));
    shareRoster(id, false);
    addLog('SYSTEM', `${player.name} 선수를 빼고 남은 경기를 다시 짰습니다.`);
    return true;
  };

  const generateSchedule = (count: number, overwrite: boolean = false) => {
    // Matches about to be replaced must not count as already scheduled
    const kept = overwrite ? todaysMatches.filter(m => m.isFinished) : todaysMatches;
    const scheduled = generateSessionSchedule(playersHere, kept, count, courts);
    if (scheduled.length === 0) {
      addLog('SYSTEM', '대진표를 만들려면 참가 선수가 4명 이상 필요합니다.');
      return;
    }

    const newMatches = toMatches(scheduled);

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
      showToast('이미 구글 시트에 저장된 경기라 시트에는 반영되지 않습니다. 지난 기록에서 고치거나 시트에서 직접 바꿔 주세요.', 'warning', 8000);
    }
  };

  const undoFinishMatch = (matchId: string) => {
    const match = matches.find(m => m.id === matchId);
    if (!match || !match.isFinished) return;

    // 1. Revert Match State. It takes its court back, unless a match with a score is going on there
    const taken = activeMatches.some(m => m.courtNumber === match.courtNumber && m.scoreA + m.scoreB > 0);
    const revertedMatch = { ...match, isFinished: false, endTime: undefined, courtNumber: taken ? 0 : match.courtNumber };
    const updatedMatches = matches.map(m => m.id === matchId ? revertedMatch : m);

    setMatches(updatedMatches);

    // 2. Recalculate Stats from updated matches
    const updatedPlayers = recalculatePlayerStats(players, updatedMatches);
    setPlayers(updatedPlayers);

    // The shared records keep the old result until this match is finished and saved again
    if (taken) showToast('지금 하는 경기가 있어 되돌린 경기는 예정된 경기로 옮겼습니다. 점수는 그대로입니다.', 'info');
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

  const isInSharedRecords = (matchId: string) => mode === 'CLOUD' && matchId in saved;

  const deleteMatch = (matchId: string) => {
    if (isInSharedRecords(matchId)) return;
    const updatedMatches = matches.filter(m => m.id !== matchId);
    setMatches(updatedMatches);
    setPlayers(recalculatePlayerStats(players, updatedMatches));
    addLog('SYSTEM', '경기 기록을 삭제했습니다.');
    warnIfInSheet(matchId);
  };

  const postAnnouncement = (text: string, author?: string) => {
    addLog('ANNOUNCEMENT', text, author || '운영자');
  };

  const resetData = () => {
    // Only clear what this mode owns: resetting a Cloud session must not wipe guest records
    if (mode === 'LOCAL') clearGuestRecords();
    else localStorage.removeItem(mode === 'GOOGLE_SHEETS' ? SHEETS_DRAFT_KEY : draftKey || '');
    setMatches([]);
    setFeed([]);
    setSaved({});
    setSessionLocation('');
    setSessionDate('');
    setCourts(1);

    // In Cloud mode, clear everything and show SessionManager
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

  const exportData = () => JSON.stringify({
    players, matches, feed, location: sessionLocation, date: sessionDate, courts,
    ...(mode === 'LOCAL' && { past: readPast() })
  });

  const importData = (backup: Backup) => {
    // The players and matches of a backup belong to another place or meeting and would spoil the shared records
    if (mode === 'CLOUD') return;
    if (mode === 'LOCAL') localStorage.setItem(GUEST_PAST_KEY, JSON.stringify(backup.past ?? { players: [], matches: [] }));
    applyState({ players: recalculatePlayerStats(backup.players, backup.matches), matches: backup.matches, feed: backup.feed || [] });
    setSessionLocation(backup.location || '');
    setSessionDate(backup.date || '');
    setCourts(backup.courts === 2 ? 2 : 1);
    addLog('SYSTEM', '기록을 가져왔습니다.');
  };

  const getShareableLink = () =>
    buildShareLink(players, matches, window.location.origin + window.location.pathname, sessionLocation, sessionDate, courts);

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
      activeMatches,
      courts,
      changeCourts,
      startWithResting,
      mode,
      switchMode,
      startCloudSession,
      loadCloudSession,
      connectGoogleSheets,
      getGoogleSheetsUrl,
      startSheetsSession,
      startGuestSession,
      leaveSession,
      addPlayer,
      getAllPlayers,
      updatePlayerName,
      reorderPlayers,
      shufflePlayers,
      togglePlayerActive,
      deletePlayer,
      leaveSchedule,
      createNextMatch,
      generateSchedule,
      finishMatch,
      undoFinishMatch,
      updateMatchScore,
      deleteMatch,
      isInSharedRecords,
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
      sheetsDraft,
      resumeSheetsDraft,
      updateSheetMatch: (match, edit) => (dataService as GoogleSheetsDataService).updateMatch(match, edit),
      getAllRecords: async (reload) => {
        if (mode === 'LOCAL') {
          return mergeRecords(readPast(), { players, matches: stampMatches(matches, sessionLocation, sessionDate) });
        }
        if (mode === 'GOOGLE_SHEETS') {
          const service = dataService as GoogleSheetsDataService;
          if (reload) service.forgetRows();
          const sheet = await service.loadSession();
          if (!sheet) return { players: [], matches: [] };
          // The sheet knows players only by name, so give today's players the id they have here
          const idHere = new Map<string, string>(players.map(p => [sheetPlayerId(p.name), p.id]));
          const here = (id: string) => idHere.get(id) ?? id;
          const team = (t: Match['teamA']) => ({ player1Id: here(t.player1Id), player2Id: here(t.player2Id) });
          return {
            ...mergeRecords(
              { players: sheet.players.map(p => ({ ...p, id: here(p.id) })), matches: sheet.matches.map(m => ({ ...m, teamA: team(m.teamA), teamB: team(m.teamB) })) },
              { players, matches: stampMatches(unsavedMatches, sessionLocation, sessionDate) }
            ),
            truncated: await service.isTruncated(),
            oldScript: await service.hasOldScript()
          };
        }
        const local = matches.filter(m => m.isFinished).map(m => ({ ...m, location: m.location || sessionLocation }));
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
        return matches; // Other modes read getAllRecords instead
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