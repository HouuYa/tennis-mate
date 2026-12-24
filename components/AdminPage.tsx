import React, { useState, useEffect, useMemo } from 'react';
import { supabase } from '../services/supabaseClient';
import { adminLogin, verifyAdminToken, adminLogout, runAdminOp } from '../services/adminAuthService';
import type { AdminOp } from '../netlify/lib/adminOps';
import { useToast } from '../context/ToastContext';
import { Shield, Users, Calendar, Edit3, Trash2, Save, X, Plus, ChevronDown, ChevronUp, ArrowLeft, Loader2, Merge, Undo2, AlertTriangle, Check } from 'lucide-react';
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

let opCounter = 0;
const nextOpId = () => `op-${++opCounter}`;

// Auth is now handled server-side via Netlify Function + JWT (adminAuthService.ts)

export const AdminPage: React.FC<Props> = ({ setTab, onExitAdmin }) => {
  const { showToast } = useToast();

  // Auth state
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [adminId, setAdminId] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [authError, setAuthError] = useState('');

  // Tab state
  const [activeSection, setActiveSection] = useState<'players' | 'sessions'>('players');

  // Data state (original from DB)
  const [players, setPlayers] = useState<AdminPlayer[]>([]);
  const [sessions, setSessions] = useState<AdminSession[]>([]);
  const [matches, setMatches] = useState<AdminMatch[]>([]);
  const [loading, setLoading] = useState(false);

  // Pending operations
  const [pendingOps, setPendingOps] = useState<PendingOp[]>([]);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [committing, setCommitting] = useState(false);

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

  // Verify saved token on mount (server-side validation)
  const [loginLoading, setLoginLoading] = useState(false);

  useEffect(() => {
    const checkAuth = async () => {
      const valid = await verifyAdminToken();
      if (valid) {
        setIsAuthenticated(true);
      }
    };
    checkAuth();
  }, []);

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
    setActiveSection('players');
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
        supabase.from('players').select('*').order('name'),
        supabase.from('sessions').select('*').order('played_at', { ascending: false })
      ]);

      if (playersRes.data) setPlayers(playersRes.data);
      if (sessionsRes.data) setSessions(sessionsRes.data);
      // Clear pending ops on fresh load
      setPendingOps([]);
    } catch (error) {
      console.error('Failed to load admin data:', error);
      showToast('데이터를 불러오지 못했습니다', 'error');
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

  // --- Commit all pending ops ---
  const handleCommitAll = async () => {
    setShowConfirmModal(false);
    setCommitting(true);

    // Snapshot ops to avoid closure issues
    const opsToCommit = [...pendingOps];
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
    }

    if (errors.length > 0) {
      const msg = `${successCount}건 성공, ${errors.length}건 실패:\n${errors.join('\n')}`;
      showToast(msg, errors.length === sortedOps.length ? 'error' : 'warning');
      // Alert as fallback so user definitely sees the error
      window.alert(msg);
    } else if (successCount > 0) {
      showToast(`${successCount}건의 변경사항이 적용되었습니다.`, 'success');
    } else {
      showToast('적용할 변경사항이 없습니다.', 'warning');
    }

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
        return 'text-blue-300 border-blue-700/50 bg-blue-900/20';
      case 'delete-player':
      case 'delete-session':
      case 'delete-match':
        return 'text-red-300 border-red-700/50 bg-red-900/20';
      case 'merge':
        return 'text-purple-300 border-purple-700/50 bg-purple-900/20';
    }
  };

  // --- Login Screen ---
  if (!isAuthenticated) {
    return (
      <div className="pb-24 space-y-6">
        <div className="flex items-center gap-2 px-2">
          <button onClick={() => { onExitAdmin?.(); setTab(Tab.PLAYERS); }} aria-label="뒤로" className="w-11 h-11 flex items-center justify-center -ml-2 text-slate-300 hover:text-white">
            <ArrowLeft size={20} />
          </button>
          <Shield size={20} className="text-tennis-green" />
          <h2 className="text-tennis-green font-bold text-lg">관리자</h2>
        </div>

        <div className="bg-slate-800 p-6 rounded-xl border border-slate-700 space-y-4 max-w-sm mx-auto">
          <div className="text-center mb-4">
            <div className="w-16 h-16 bg-tennis-green/10 rounded-full flex items-center justify-center mx-auto mb-3">
              <Shield size={32} className="text-tennis-green" />
            </div>
            <h3 className="text-white font-bold text-lg">관리자 로그인</h3>
            <p className="text-slate-400 text-xs mt-1">선수와 경기 기록을 관리합니다</p>
          </div>

          <div className="space-y-3">
            <div>
              <label htmlFor="admin-id" className="text-sm text-slate-300 font-bold">ID</label>
              <input
                id="admin-id"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                value={adminId}
                onChange={e => setAdminId(e.target.value)}
                placeholder="admin"
                className="w-full mt-1 bg-slate-900 text-white p-3 rounded-lg border border-slate-600 focus:outline-none focus:border-tennis-green"
                onKeyDown={e => e.key === 'Enter' && handleLogin()}
              />
            </div>
            <div>
              <label htmlFor="admin-password" className="text-sm text-slate-300 font-bold">비밀번호</label>
              <input
                id="admin-password"
                type="password"
                autoComplete="current-password"
                value={adminPassword}
                onChange={e => setAdminPassword(e.target.value)}
                placeholder="********"
                className="w-full mt-1 bg-slate-900 text-white p-3 rounded-lg border border-slate-600 focus:outline-none focus:border-tennis-green"
                onKeyDown={e => e.key === 'Enter' && handleLogin()}
              />
            </div>
          </div>

          {authError && (
            <p role="alert" className="text-red-300 text-sm text-center">{authError}</p>
          )}

          <button
            onClick={handleLogin}
            disabled={loginLoading}
            className="w-full py-3 bg-tennis-green text-slate-900 font-bold rounded-xl hover:bg-[#c0ce4e] transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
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
          <button onClick={() => { onExitAdmin?.(); setTab(Tab.PLAYERS); }} aria-label="뒤로" className="w-11 h-11 flex items-center justify-center -ml-2 text-slate-300 hover:text-white">
            <ArrowLeft size={20} />
          </button>
          <Shield size={20} className="text-tennis-green" />
          <h2 className="text-tennis-green font-bold text-lg">관리자</h2>
        </div>
        <div className="flex items-center gap-2">
          {pendingOps.length > 0 && (
            <span className="text-xs text-yellow-400 font-bold bg-yellow-900/30 px-2 py-0.5 rounded-full">
              변경 {pendingOps.length}건
            </span>
          )}
          <button
            onClick={handleLogout}
            className="h-11 px-3 text-sm text-slate-300 hover:text-red-400 border border-slate-700 rounded-lg"
          >
            로그아웃
          </button>
        </div>
      </div>

      {/* Section Tabs */}
      <div className="flex gap-2 px-2">
        {([
          { key: 'players' as const, label: '선수', icon: <Users size={14} /> },
          { key: 'sessions' as const, label: '모임', icon: <Calendar size={14} /> },
        ]).map(tab => (
          <button
            key={tab.key}
            onClick={() => setActiveSection(tab.key)}
            aria-pressed={activeSection === tab.key}
            className={`flex items-center gap-1 text-sm font-bold h-11 px-4 rounded-lg transition-colors ${
              activeSection === tab.key
                ? 'bg-tennis-green text-slate-900'
                : 'bg-slate-800 text-slate-400 border border-slate-700'
            }`}
          >
            {tab.icon} {tab.label}
          </button>
        ))}
      </div>

      {loading && (
        <div className="flex justify-center py-8">
          <Loader2 className="animate-spin text-tennis-green" size={24} />
        </div>
      )}

      {/* ========== Players Section ========== */}
      {activeSection === 'players' && !loading && (
        <div className="space-y-3 px-2">
          <p className="text-xs text-slate-400">
            전체 선수 {displayPlayers.length}명
          </p>

          {/* Duplicate name detection */}
          {duplicateGroups.length > 0 && (
            <div className="bg-purple-900/20 border border-purple-700/40 rounded-lg p-3 space-y-2">
              <div className="flex items-center gap-2 text-purple-300 text-xs font-bold">
                <Merge size={14} /> 같은 이름 {duplicateGroups.length}건
              </div>
              {duplicateGroups.map(([name, group]) => (
                <div key={name} className="bg-slate-800/50 rounded-lg p-2 flex items-center justify-between">
                  <p className="text-xs text-purple-300 font-medium">"{group[0].name}" x {group.length}명</p>
                  <button
                    onClick={() => {
                      // Keep the first one, merge all others into it
                      group.slice(1).forEach(other => {
                        handleMergePlayers(group[0].id, other.id);
                      });
                    }}
                    className="h-11 shrink-0 text-sm px-4 bg-purple-700/50 text-purple-100 rounded hover:bg-purple-600/50 transition-colors font-bold"
                  >
                    {group.length}명 병합
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Player list */}
          {displayPlayers.map(player => (
            <div key={player.id} className="bg-slate-800 rounded-lg p-3 border border-slate-700 flex items-center justify-between">
              {editingPlayerId === player.id ? (
                <div className="flex-1 flex items-center gap-2">
                  <input
                    type="text"
                    value={editPlayerName}
                    onChange={e => setEditPlayerName(e.target.value)}
                    className="flex-1 min-w-0 h-11 bg-slate-900 text-white px-2 rounded border border-slate-600 text-base"
                    aria-label="선수 이름"
                    autoFocus
                    onKeyDown={e => {
                      if (e.key === 'Enter') handleRenamePlayer(player.id);
                      if (e.key === 'Escape') setEditingPlayerId(null);
                    }}
                  />
                  <button onClick={() => handleRenamePlayer(player.id)} aria-label="이름 저장" className="w-11 h-11 flex items-center justify-center shrink-0 bg-tennis-green text-slate-900 rounded">
                    <Save size={14} />
                  </button>
                  <button onClick={() => setEditingPlayerId(null)} aria-label="취소" className="w-11 h-11 flex items-center justify-center shrink-0 bg-slate-700 text-white rounded">
                    <X size={14} />
                  </button>
                </div>
              ) : mergeSourceId === player.id ? (
                <div className="flex-1 space-y-2">
                  <p className="text-xs text-purple-300">병합 대상 선택 (이 선수의 기록이 대상으로 이관됩니다):</p>
                  <select
                    aria-label="병합 대상"
                    value={mergeTargetId || ''}
                    onChange={e => setMergeTargetId(e.target.value || null)}
                    className="w-full h-11 bg-slate-900 text-white px-2 rounded border border-slate-600 text-base"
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
                      className="flex-1 h-11 text-sm bg-purple-600 text-white rounded font-bold disabled:opacity-50"
                    >
                      병합
                    </button>
                    <button
                      onClick={() => { setMergeSourceId(null); setMergeTargetId(null); }}
                      className="flex-1 h-11 text-sm bg-slate-700 text-white rounded"
                    >
                      취소
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div>
                    <span className="text-white text-sm font-medium">{player.name}</span>
                    <span className="text-xs text-slate-400 ml-2">{player.id.substring(0, 8)}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => { setEditingPlayerId(player.id); setEditPlayerName(player.name); }}
                      className="w-11 h-11 flex items-center justify-center text-slate-300 hover:text-tennis-green"
                      title="이름 변경"
                      aria-label={`${player.name} 이름 변경`}
                    >
                      <Edit3 size={16} />
                    </button>
                    <button
                      onClick={() => { setMergeSourceId(player.id); setMergeTargetId(null); }}
                      className="w-11 h-11 flex items-center justify-center text-slate-300 hover:text-purple-300"
                      title="다른 선수와 병합"
                      aria-label={`${player.name} 다른 선수와 병합`}
                    >
                      <Merge size={14} />
                    </button>
                    <button
                      onClick={() => handleDeletePlayer(player.id)}
                      className="w-11 h-11 flex items-center justify-center text-slate-300 hover:text-red-400"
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
              <div className="border-t border-slate-700 pt-3">
                <p className="text-xs font-bold text-yellow-400 mb-2">
                  대기 중인 변경사항 ({currentSectionOps.length}건)
                </p>
                {currentSectionOps.map(op => (
                  <div key={op.id} className={`flex items-center justify-between p-2 rounded-lg border text-xs mb-1 ${opColor(op)}`}>
                    <span>{opDescription(op)}</span>
                    <button onClick={() => undoOp(op.id)} className="w-11 h-11 flex items-center justify-center -my-2 -mr-2 shrink-0 hover:text-white" title="되돌리기" aria-label="되돌리기">
                      <Undo2 size={16} />
                    </button>
                  </div>
                ))}
              </div>

              <button
                onClick={() => setShowConfirmModal(true)}
                disabled={committing}
                className="w-full py-3 bg-tennis-green text-slate-900 font-bold rounded-xl hover:bg-[#c0ce4e] transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {committing ? <Loader2 className="animate-spin" size={16} /> : <Check size={16} />}
                변경 {pendingOps.length}건 적용하기
              </button>
            </div>
          )}
        </div>
      )}

      {/* ========== Sessions Section ========== */}
      {activeSection === 'sessions' && !loading && (
        <div className="space-y-2 px-2">
          <p className="text-xs text-slate-400">
            전체 모임 {displaySessions.length}건
          </p>
          {displaySessions.map(session => (
            <div key={session.id} className="bg-slate-800 rounded-lg border border-slate-700 overflow-hidden">
              <div
                className="p-3 flex items-center justify-between cursor-pointer hover:bg-slate-750"
                onClick={() => toggleSessionExpand(session.id)}
              >
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-white text-sm font-medium">
                      {new Date(session.played_at).toLocaleDateString('ko-KR')}
                    </span>
                    <span className={`text-xs px-1.5 py-0.5 rounded ${
                      session.status === 'active' ? 'bg-tennis-green/20 text-tennis-green' : 'bg-slate-700 text-slate-400'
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
                        className="flex-1 min-w-0 h-11 bg-slate-900 text-white px-2 rounded border border-slate-600 text-base"
                        autoFocus
                        onKeyDown={e => {
                          if (e.key === 'Enter') handleEditLocation(session.id);
                          if (e.key === 'Escape') setEditingSessionId(null);
                        }}
                      />
                      <button onClick={() => handleEditLocation(session.id)} aria-label="장소 저장" className="w-11 h-11 flex items-center justify-center shrink-0 bg-tennis-green text-slate-900 rounded">
                        <Save size={12} />
                      </button>
                      <button onClick={() => setEditingSessionId(null)} aria-label="취소" className="w-11 h-11 flex items-center justify-center shrink-0 bg-slate-700 text-white rounded">
                        <X size={12} />
                      </button>
                    </div>
                  ) : (
                    <span className="text-xs text-slate-400">
                      {session.location || '장소 없음'}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
                  <button
                    onClick={() => { setEditingSessionId(session.id); setEditSessionLocation(session.location || ''); }}
                    aria-label="장소 변경"
                    className="w-11 h-11 flex items-center justify-center text-slate-300 hover:text-tennis-green"
                  >
                    <Edit3 size={16} />
                  </button>
                  <button
                    onClick={() => handleDeleteSession(session.id)}
                    aria-label="모임 삭제"
                    className="w-11 h-11 flex items-center justify-center text-slate-300 hover:text-red-400"
                  >
                    <Trash2 size={16} />
                  </button>
                  <button
                    onClick={() => toggleSessionExpand(session.id)}
                    aria-expanded={expandedSessionId === session.id}
                    aria-label="경기 목록"
                    className="w-11 h-11 flex items-center justify-center text-slate-300"
                  >
                    {expandedSessionId === session.id ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                  </button>
                </div>
              </div>

              {/* Expanded: Session Matches */}
              {expandedSessionId === session.id && (
                <div className="border-t border-slate-700 p-3 space-y-2 bg-slate-900/50">
                  {displayMatches.length === 0 ? (
                    <p className="text-xs text-slate-400 text-center py-2">이 모임에는 경기가 없습니다</p>
                  ) : (
                    displayMatches.map((match, idx) => (
                      <div key={match.id} className="bg-slate-800 rounded-lg p-2 border border-slate-700">
                        {editingMatchId === match.id ? (
                          <div className="space-y-2">
                            <div className="flex justify-between items-center">
                              <span className="text-xs text-white">
                                {getPlayerName(match.team_a.player1Id)} & {getPlayerName(match.team_a.player2Id)}
                              </span>
                              <input
                                type="number"
                                value={editMatchScoreA}
                                onChange={e => setEditMatchScoreA(parseInt(e.target.value) || 0)}
                                aria-label="점수" className="w-14 h-11 shrink-0 bg-slate-900 text-white text-center rounded border border-slate-600 text-base"
                              />
                            </div>
                            <div className="flex justify-between items-center">
                              <span className="text-xs text-white">
                                {getPlayerName(match.team_b.player1Id)} & {getPlayerName(match.team_b.player2Id)}
                              </span>
                              <input
                                type="number"
                                value={editMatchScoreB}
                                onChange={e => setEditMatchScoreB(parseInt(e.target.value) || 0)}
                                aria-label="점수" className="w-14 h-11 shrink-0 bg-slate-900 text-white text-center rounded border border-slate-600 text-base"
                              />
                            </div>
                            <div className="flex gap-1">
                              <button onClick={() => handleEditMatchScore(match.id)} className="flex-1 h-11 text-sm bg-tennis-green text-slate-900 rounded font-bold">
                                확인
                              </button>
                              <button onClick={() => setEditingMatchId(null)} className="flex-1 h-11 text-sm bg-slate-700 text-white rounded">
                                취소
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1">
                            <span className="w-5 shrink-0 text-xs text-slate-400">{idx + 1}</span>
                            <div className="flex-1 min-w-0 space-y-1 text-sm">
                              <div className={`flex justify-between gap-2 ${match.score_a > match.score_b ? 'text-white font-bold' : 'text-slate-300'}`}>
                                <span className="min-w-0 [overflow-wrap:anywhere]">{getPlayerName(match.team_a.player1Id)} & {getPlayerName(match.team_a.player2Id)}</span>
                                <span className="tabular-nums">{match.score_a}</span>
                              </div>
                              <div className={`flex justify-between gap-2 ${match.score_b > match.score_a ? 'text-white font-bold' : 'text-slate-300'}`}>
                                <span className="min-w-0 [overflow-wrap:anywhere]">{getPlayerName(match.team_b.player1Id)} & {getPlayerName(match.team_b.player2Id)}</span>
                                <span className="tabular-nums">{match.score_b}</span>
                              </div>
                            </div>
                            <div className="flex items-center gap-1">
                              <button
                                onClick={() => { setEditingMatchId(match.id); setEditMatchScoreA(match.score_a); setEditMatchScoreB(match.score_b); }}
                                aria-label={`${idx + 1}번째 경기 점수 수정`}
                                className="w-11 h-11 flex items-center justify-center text-slate-300 hover:text-tennis-green"
                              >
                                <Edit3 size={16} />
                              </button>
                              <button
                                onClick={() => handleDeleteMatch(match.id)}
                                aria-label={`${idx + 1}번째 경기 삭제`}
                                className="w-11 h-11 flex items-center justify-center text-slate-300 hover:text-red-400"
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
              <div className="border-t border-slate-700 pt-3">
                <p className="text-xs font-bold text-yellow-400 mb-2">
                  대기 중인 변경사항 ({currentSectionOps.length}건)
                </p>
                {currentSectionOps.map(op => (
                  <div key={op.id} className={`flex items-center justify-between p-2 rounded-lg border text-xs mb-1 ${opColor(op)}`}>
                    <span>{opDescription(op)}</span>
                    <button onClick={() => undoOp(op.id)} className="w-11 h-11 flex items-center justify-center -my-2 -mr-2 shrink-0 hover:text-white" title="되돌리기" aria-label="되돌리기">
                      <Undo2 size={16} />
                    </button>
                  </div>
                ))}
              </div>

              <button
                onClick={() => setShowConfirmModal(true)}
                disabled={committing}
                className="w-full py-3 bg-tennis-green text-slate-900 font-bold rounded-xl hover:bg-[#c0ce4e] transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {committing ? <Loader2 className="animate-spin" size={16} /> : <Check size={16} />}
                변경 {pendingOps.length}건 적용하기
              </button>
            </div>
          )}
        </div>
      )}

      {/* ========== Confirmation Modal ========== */}
      {showConfirmModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-xl p-5 max-w-sm w-full space-y-4 max-h-[80vh] overflow-y-auto">
            <div className="flex items-center gap-2 text-yellow-400">
              <AlertTriangle size={20} />
              <h3 className="font-bold text-lg">변경사항 확인</h3>
            </div>

            <p className="text-sm text-slate-300">
              다음 {pendingOps.length}건의 변경사항을 데이터베이스에 적용합니다.
              이 작업은 되돌릴 수 없습니다.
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
                className="flex-1 py-2.5 bg-slate-800 text-white rounded-lg hover:bg-slate-700 transition-colors font-medium"
              >
                취소
              </button>
              <button
                onClick={handleCommitAll}
                disabled={committing}
                className="flex-1 py-2.5 bg-red-600 text-white font-bold rounded-lg hover:bg-red-500 transition-colors disabled:opacity-50 flex items-center justify-center gap-1"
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
