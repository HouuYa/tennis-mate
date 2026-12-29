import React, { useState, useEffect, useMemo } from 'react';
import { supabase } from '../services/supabaseClient';
import { adminLogin, isAdminLoggedIn, adminLogout, runAdminOp } from '../services/adminAuthService';
import type { AdminBackup, AdminOp } from '../netlify/lib/adminOps';
import { useToast } from '../context/ToastContext';
import { QuickEntryPanel } from './QuickEntryPanel';
import { createAdminBackup } from '../utils/adminBackup';
import { downloadJson } from '../utils/download';
import { Shield, Users, Calendar, Edit3, Trash2, Save, X, Plus, ChevronDown, ChevronUp, ArrowLeft, Loader2, Merge, Undo2, AlertTriangle, Check, Download } from 'lucide-react';
import { Tab } from '../types';

interface Props {
  setTab: (t: Tab) => void;
  onExitAdmin?: () => void;
}

interface AdminPlayer {
  id: string;
  name: string;
  created_at: string;
}

interface AdminSession {
  id: string;
  played_at: string;
  location: string | null;
  status: string;
  created_at: string;
}

interface AdminMatch {
  id: string;
  session_id: string;
  played_at: string;
  end_time: string | null;
  team_a: { player1Id: string; player2Id: string };
  team_b: { player1Id: string; player2Id: string };
  score_a: number;
  score_b: number;
  is_finished: boolean;
  court_number: number;
}

// Pending operation types
type PendingOp =
  | { id: string; type: 'rename'; playerId: string; oldName: string; newName: string }
  | { id: string; type: 'delete-player'; player: AdminPlayer }
  | { id: string; type: 'merge'; keepId: string; removeId: string; keepName: string; removeName: string }
  | { id: string; type: 'edit-location'; sessionId: string; oldLocation: string | null; newLocation: string }
  | { id: string; type: 'delete-session'; session: AdminSession }
  | { id: string; type: 'edit-score'; matchId: string; sessionId: string; oldScoreA: number; oldScoreB: number; newScoreA: number; newScoreB: number }
  | { id: string; type: 'delete-match'; match: AdminMatch };

// 서버에는 처리에 필요한 ID와 값만 보낸다
const toAdminOp = (op: PendingOp): AdminOp => {
  switch (op.type) {
    case 'delete-player': return { type: op.type, playerId: op.player.id };
    case 'delete-session': return { type: op.type, sessionId: op.session.id };
    case 'delete-match': return { type: op.type, matchId: op.match.id };
    default: return op;
  }
};

// 지우거나 합치는 작업은 기록이 사라지므로 적용 전에 백업한다
const losesData = (op: PendingOp) => op.type === 'merge' || op.type.startsWith('delete-');

let opCounter = 0;
const nextOpId = () => `op-${++opCounter}`;

// Auth is now handled server-side via Netlify Function + JWT (adminAuthService.ts)

export const AdminPage: React.FC<Props> = ({ setTab, onExitAdmin }) => {
  const { showToast } = useToast();

  // Auth state
  const [isAuthenticated, setIsAuthenticated] = useState(isAdminLoggedIn);
  const [adminId, setAdminId] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [authError, setAuthError] = useState('');

  // Tab state
  const [activeSection, setActiveSection] = useState<'entry' | 'players' | 'sessions' | 'backup'>('entry');

  // Data state (original from DB)
  const [players, setPlayers] = useState<AdminPlayer[]>([]);
  const [sessions, setSessions] = useState<AdminSession[]>([]);
  const [matches, setMatches] = useState<AdminMatch[]>([]);
  const [loading, setLoading] = useState(false);

  // Pending operations
  const [pendingOps, setPendingOps] = useState<PendingOp[]>([]);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [commitDone, setCommitDone] = useState(0);
  // 놓치지 않도록 사용자가 닫을 때까지 남겨 두는 적용 결과
  const [commitResult, setCommitResult] = useState<{ message: string; errors: string[]; backup?: { text: string; fileName: string } } | null>(null);

  // Edit state
  const [editingPlayerId, setEditingPlayerId] = useState<string | null>(null);
  const [editPlayerName, setEditPlayerName] = useState('');
  const [expandedSessionId, setExpandedSessionId] = useState<string | null>(null);
  const [editingMatchId, setEditingMatchId] = useState<string | null>(null);
  const [editMatchScoreA, setEditMatchScoreA] = useState(0);
  const [editMatchScoreB, setEditMatchScoreB] = useState(0);
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);
  const [editSessionLocation, setEditSessionLocation] = useState('');

  // Merge state
  const [mergeSourceId, setMergeSourceId] = useState<string | null>(null);
  const [mergeTargetId, setMergeTargetId] = useState<string | null>(null);


  // --- Computed: apply pending ops to get display data ---
  const displayPlayers = useMemo(() => {
    let result = [...players];
    for (const op of pendingOps) {
      if (op.type === 'rename') {
        result = result.map(p => p.id === op.playerId ? { ...p, name: op.newName } : p);
      } else if (op.type === 'delete-player') {
        result = result.filter(p => p.id !== op.player.id);
      } else if (op.type === 'merge') {
        result = result.filter(p => p.id !== op.removeId);
      }
    }
    return result;
  }, [players, pendingOps]);

  const displaySessions = useMemo(() => {
    let result = [...sessions];
    for (const op of pendingOps) {
      if (op.type === 'edit-location') {
        result = result.map(s => s.id === op.sessionId ? { ...s, location: op.newLocation || null } : s);
      } else if (op.type === 'delete-session') {
        result = result.filter(s => s.id !== op.session.id);
      }
    }
    return result;
  }, [sessions, pendingOps]);

  const displayMatches = useMemo(() => {
    let result = [...matches];
    for (const op of pendingOps) {
      if (op.type === 'edit-score') {
        result = result.map(m => m.id === op.matchId ? { ...m, score_a: op.newScoreA, score_b: op.newScoreB } : m);
      } else if (op.type === 'delete-match') {
        result = result.filter(m => m.id !== op.match.id);
      }
    }
    return result;
  }, [matches, pendingOps]);

  // Detect duplicate player names (case-insensitive)
  const duplicateGroups = useMemo(() => {
    const groups = new Map<string, AdminPlayer[]>();
    for (const p of displayPlayers) {
      const key = p.name.toLowerCase().trim();
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(p);
    }
    return Array.from(groups.entries()).filter(([, v]) => v.length > 1);
  }, [displayPlayers]);

  // Ops for current section
  const currentSectionOps = useMemo(() => {
    if (activeSection === 'players') {
      return pendingOps.filter(op => op.type === 'rename' || op.type === 'delete-player' || op.type === 'merge');
    } else if (activeSection === 'sessions') {
      return pendingOps.filter(op => op.type === 'edit-location' || op.type === 'delete-session' || op.type === 'edit-score' || op.type === 'delete-match');
    }
    return [];
  }, [pendingOps, activeSection]);

  const [loginLoading, setLoginLoading] = useState(false);

  // Load data when authenticated
  useEffect(() => {
    if (isAuthenticated) {
      loadAllData();
    }
  }, [isAuthenticated]);

  const handleLogin = async () => {
    if (!adminId.trim() || !adminPassword.trim()) {
      setAuthError('ID와 비밀번호를 입력하세요');
      return;
    }
    setLoginLoading(true);
    setAuthError('');

    const result = await adminLogin(adminId, adminPassword);

    if (result.success) {
      setIsAuthenticated(true);
      setAuthError('');
    } else {
      setAuthError(result.error || 'ID 또는 비밀번호가 맞지 않습니다');
    }
    setLoginLoading(false);
  };

  const handleLogout = () => {
    setIsAuthenticated(false);
    adminLogout();
    // Reset all form and data state on logout
    setActiveSection('entry');
    setCommitResult(null);
    setPlayers([]); setSessions([]); setMatches([]);
    setPendingOps([]);
    setEditingPlayerId(null); setEditPlayerName('');
    setExpandedSessionId(null);
    setEditingMatchId(null); setEditMatchScoreA(0); setEditMatchScoreB(0);
    setEditingSessionId(null); setEditSessionLocation('');
    setMergeSourceId(null); setMergeTargetId(null);
  };

  const loadAllData = async () => {
    setLoading(true);
    try {
      const [playersRes, sessionsRes] = await Promise.all([
        supabase.from('players').select('*').order('name').order('created_at'),
        supabase.from('sessions').select('*').order('played_at', { ascending: false })
      ]);

      if (playersRes.error || sessionsRes.error) throw playersRes.error ?? sessionsRes.error;
      setPlayers(playersRes.data);
      setSessions(sessionsRes.data);
      // Clear pending ops on fresh load
      setPendingOps([]);
    } catch (error) {
      console.error('Failed to load admin data:', error);
      showToast('기록을 불러오지 못했습니다. 인터넷 연결을 확인하고 다시 열어 주세요.', 'error', 8000);
    } finally {
      setLoading(false);
    }
  };

  const loadSessionMatches = async (sessionId: string) => {
    try {
      const { data, error } = await supabase
        .from('matches')
        .select('*')
        .eq('session_id', sessionId)
        .order('played_at', { ascending: true });

      if (error) throw error;
      if (data) setMatches(data);
    } catch (error) {
      console.error('Failed to load matches:', error);
      showToast('경기를 불러오지 못했습니다', 'error');
    }
  };

  // --- Pending: Player Operations ---
  const handleRenamePlayer = (playerId: string) => {
    if (!editPlayerName.trim()) return;
    const player = players.find(p => p.id === playerId);
    if (!player) return;
    if (editPlayerName.trim() === player.name) {
      setEditingPlayerId(null);
      return;
    }
    // Remove any previous rename for this player
    setPendingOps(prev => [
      ...prev.filter(op => !(op.type === 'rename' && op.playerId === playerId)),
      { id: nextOpId(), type: 'rename', playerId, oldName: player.name, newName: editPlayerName.trim() }
    ]);
    setEditingPlayerId(null);
  };

  const handleDeletePlayer = (playerId: string) => {
    const player = players.find(p => p.id === playerId);
    if (!player) return;
    // Clear any active edit/merge UI so it doesn't conflict with the deleted row
    if (editingPlayerId === playerId) setEditingPlayerId(null);
    if (mergeSourceId === playerId) { setMergeSourceId(null); setMergeTargetId(null); }
    setPendingOps(prev => [
      ...prev,
      { id: nextOpId(), type: 'delete-player', player }
    ]);
  };

  const handleMergePlayers = (keepId: string, removeId: string) => {
    const keep = displayPlayers.find(p => p.id === keepId);
    const remove = displayPlayers.find(p => p.id === removeId);
    if (!keep || !remove) return;
    setPendingOps(prev => [
      ...prev,
      { id: nextOpId(), type: 'merge', keepId, removeId, keepName: keep.name, removeName: remove.name }
    ]);
    setMergeSourceId(null);
    setMergeTargetId(null);
  };

  // --- Pending: Session Operations ---
  const handleEditLocation = (sessionId: string) => {
    const session = sessions.find(s => s.id === sessionId);
    if (!session) return;
    setPendingOps(prev => [
      ...prev.filter(op => !(op.type === 'edit-location' && op.sessionId === sessionId)),
      { id: nextOpId(), type: 'edit-location', sessionId, oldLocation: session.location, newLocation: editSessionLocation.trim() }
    ]);
    setEditingSessionId(null);
  };

  const handleDeleteSession = (sessionId: string) => {
    const session = sessions.find(s => s.id === sessionId);
    if (!session) return;
    setPendingOps(prev => [
      ...prev,
      { id: nextOpId(), type: 'delete-session', session }
    ]);
    if (expandedSessionId === sessionId) {
      setExpandedSessionId(null);
      setMatches([]);
    }
  };

  const handleEditMatchScore = (matchId: string) => {
    const match = matches.find(m => m.id === matchId);
    if (!match) return;
    setPendingOps(prev => [
      ...prev.filter(op => !(op.type === 'edit-score' && op.matchId === matchId)),
      { id: nextOpId(), type: 'edit-score', matchId, sessionId: match.session_id, oldScoreA: match.score_a, oldScoreB: match.score_b, newScoreA: editMatchScoreA, newScoreB: editMatchScoreB }
    ]);
    setEditingMatchId(null);
  };

  const handleDeleteMatch = (matchId: string) => {
    const match = matches.find(m => m.id === matchId);
    if (!match) return;
    setPendingOps(prev => [
      ...prev,
      { id: nextOpId(), type: 'delete-match', match }
    ]);
  };

  // --- Undo a pending op ---
  const undoOp = (opId: string) => {
    setPendingOps(prev => prev.filter(op => op.id !== opId));
  };

  // --- Backup and restore ---
  const makeBackup = async () => {
    const backup = {
      text: await createAdminBackup(supabase),
      fileName: `tennis-mate-전체기록-${new Date().toLocaleString('sv').replace(/[ :]/g, '-')}.json`
    };
    downloadJson(backup.text, backup.fileName);
    return backup;
  };

  const handleBackup = async () => {
    try {
      await makeBackup();
      showToast('백업 파일을 저장했습니다.', 'success');
    } catch (err) {
      console.error('[Admin] Backup failed:', err);
      showToast('백업 파일을 만들지 못했습니다. 인터넷 연결을 확인해 주세요.', 'error');
    }
  };

  const handleRestore = async (file: File) => {
    let saved: AdminBackup & { createdAt?: string };
    try {
      saved = JSON.parse(await file.text());
      if (![saved.players, saved.sessions, saved.session_players, saved.matches].every(Array.isArray)) throw new Error('not an admin backup');
    } catch {
      showToast('관리자 화면에서 만든 백업 파일이 아닙니다.', 'error');
      return;
    }
    const when = saved.createdAt ? new Date(saved.createdAt).toLocaleString('ko-KR') : '백업한 때';
    if (!window.confirm(`${when}의 기록으로 되돌릴까요?\n선수 ${saved.players.length}명, 모임 ${saved.sessions.length}건, 경기 ${saved.matches.length}건입니다.\n\n지운 기록은 돌아오고, 고친 이름과 점수는 그때 내용으로 바뀝니다. 그 뒤에 새로 넣은 기록은 그대로 둡니다. 되돌리기 전에 지금 기록도 파일로 저장합니다.`)) return;

    setCommitting(true);
    setCommitResult(null);
    try {
      const backup = await makeBackup().catch(() => { throw new Error('지금 기록을 백업하지 못해 아무것도 바꾸지 않았습니다'); });
      const { players, sessions, session_players, matches } = saved;
      await runAdminOp({ type: 'restore', backup: { players, sessions, session_players, matches } });
      setCommitResult({ message: '백업한 때의 기록으로 되돌렸습니다.', errors: [], backup });
    } catch (err) {
      console.error('[Admin] Restore failed:', err);
      setCommitResult({ message: '되돌리지 못했습니다. 일부만 바뀌었을 수 있으니 같은 파일로 다시 시도해 주세요.', errors: [err instanceof Error ? err.message : String(err)] });
    }
    await loadAllData();
    setCommitting(false);
  };

  // --- Commit all pending ops ---
  const handleCommitAll = async () => {
    setShowConfirmModal(false);
    setCommitting(true);
    setCommitDone(0);
    setCommitResult(null);

    // Snapshot ops to avoid closure issues
    const opsToCommit = [...pendingOps];
    let backup: { text: string; fileName: string } | undefined;
    if (opsToCommit.some(losesData)) {
      try {
        backup = await makeBackup();
      } catch (err) {
        console.error('[Admin] Backup failed:', err);
        showToast('백업 파일을 만들지 못해 아무것도 바꾸지 않았습니다. 인터넷 연결을 확인하고 다시 적용해 주세요.', 'error', 8000);
        setCommitting(false);
        return;
      }
    }

    let successCount = 0;
    const errors: string[] = [];

    // Sort: merges first, then renames/edits, then deletes last
    const sortedOps = [...opsToCommit].sort((a, b) => {
      const order: Record<string, number> = {
        'merge': 0, 'rename': 1, 'edit-score': 2, 'edit-location': 2,
        'delete-match': 3, 'delete-session': 4, 'delete-player': 5
      };
      return (order[a.type] ?? 2) - (order[b.type] ?? 2);
    });

    for (const op of sortedOps) {
      try {
        await runAdminOp(toAdminOp(op));
        successCount++;
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        errors.push(`${opDescription(op)} 실패: ${msg}`);
        console.error(`[Admin] Op ${op.type} exception:`, err);
      }
      setCommitDone(done => done + 1);
    }

    setCommitResult({
      message: errors.length > 0
        ? `${successCount}건은 적용했고 ${errors.length}건은 실패했습니다.`
        : `변경 ${successCount}건을 모두 적용했습니다.`,
      errors,
      backup,
    });

    setPendingOps([]);
    await loadAllData();
    setCommitting(false);
  };

  // --- Quick Entry (immediate, not pending) ---
  const getPlayerName = (id: string) => {
    // Check pending renames first
    const renameOp = pendingOps.find(op => op.type === 'rename' && op.playerId === id);
    if (renameOp && renameOp.type === 'rename') return renameOp.newName;
    return players.find(p => p.id === id)?.name || id.substring(0, 8);
  };

  const toggleSessionExpand = (sessionId: string) => {
    if (expandedSessionId === sessionId) {
      setExpandedSessionId(null);
      setMatches([]);
    } else {
      setExpandedSessionId(sessionId);
      loadSessionMatches(sessionId);
    }
  };

  const opDescription = (op: PendingOp): string => {
    switch (op.type) {
      case 'rename': return `이름 변경: "${op.oldName}" → "${op.newName}"`;
      case 'delete-player': return `선수 삭제: "${op.player.name}"`;
      case 'merge': return `병합: "${op.removeName}" → "${op.keepName}" (기록 통합)`;
      case 'edit-location': return `장소 변경: "${op.oldLocation || 'N/A'}" → "${op.newLocation || 'N/A'}"`;
      case 'delete-session': return `모임 삭제: ${new Date(op.session.played_at).toLocaleDateString('ko-KR')}`;
      case 'edit-score': return `점수 변경: ${op.oldScoreA}-${op.oldScoreB} → ${op.newScoreA}-${op.newScoreB}`;
      case 'delete-match': return `경기 삭제`;
    }
  };

  const opColor = (op: PendingOp): string => {
    switch (op.type) {
      case 'rename':
      case 'edit-location':
      case 'edit-score':
        return 'text-info border-info/30 bg-info-tint';
      case 'delete-player':
      case 'delete-session':
      case 'delete-match':
        return 'text-danger border-danger/30 bg-danger-tint';
      case 'merge':
        return 'text-court border-court/30 bg-court-tint';
    }
  };

  // --- Login Screen ---
  if (!isAuthenticated) {
    return (
      <div className="pb-24 space-y-6">
        <div className="flex items-center gap-2 px-2">
          <button onClick={() => { onExitAdmin?.(); setTab(Tab.PLAYERS); }} aria-label="뒤로" className="w-11 h-11 flex items-center justify-center -ml-2 text-ink-soft hover:text-ink">
            <ArrowLeft size={20} />
          </button>
          <Shield size={20} className="text-court" />
          <h2 className="text-court font-bold text-lg">관리자</h2>
        </div>

        <div className="bg-surface p-6 rounded-xl border border-line space-y-4 max-w-sm mx-auto">
          <div className="text-center mb-4">
            <div className="w-16 h-16 bg-court-tint rounded-full flex items-center justify-center mx-auto mb-3">
              <Shield size={32} className="text-court" />
            </div>
            <h3 className="text-ink font-bold text-lg">관리자 로그인</h3>
            <p className="text-ink-mute text-xs mt-1">선수와 경기 기록을 관리합니다</p>
          </div>

          <div className="space-y-3">
            <div>
              <label htmlFor="admin-id" className="text-sm text-ink-soft font-bold">ID</label>
              <input
                id="admin-id"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                value={adminId}
                onChange={e => setAdminId(e.target.value)}
                placeholder="admin"
                className="w-full mt-1 bg-surface text-ink p-3 rounded-lg border border-line-strong focus:outline-none focus:border-court"
                onKeyDown={e => e.key === 'Enter' && handleLogin()}
              />
            </div>
            <div>
              <label htmlFor="admin-password" className="text-sm text-ink-soft font-bold">비밀번호</label>
              <input
                id="admin-password"
                type="password"
                autoComplete="current-password"
                value={adminPassword}
                onChange={e => setAdminPassword(e.target.value)}
                placeholder="********"
                className="w-full mt-1 bg-surface text-ink p-3 rounded-lg border border-line-strong focus:outline-none focus:border-court"
                onKeyDown={e => e.key === 'Enter' && handleLogin()}
              />
            </div>
          </div>

          {authError && (
            <p role="alert" className="text-danger text-sm text-center">{authError}</p>
          )}

          <button
            onClick={handleLogin}
            disabled={loginLoading}
            className="w-full py-3 bg-court text-white font-bold rounded-xl hover:bg-court-deep transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {loginLoading && <Loader2 size={16} className="animate-spin" />}
            {loginLoading ? '확인 중...' : '로그인'}
          </button>
        </div>
      </div>
    );
  }

  // --- Admin Dashboard ---
  return (
    <div className="pb-24 space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between px-2">
        <div className="flex items-center gap-2">
          <button onClick={() => { onExitAdmin?.(); setTab(Tab.PLAYERS); }} aria-label="뒤로" className="w-11 h-11 flex items-center justify-center -ml-2 text-ink-soft hover:text-ink">
            <ArrowLeft size={20} />
          </button>
          <Shield size={20} className="text-court" />
          <h2 className="text-court font-bold text-lg">관리자</h2>
        </div>
        <div className="flex items-center gap-2">
          {pendingOps.length > 0 && (
            <span className="text-xs text-warn font-bold bg-warn-tint px-2 py-0.5 rounded-full">
              변경 {pendingOps.length}건
            </span>
          )}
          <button
            onClick={handleLogout}
            className="h-11 px-3 text-sm text-ink-soft hover:text-danger border border-line rounded-lg"
          >
            로그아웃
          </button>
        </div>
      </div>

      {/* Section Tabs */}
      <div className="flex gap-2 px-2">
        {([
          { key: 'entry' as const, label: '경기 입력', icon: <Plus size={14} /> },
          { key: 'players' as const, label: '선수', icon: <Users size={14} /> },
          { key: 'sessions' as const, label: '모임', icon: <Calendar size={14} /> },
          { key: 'backup' as const, label: '백업', icon: <Download size={14} /> },
        ]).map(tab => (
          <button
            key={tab.key}
            onClick={() => {
              // 경기 입력에서 추가한 선수·모임을 목록에 반영 (적용 전 변경이 있으면 지우지 않는다)
              if (activeSection === 'entry' && tab.key !== 'entry' && pendingOps.length === 0 && !committing) loadAllData();
              setActiveSection(tab.key);
            }}
            aria-pressed={activeSection === tab.key}
            className={`flex-auto justify-center whitespace-nowrap flex items-center gap-1 text-sm font-bold h-11 px-2 rounded-lg transition-colors ${
              activeSection === tab.key
                ? 'bg-court text-white'
                : 'bg-surface text-ink-mute border border-line'
            }`}
          >
            {tab.icon} {tab.label}
          </button>
        ))}
      </div>

      {activeSection === 'entry' && <QuickEntryPanel />}

      {activeSection === 'backup' && (
        <div className="space-y-4 px-2">
          <div className="bg-surface p-4 rounded-xl border border-line space-y-3">
            <h3 className="font-bold">공용 기록 전체 백업</h3>
            <p className="text-sm text-ink-soft">선수, 모임, 경기를 모두 파일 하나로 저장합니다.</p>
            <button onClick={handleBackup} disabled={committing} className="w-full h-12 bg-court text-white font-bold rounded-xl hover:bg-court-deep transition-colors disabled:opacity-50">
              백업 파일 저장
            </button>
          </div>
          <div className="bg-surface p-4 rounded-xl border border-line space-y-3">
            <h3 className="font-bold">백업 파일로 되돌리기</h3>
            <p className="text-sm text-ink-soft">잘못 지우거나 합친 기록을 백업한 때로 되돌립니다. 그 뒤에 새로 넣은 기록은 지워지지 않습니다.</p>
            {pendingOps.length > 0 ? (
              <p className="text-sm text-warn">아직 적용하지 않은 변경이 있습니다. 먼저 적용하거나 취소해 주세요.</p>
            ) : (
              <input
                type="file"
                accept=".json,application/json"
                aria-label="백업 파일 고르기"
                disabled={committing}
                onChange={async e => {
                  const input = e.currentTarget;
                  const file = input.files?.[0];
                  if (file) await handleRestore(file);
                  input.value = '';
                }}
                className="block w-full min-h-[44px] text-sm file:mr-3 file:h-11 file:px-4 file:rounded-lg file:border-0 file:bg-court-tint file:text-court file:font-bold"
              />
            )}
            {committing && <p role="status" className="text-sm text-ink-soft">되돌리는 중입니다. 화면을 닫지 마세요.</p>}
          </div>
        </div>
      )}

      {loading && activeSection !== 'entry' && activeSection !== 'backup' && (
        <div className="flex justify-center py-8">
          <Loader2 className="animate-spin text-court" size={24} />
        </div>
      )}

      {/* ========== Players Section ========== */}
      {activeSection === 'players' && !loading && (
        <div className="space-y-3 px-2">
          <p className="text-xs text-ink-mute">
            전체 선수 {displayPlayers.length}명
          </p>

          {/* Duplicate name detection */}
          {duplicateGroups.length > 0 && (
            <div className="bg-court-tint border border-court/30 rounded-lg p-3 space-y-2">
              <div className="flex items-center gap-2 text-court text-xs font-bold">
                <Merge size={14} /> 같은 이름 {duplicateGroups.length}건
              </div>
              {duplicateGroups.map(([name, group]) => (
                <div key={name} className="bg-surface rounded-lg p-2 flex items-center justify-between">
                  <p className="text-xs text-court font-medium">"{group[0].name}" x {group.length}명</p>
                  <button
                    onClick={() => {
                      // Keep the first one, merge all others into it
                      group.slice(1).forEach(other => {
                        handleMergePlayers(group[0].id, other.id);
                      });
                    }}
                    className="h-11 shrink-0 text-sm px-4 bg-court-tint text-court rounded hover:bg-court-tint transition-colors font-bold"
                  >
                    {group.length}명 병합
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Player list */}
          {displayPlayers.map(player => (
            <div key={player.id} className="bg-surface rounded-lg p-3 border border-line flex items-center justify-between">
              {editingPlayerId === player.id ? (
                <div className="flex-1 flex items-center gap-2">
                  <input
                    type="text"
                    value={editPlayerName}
                    onChange={e => setEditPlayerName(e.target.value)}
                    className="flex-1 min-w-0 h-11 bg-surface text-ink px-2 rounded border border-line-strong text-base"
                    aria-label="선수 이름"
                    autoFocus
                    onKeyDown={e => {
                      if (e.key === 'Enter') handleRenamePlayer(player.id);
                      if (e.key === 'Escape') setEditingPlayerId(null);
                    }}
                  />
                  <button onClick={() => handleRenamePlayer(player.id)} aria-label="이름 저장" className="w-11 h-11 flex items-center justify-center shrink-0 bg-court text-white rounded">
                    <Save size={14} />
                  </button>
                  <button onClick={() => setEditingPlayerId(null)} aria-label="취소" className="w-11 h-11 flex items-center justify-center shrink-0 bg-sunken text-ink rounded">
                    <X size={14} />
                  </button>
                </div>
              ) : mergeSourceId === player.id ? (
                <div className="flex-1 space-y-2">
                  <p className="text-xs text-court">병합 대상 선택 (이 선수의 기록이 대상으로 이관됩니다):</p>
                  <select
                    aria-label="병합 대상"
                    value={mergeTargetId || ''}
                    onChange={e => setMergeTargetId(e.target.value || null)}
                    className="w-full h-11 bg-surface text-ink px-2 rounded border border-line-strong text-base"
                    autoFocus
                  >
                    <option value="">선택...</option>
                    {displayPlayers.filter(p => p.id !== player.id).map(p => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                  <div className="flex gap-1">
                    <button
                      onClick={() => {
                        if (mergeTargetId) handleMergePlayers(mergeTargetId, player.id);
                      }}
                      disabled={!mergeTargetId}
                      className="flex-1 h-11 text-sm bg-court text-white rounded font-bold disabled:opacity-50"
                    >
                      병합
                    </button>
                    <button
                      onClick={() => { setMergeSourceId(null); setMergeTargetId(null); }}
                      className="flex-1 h-11 text-sm bg-sunken text-ink rounded"
                    >
                      취소
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div>
                    <span className="text-ink text-sm font-medium">{player.name}</span>
                    <span className="text-xs text-ink-mute ml-2">{player.id.substring(0, 8)}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => { setEditingPlayerId(player.id); setEditPlayerName(player.name); }}
                      className="w-11 h-11 flex items-center justify-center text-ink-soft hover:text-court"
                      title="이름 변경"
                      aria-label={`${player.name} 이름 변경`}
                    >
                      <Edit3 size={16} />
                    </button>
                    <button
                      onClick={() => { setMergeSourceId(player.id); setMergeTargetId(null); }}
                      className="w-11 h-11 flex items-center justify-center text-ink-soft hover:text-court"
                      title="다른 선수와 병합"
                      aria-label={`${player.name} 다른 선수와 병합`}
                    >
                      <Merge size={14} />
                    </button>
                    <button
                      onClick={() => handleDeletePlayer(player.id)}
                      className="w-11 h-11 flex items-center justify-center text-ink-soft hover:text-danger"
                      title="삭제"
                      aria-label={`${player.name} 삭제`}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </>
              )}
            </div>
          ))}

          {/* Pending changes summary for Players */}
          {currentSectionOps.length > 0 && (
            <div className="mt-4 space-y-2">
              <div className="border-t border-line pt-3">
                <p className="text-xs font-bold text-warn mb-2">
                  대기 중인 변경사항 ({currentSectionOps.length}건)
                </p>
                {currentSectionOps.map(op => (
                  <div key={op.id} className={`flex items-center justify-between p-2 rounded-lg border text-xs mb-1 ${opColor(op)}`}>
                    <span>{opDescription(op)}</span>
                    <button onClick={() => undoOp(op.id)} className="w-11 h-11 flex items-center justify-center -my-2 -mr-2 shrink-0 hover:text-ink" title="되돌리기" aria-label="되돌리기">
                      <Undo2 size={16} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========== Sessions Section ========== */}
      {activeSection === 'sessions' && !loading && (
        <div className="space-y-2 px-2">
          <p className="text-xs text-ink-mute">
            전체 모임 {displaySessions.length}건
          </p>
          {displaySessions.map(session => (
            <div key={session.id} className="bg-surface rounded-lg border border-line overflow-hidden">
              <div
                className="p-3 flex items-center justify-between cursor-pointer hover:bg-sunken"
                onClick={() => toggleSessionExpand(session.id)}
              >
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-ink text-sm font-medium">
                      {new Date(session.played_at).toLocaleDateString('ko-KR')}
                    </span>
                    <span className={`text-xs px-1.5 py-0.5 rounded ${
                      session.status === 'active' ? 'bg-court-tint text-court' : 'bg-sunken text-ink-mute'
                    }`}>
                      {session.status === 'active' ? '진행 중' : '종료'}
                    </span>
                  </div>
                  {editingSessionId === session.id ? (
                    <div className="flex items-center gap-2 mt-1" onClick={e => e.stopPropagation()}>
                      <input
                        type="text"
                        value={editSessionLocation}
                        onChange={e => setEditSessionLocation(e.target.value)}
                        placeholder="장소" aria-label="장소"
                        className="flex-1 min-w-0 h-11 bg-surface text-ink px-2 rounded border border-line-strong text-base"
                        autoFocus
                        onKeyDown={e => {
                          if (e.key === 'Enter') handleEditLocation(session.id);
                          if (e.key === 'Escape') setEditingSessionId(null);
                        }}
                      />
                      <button onClick={() => handleEditLocation(session.id)} aria-label="장소 저장" className="w-11 h-11 flex items-center justify-center shrink-0 bg-court text-white rounded">
                        <Save size={12} />
                      </button>
                      <button onClick={() => setEditingSessionId(null)} aria-label="취소" className="w-11 h-11 flex items-center justify-center shrink-0 bg-sunken text-ink rounded">
                        <X size={12} />
                      </button>
                    </div>
                  ) : (
                    <span className="text-xs text-ink-mute">
                      {session.location || '장소 없음'}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
                  <button
                    onClick={() => { setEditingSessionId(session.id); setEditSessionLocation(session.location || ''); }}
                    aria-label="장소 변경"
                    className="w-11 h-11 flex items-center justify-center text-ink-soft hover:text-court"
                  >
                    <Edit3 size={16} />
                  </button>
                  <button
                    onClick={() => handleDeleteSession(session.id)}
                    aria-label="모임 삭제"
                    className="w-11 h-11 flex items-center justify-center text-ink-soft hover:text-danger"
                  >
                    <Trash2 size={16} />
                  </button>
                  <button
                    onClick={() => toggleSessionExpand(session.id)}
                    aria-expanded={expandedSessionId === session.id}
                    aria-label="경기 목록"
                    className="w-11 h-11 flex items-center justify-center text-ink-soft"
                  >
                    {expandedSessionId === session.id ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                  </button>
                </div>
              </div>

              {/* Expanded: Session Matches */}
              {expandedSessionId === session.id && (
                <div className="border-t border-line p-3 space-y-2 bg-surface">
                  {displayMatches.length === 0 ? (
                    <p className="text-xs text-ink-mute text-center py-2">이 모임에는 경기가 없습니다</p>
                  ) : (
                    displayMatches.map((match, idx) => (
                      <div key={match.id} className="bg-surface rounded-lg p-2 border border-line">
                        {editingMatchId === match.id ? (
                          <div className="space-y-2">
                            <div className="flex justify-between items-center">
                              <span className="text-xs text-ink">
                                {getPlayerName(match.team_a.player1Id)} & {getPlayerName(match.team_a.player2Id)}
                              </span>
                              <input
                                type="number"
                                value={editMatchScoreA}
                                min={0} onChange={e => setEditMatchScoreA(Math.max(0, parseInt(e.target.value) || 0))}
                                aria-label="점수" className="w-14 h-11 shrink-0 bg-surface text-ink text-center rounded border border-line-strong text-base"
                              />
                            </div>
                            <div className="flex justify-between items-center">
                              <span className="text-xs text-ink">
                                {getPlayerName(match.team_b.player1Id)} & {getPlayerName(match.team_b.player2Id)}
                              </span>
                              <input
                                type="number"
                                value={editMatchScoreB}
                                min={0} onChange={e => setEditMatchScoreB(Math.max(0, parseInt(e.target.value) || 0))}
                                aria-label="점수" className="w-14 h-11 shrink-0 bg-surface text-ink text-center rounded border border-line-strong text-base"
                              />
                            </div>
                            <div className="flex gap-1">
                              <button onClick={() => handleEditMatchScore(match.id)} className="flex-1 h-11 text-sm bg-court text-white rounded font-bold">
                                확인
                              </button>
                              <button onClick={() => setEditingMatchId(null)} className="flex-1 h-11 text-sm bg-sunken text-ink rounded">
                                취소
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1">
                            <span className="w-5 shrink-0 text-xs text-ink-mute">{idx + 1}</span>
                            <div className="flex-1 min-w-0 space-y-1 text-sm">
                              <div className={`flex justify-between gap-2 ${match.score_a > match.score_b ? 'text-ink font-bold' : 'text-ink-soft'}`}>
                                <span className="min-w-0 [overflow-wrap:anywhere]">{getPlayerName(match.team_a.player1Id)} & {getPlayerName(match.team_a.player2Id)}</span>
                                <span className="tabular-nums">{match.score_a}</span>
                              </div>
                              <div className={`flex justify-between gap-2 ${match.score_b > match.score_a ? 'text-ink font-bold' : 'text-ink-soft'}`}>
                                <span className="min-w-0 [overflow-wrap:anywhere]">{getPlayerName(match.team_b.player1Id)} & {getPlayerName(match.team_b.player2Id)}</span>
                                <span className="tabular-nums">{match.score_b}</span>
                              </div>
                            </div>
                            <div className="flex items-center gap-1">
                              <button
                                onClick={() => { setEditingMatchId(match.id); setEditMatchScoreA(match.score_a); setEditMatchScoreB(match.score_b); }}
                                aria-label={`${idx + 1}번째 경기 점수 수정`}
                                className="w-11 h-11 flex items-center justify-center text-ink-soft hover:text-court"
                              >
                                <Edit3 size={16} />
                              </button>
                              <button
                                onClick={() => handleDeleteMatch(match.id)}
                                aria-label={`${idx + 1}번째 경기 삭제`}
                                className="w-11 h-11 flex items-center justify-center text-ink-soft hover:text-danger"
                              >
                                <Trash2 size={16} />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          ))}

          {/* Pending changes summary for Sessions */}
          {currentSectionOps.length > 0 && (
            <div className="mt-4 space-y-2">
              <div className="border-t border-line pt-3">
                <p className="text-xs font-bold text-warn mb-2">
                  대기 중인 변경사항 ({currentSectionOps.length}건)
                </p>
                {currentSectionOps.map(op => (
                  <div key={op.id} className={`flex items-center justify-between p-2 rounded-lg border text-xs mb-1 ${opColor(op)}`}>
                    <span>{opDescription(op)}</span>
                    <button onClick={() => undoOp(op.id)} className="w-11 h-11 flex items-center justify-center -my-2 -mr-2 shrink-0 hover:text-ink" title="되돌리기" aria-label="되돌리기">
                      <Undo2 size={16} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 병합·수정은 여기서 적용해야 저장되므로 항상 보이게 둔다 */}
      {pendingOps.length > 0 && (
        <div className="sticky z-10 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] -mx-4 px-4 py-3 bg-paper border-t border-line space-y-2">
          <p className="text-sm text-warn text-center" role="status">{committing ? `${pendingOps.length}건 중 ${commitDone}건 처리했습니다. 화면을 닫지 마세요.` : '아직 저장되지 않았습니다. 적용해야 반영됩니다.'}</p>
          <button
            onClick={() => setShowConfirmModal(true)}
            disabled={committing}
            className="w-full py-3 bg-court text-white font-bold rounded-xl hover:bg-court-deep transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {committing ? <Loader2 className="animate-spin" size={16} /> : <Check size={16} />}
            {committing ? '적용하는 중...' : `변경 ${pendingOps.length}건 적용하기`}
          </button>
        </div>
      )}

      {commitResult && pendingOps.length === 0 && (
        <div
          role="alert"
          className={`sticky z-10 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] p-4 rounded-xl border space-y-3 ${commitResult.errors.length ? 'bg-danger-tint border-danger/30' : 'bg-court-tint border-court/30'}`}
        >
          <p className="font-bold text-ink">{commitResult.message}</p>
          {commitResult.errors.length > 0 && (
            <ul className="text-sm text-ink space-y-1 max-h-40 overflow-y-auto">
              {commitResult.errors.map((e, i) => <li key={i}>{e}</li>)}
            </ul>
          )}
          {commitResult.backup && (
            <>
              <p className="text-sm text-ink">바꾸기 전 기록을 백업 파일로 내려받았습니다. 파일이 보이지 않으면 확인을 누르기 전에 다시 받으세요.</p>
              <button onClick={() => downloadJson(commitResult.backup!.text, commitResult.backup!.fileName)} className="w-full h-11 rounded-lg bg-surface border border-line text-ink font-bold">
                백업 파일 다시 받기
              </button>
            </>
          )}
          <button onClick={() => setCommitResult(null)} className="w-full h-11 rounded-lg bg-surface border border-line text-ink font-bold">
            확인
          </button>
        </div>
      )}

      {/* ========== Confirmation Modal ========== */}
      {showConfirmModal && (
        <div className="fixed inset-0 bg-ink/40 flex items-center justify-center z-50 p-4">
          <div className="bg-surface border border-line rounded-xl p-5 max-w-sm w-full space-y-4 max-h-[80vh] overflow-y-auto">
            <div className="flex items-center gap-2 text-warn">
              <AlertTriangle size={20} />
              <h3 className="font-bold text-lg">변경사항 확인</h3>
            </div>

            <p className="text-sm text-ink-soft">
              다음 {pendingOps.length}건을 공용 기록에 적용합니다.
              {pendingOps.some(losesData) && ' 적용하기 전에 지금 기록 전체를 백업 파일로 내려받습니다. 잘못되면 백업 메뉴에서 되돌릴 수 있습니다.'}
            </p>

            <div className="space-y-1.5 max-h-60 overflow-y-auto">
              {pendingOps.map(op => (
                <div key={op.id} className={`p-2 rounded border text-xs ${opColor(op)}`}>
                  {opDescription(op)}
                </div>
              ))}
            </div>

            <div className="flex gap-2 pt-2">
              <button
                onClick={() => setShowConfirmModal(false)}
                className="flex-1 py-2.5 bg-surface text-ink rounded-lg hover:bg-sunken transition-colors font-medium"
              >
                취소
              </button>
              <button
                onClick={handleCommitAll}
                disabled={committing}
                className="flex-1 py-2.5 bg-danger text-white font-bold rounded-lg hover:bg-danger/90 transition-colors disabled:opacity-50 flex items-center justify-center gap-1"
              >
                {committing ? <Loader2 className="animate-spin" size={14} /> : <Check size={14} />}
                확인 적용
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
