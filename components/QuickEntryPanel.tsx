import React, { useState, useEffect } from 'react';
import { supabase } from '../services/supabaseClient';
import { adminLogin, verifyAdminToken } from '../services/adminAuthService';
import { useToast } from '../context/ToastContext';
import { Shield, Plus, Save, Loader2, Clock, ArrowLeft } from 'lucide-react';
import { LocationPicker } from './LocationPicker';

interface QuickEntryPanelProps {
    onClose: () => void;
}

interface QePlayer {
    id: string;
    name: string;
}

interface QeSession {
    id: string;
    played_at: string;
    location: string | null;
}

type SlotKey = 'A1' | 'A2' | 'B1' | 'B2';

export const QuickEntryPanel: React.FC<QuickEntryPanelProps> = ({ onClose }) => {
    const { showToast } = useToast();

    // Auth state
    const [isAuthenticated, setIsAuthenticated] = useState(false);
    const [adminId, setAdminId] = useState('');
    const [adminPassword, setAdminPassword] = useState('');
    const [authError, setAuthError] = useState('');
    const [loginLoading, setLoginLoading] = useState(false);
    const [authChecking, setAuthChecking] = useState(true);

    // Data
    const [players, setPlayers] = useState<QePlayer[]>([]);
    const [sessions, setSessions] = useState<QeSession[]>([]);
    const [loading, setLoading] = useState(false);

    // Quick Entry form state
    const [qeSessionId, setQeSessionId] = useState('');
    const [qeNewLocation, setQeNewLocation] = useState('');
    const [qeNewDate, setQeNewDate] = useState(() => {
        const now = new Date();
        now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
        return now.toISOString().slice(0, 16);
    });
    const [qeTeamA1, setQeTeamA1] = useState('');
    const [qeTeamA2, setQeTeamA2] = useState('');
    const [qeTeamB1, setQeTeamB1] = useState('');
    const [qeTeamB2, setQeTeamB2] = useState('');
    const [qeScoreA, setQeScoreA] = useState(0);
    const [qeScoreB, setQeScoreB] = useState(0);
    const [qeUseNewSession, setQeUseNewSession] = useState(false);
    const [qeSaving, setQeSaving] = useState(false);
    const [qeShowPlayerPicker, setQeShowPlayerPicker] = useState(false);
    const [qeNewPlayerName, setQeNewPlayerName] = useState('');
    const [qeAddingPlayer, setQeAddingPlayer] = useState(false);
    const [qeTargetTeam, setQeTargetTeam] = useState<'A' | 'B' | null>(null);

    // Drag & Drop
    const [qeDragPlayerId, setQeDragPlayerId] = useState<string | null>(null);
    const [qeDragFromSlot, setQeDragFromSlot] = useState<SlotKey | null>(null);
    const [qeDragOverSlot, setQeDragOverSlot] = useState<SlotKey | null>(null);

    // Check existing token on mount
    useEffect(() => {
        const checkAuth = async () => {
            const valid = await verifyAdminToken();
            if (valid) setIsAuthenticated(true);
            setAuthChecking(false);
        };
        checkAuth();
    }, []);

    // Load data when authenticated
    useEffect(() => {
        if (isAuthenticated) loadData();
    }, [isAuthenticated]);

    const loadData = async () => {
        setLoading(true);
        const [playersRes, sessionsRes] = await Promise.all([
            supabase.from('players').select('id, name').order('name'),
            supabase.from('sessions').select('id, played_at, location').order('played_at', { ascending: false })
        ]);
        if (playersRes.data) setPlayers(playersRes.data);
        if (sessionsRes.data) setSessions(sessionsRes.data);
        setLoading(false);
    };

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
        } else {
            setAuthError(result.error || 'ID 또는 비밀번호가 맞지 않습니다');
        }
        setLoginLoading(false);
    };

    // Slot helpers
    const getQeSlotId = (slot: SlotKey): string => {
        if (slot === 'A1') return qeTeamA1;
        if (slot === 'A2') return qeTeamA2;
        if (slot === 'B1') return qeTeamB1;
        return qeTeamB2;
    };
    const setQeSlotId = (slot: SlotKey, id: string) => {
        if (slot === 'A1') setQeTeamA1(id);
        else if (slot === 'A2') setQeTeamA2(id);
        else if (slot === 'B1') setQeTeamB1(id);
        else setQeTeamB2(id);
    };
    const handleQeSlotDrop = (targetSlot: SlotKey) => {
        if (!qeDragPlayerId) return;
        const targetCurrent = getQeSlotId(targetSlot);
        if (qeDragFromSlot) {
            setQeSlotId(qeDragFromSlot, targetCurrent);
            setQeSlotId(targetSlot, qeDragPlayerId);
        } else {
            const allSlotKeys: SlotKey[] = ['A1', 'A2', 'B1', 'B2'];
            const sourceSlot = allSlotKeys.find(s => getQeSlotId(s) === qeDragPlayerId) ?? null;
            if (sourceSlot) setQeSlotId(sourceSlot, targetCurrent);
            setQeSlotId(targetSlot, qeDragPlayerId);
        }
        setQeDragPlayerId(null);
        setQeDragFromSlot(null);
        setQeDragOverSlot(null);
    };

    const handleQePlayerPillClick = (playerId: string) => {
        const allSlots = [qeTeamA1, qeTeamA2, qeTeamB1, qeTeamB2];
        const allSetters = [setQeTeamA1, setQeTeamA2, setQeTeamB1, setQeTeamB2];
        const idx = allSlots.indexOf(playerId);
        if (idx !== -1) { allSetters[idx](''); return; }
        if (qeTargetTeam === 'A') {
            if (!qeTeamA1) { setQeTeamA1(playerId); if (qeTeamA2) setQeTargetTeam(null); return; }
            if (!qeTeamA2) { setQeTeamA2(playerId); setQeTargetTeam(null); return; }
            showToast('A팀은 두 명이 모두 찼습니다', 'warning');
        } else if (qeTargetTeam === 'B') {
            if (!qeTeamB1) { setQeTeamB1(playerId); if (qeTeamB2) setQeTargetTeam(null); return; }
            if (!qeTeamB2) { setQeTeamB2(playerId); setQeTargetTeam(null); return; }
            showToast('B팀은 두 명이 모두 찼습니다', 'warning');
        } else {
            showToast('A팀이나 B팀을 먼저 고르세요', 'warning');
        }
    };

    const handleQeAddNewPlayer = async () => {
        if (!qeNewPlayerName.trim()) return;
        if (players.some(p => p.name.trim().toLowerCase() === qeNewPlayerName.trim().toLowerCase())) {
            showToast('이미 등록된 선수입니다. 목록에서 고르세요', 'warning');
            return;
        }
        setQeAddingPlayer(true);
        try {
            const { data, error } = await supabase
                .from('players')
                .insert({ name: qeNewPlayerName.trim() })
                .select()
                .single();
            if (error) throw error;
            showToast(`${qeNewPlayerName.trim()} 선수를 추가했습니다`, 'success');
            setQeNewPlayerName('');
            const { data: refreshed } = await supabase.from('players').select('id, name').order('name');
            if (refreshed) setPlayers(refreshed);
            if (data?.id) {
                if (qeTargetTeam === 'A') {
                    if (!qeTeamA1) { setQeTeamA1(data.id); if (qeTeamA2) setQeTargetTeam(null); }
                    else if (!qeTeamA2) { setQeTeamA2(data.id); setQeTargetTeam(null); }
                } else if (qeTargetTeam === 'B') {
                    if (!qeTeamB1) { setQeTeamB1(data.id); if (qeTeamB2) setQeTargetTeam(null); }
                    else if (!qeTeamB2) { setQeTeamB2(data.id); setQeTargetTeam(null); }
                }
            }
        } catch {
            showToast('선수를 추가하지 못했습니다', 'error');
        } finally {
            setQeAddingPlayer(false);
        }
    };

    const handleQuickEntry = async () => {
        if (!qeTeamA1 || !qeTeamA2 || !qeTeamB1 || !qeTeamB2) {
            showToast('선수 4명을 모두 고르세요', 'warning');
            return;
        }
        const selectedIds = [qeTeamA1, qeTeamA2, qeTeamB1, qeTeamB2];
        if (new Set(selectedIds).size !== 4) {
            showToast('같은 선수를 두 번 고를 수 없습니다', 'warning');
            return;
        }
        setQeSaving(true);
        try {
            let sessionId = qeSessionId;
            if (qeUseNewSession || !sessionId) {
                const sessionPayload: { location?: string; status: string; played_at?: string } = { status: 'completed' };
                if (qeNewLocation.trim()) sessionPayload.location = qeNewLocation.trim();
                if (qeNewDate) sessionPayload.played_at = new Date(qeNewDate).toISOString();
                const { data, error } = await supabase.from('sessions').insert(sessionPayload).select('id').single();
                if (error) throw error;
                sessionId = data.id;
                const sessionPlayers = selectedIds.map(pid => ({ session_id: sessionId, player_id: pid }));
                await supabase.from('session_players').upsert(sessionPlayers, { onConflict: 'session_id,player_id' });
            }
            const matchPayload = {
                session_id: sessionId,
                played_at: qeNewDate ? new Date(qeNewDate).toISOString() : new Date().toISOString(),
                end_time: new Date().toISOString(),
                team_a: { player1Id: qeTeamA1, player2Id: qeTeamA2 },
                team_b: { player1Id: qeTeamB1, player2Id: qeTeamB2 },
                score_a: qeScoreA,
                score_b: qeScoreB,
                is_finished: true,
                court_number: 1
            };
            const { error: matchError } = await supabase.from('matches').insert(matchPayload);
            if (matchError) throw matchError;
            showToast('경기를 저장했습니다', 'success');
            // Reset form
            setQeScoreA(0); setQeScoreB(0);
            setQeTeamA1(''); setQeTeamA2(''); setQeTeamB1(''); setQeTeamB2('');
            setQeTargetTeam(null);
            loadData();
        } catch (error) {
            console.error('Failed to save match:', error);
            showToast('경기를 저장하지 못했습니다', 'error');
        } finally {
            setQeSaving(false);
        }
    };

    // Split qeNewDate into date and time parts for separate inputs
    const qeDatePart = qeNewDate.split('T')[0] || '';
    const qeTimePart = qeNewDate.split('T')[1] || '00:00';
    const handleDateChange = (date: string) => setQeNewDate(date + 'T' + qeTimePart);
    const handleTimeChange = (time: string) => setQeNewDate(qeDatePart + 'T' + time);

    // ─── Auth check spinner ───────────────────────────────────────────────────
    if (authChecking) {
        return (
            <div className="flex items-center justify-center p-12">
                <Loader2 size={24} className="animate-spin text-court" />
            </div>
        );
    }

    // ─── Login screen ─────────────────────────────────────────────────────────
    if (!isAuthenticated) {
        return (
            <div className="space-y-4 p-4">
                <div className="flex items-center gap-2">
                    <button onClick={onClose} aria-label="뒤로" className="w-11 h-11 -ml-2 flex items-center justify-center text-ink-mute hover:text-ink">
                        <ArrowLeft size={20} />
                    </button>
                    <h2 className="text-lg">지난 경기 입력</h2>
                </div>

                <div className="space-y-4">
                    <div className="text-center mb-2">
                        <div className="w-14 h-14 bg-court-tint rounded-full flex items-center justify-center mx-auto mb-3">
                            <Shield size={28} className="text-court" />
                        </div>
                        <h3 className="text-ink font-bold">관리자 로그인</h3>
                        <p className="text-ink-mute text-xs mt-1">지난 경기 입력은 관리자만 할 수 있습니다</p>
                    </div>

                    <div className="space-y-3">
                        <div>
                            <label className="text-xs text-ink-mute font-bold">ID</label>
                            <input
                                type="text"
                                value={adminId}
                                onChange={e => setAdminId(e.target.value)}
                                aria-label="ID"
                                className="w-full mt-1 bg-surface text-ink p-3 rounded-lg border border-line-strong focus:outline-none focus:border-court"
                                onKeyDown={e => e.key === 'Enter' && handleLogin()}
                            />
                        </div>
                        <div>
                            <label className="text-xs text-ink-mute font-bold">비밀번호</label>
                            <input
                                type="password"
                                value={adminPassword}
                                onChange={e => setAdminPassword(e.target.value)}
                                aria-label="비밀번호"
                                className="w-full mt-1 bg-surface text-ink p-3 rounded-lg border border-line-strong focus:outline-none focus:border-court"
                                onKeyDown={e => e.key === 'Enter' && handleLogin()}
                            />
                        </div>
                    </div>

                    {authError && <p className="text-danger text-sm text-center">{authError}</p>}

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

    // ─── Quick Entry UI ───────────────────────────────────────────────────────
    return (
        <div className="space-y-4 p-4">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                    <button onClick={onClose} aria-label="뒤로" className="w-11 h-11 -ml-2 flex items-center justify-center text-ink-mute hover:text-ink">
                        <ArrowLeft size={20} />
                    </button>
                    <h2 className="text-lg">지난 경기 입력</h2>
                </div>
            </div>

            {loading ? (
                <div className="flex justify-center py-8">
                    <Loader2 className="animate-spin text-court" size={24} />
                </div>
            ) : (
                <div className="space-y-5">
                    <p className="text-xs text-ink-mute">
                        지난 경기 결과를 공용 기록에 바로 저장합니다.
                    </p>

                    {/* Session Selection */}
                    <div className="space-y-2">
                        <label className="text-xs text-ink-mute font-bold">모임</label>
                        <div className="flex items-center gap-2">
                            <label className="flex items-center gap-2 h-11 text-sm text-ink-soft">
                                <input
                                    type="checkbox"
                                    checked={qeUseNewSession}
                                    onChange={e => setQeUseNewSession(e.target.checked)}
                                    className="w-5 h-5 accent-court"
                                />
                                새 모임 만들기
                            </label>
                        </div>

                        {qeUseNewSession ? (
                            <div className="space-y-3">
                                <div className="space-y-1">
                                    <label className="text-xs font-bold text-ink-mute">날짜와 시간</label>
                                    <div className="grid grid-cols-2 gap-2">
                                        <div className="space-y-1">
                                            <label className="text-xs text-ink-mute">날짜</label>
                                            <input
                                                type="date"
                                                aria-label="날짜"
                                                value={qeDatePart}
                                                onChange={e => handleDateChange(e.target.value)}
                                                className="w-full bg-surface border border-line rounded-lg p-2.5 text-ink text-base focus:border-court outline-none"
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <label className="text-xs text-ink-mute">시간</label>
                                            <input
                                                type="time"
                                                aria-label="시간"
                                                value={qeTimePart}
                                                onChange={e => handleTimeChange(e.target.value)}
                                                className="w-full bg-surface border border-line rounded-lg p-2.5 text-ink text-base focus:border-court outline-none"
                                            />
                                        </div>
                                    </div>
                                </div>
                                <LocationPicker
                                    value={qeNewLocation}
                                    onChange={setQeNewLocation}
                                    loadHistory={true}
                                />
                            </div>
                        ) : (
                            <select
                                value={qeSessionId}
                                onChange={e => setQeSessionId(e.target.value)}
                                className="w-full bg-surface text-ink h-11 px-3 rounded-lg border border-line-strong text-base min-w-0"
                            >
                                <option value="">모임을 고르세요</option>
                                {sessions.map(s => (
                                    <option key={s.id} value={s.id}>
                                        {new Date(s.played_at).toLocaleDateString('ko-KR')} - {s.location || '장소 미정'}
                                    </option>
                                ))}
                            </select>
                        )}
                    </div>

                    {/* Players */}
                    <div className="space-y-2">
                        <div className="flex items-center justify-between">
                            <label className="text-xs text-ink-mute font-bold">선수</label>
                            <button
                                type="button"
                                onClick={() => setQeShowPlayerPicker(!qeShowPlayerPicker)}
                                className="h-11 px-3 text-sm bg-sunken rounded-lg text-ink-soft hover:text-ink transition-colors"
                            >
                                {qeShowPlayerPicker ? '목록 닫기' : '등록된 선수에서 선택'}
                            </button>
                        </div>

                        {/* Team A / B selector */}
                        {(() => {
                            const teamAFull = !!(qeTeamA1 && qeTeamA2);
                            const teamBFull = !!(qeTeamB1 && qeTeamB2);
                            const currentTeamFull = (qeTargetTeam === 'A' && teamAFull) || (qeTargetTeam === 'B' && teamBFull);
                            return (
                                <>
                                    <div className="flex gap-2">
                                        <button
                                            type="button"
                                            onClick={() => !teamAFull && setQeTargetTeam(qeTargetTeam === 'A' ? null : 'A')}
                                            disabled={teamAFull}
                                            className={`flex-1 h-11 text-sm font-bold rounded-lg border transition-colors ${
                                                teamAFull
                                                    ? 'bg-court-tint border-court/30 text-court cursor-default'
                                                    : qeTargetTeam === 'A'
                                                    ? 'bg-court-tint border-court text-court'
                                                    : 'bg-surface border-line text-ink-mute hover:border-court hover:text-court'
                                            }`}
                                        >
                                            {teamAFull ? 'A팀 완료' : qeTargetTeam === 'A' ? 'A팀 고르는 중' : 'A팀 고르기'}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => !teamBFull && setQeTargetTeam(qeTargetTeam === 'B' ? null : 'B')}
                                            disabled={teamBFull}
                                            className={`flex-1 h-11 text-sm font-bold rounded-lg border transition-colors ${
                                                teamBFull
                                                    ? 'bg-warn-tint border-warn/30 text-warn cursor-default'
                                                    : qeTargetTeam === 'B'
                                                    ? 'bg-warn-tint border-warn/30 text-warn'
                                                    : 'bg-surface border-line text-ink-mute hover:border-warn hover:text-warn'
                                            }`}
                                        >
                                            {teamBFull ? 'B팀 완료' : qeTargetTeam === 'B' ? 'B팀 고르는 중' : 'B팀 고르기'}
                                        </button>
                                    </div>
                                    {!qeTargetTeam && !teamAFull && !teamBFull && (
                                        <p className="text-xs text-ink-mute text-center">팀을 선택한 후 선수를 추가할 수 있습니다</p>
                                    )}
                                    {currentTeamFull && (
                                        <p className="text-xs text-court text-center">이 팀은 가득 찼습니다. 다른 팀을 선택하세요.</p>
                                    )}
                                </>
                            );
                        })()}

                        {/* Global list pills */}
                        {qeShowPlayerPicker && (
                            <div className="bg-surface rounded-lg p-2 max-h-36 overflow-y-auto border border-line">
                                <p className="text-xs text-ink-mute mb-2 px-1">
                                    {qeTargetTeam ? `누르면 ${qeTargetTeam}팀에 들어갑니다` : '팀을 먼저 선택하세요'}
                                </p>
                                <div className="flex flex-wrap gap-1.5">
                                    {players.map(p => {
                                        const isTeamA = [qeTeamA1, qeTeamA2].includes(p.id);
                                        const isTeamB = [qeTeamB1, qeTeamB2].includes(p.id);
                                        return (
                                            <button
                                                key={p.id}
                                                type="button"
                                                draggable={true}
                                                onDragStart={(e) => {
                                                    e.dataTransfer.effectAllowed = 'move';
                                                    setQeDragPlayerId(p.id);
                                                    setQeDragFromSlot(null);
                                                }}
                                                onDragEnd={() => { setQeDragPlayerId(null); setQeDragFromSlot(null); setQeDragOverSlot(null); }}
                                                onClick={() => handleQePlayerPillClick(p.id)}
                                                className={`text-sm px-3 h-11 rounded-lg border transition-colors cursor-grab active:cursor-grabbing ${
                                                    isTeamA
                                                        ? 'bg-court-tint text-court border-court'
                                                        : isTeamB
                                                        ? 'bg-warn-tint text-warn border-warn/30'
                                                        : 'bg-surface border-line-strong text-ink-soft hover:border-court hover:text-court'
                                                } ${qeDragPlayerId === p.id ? 'opacity-50' : ''}`}
                                            >
                                                {isTeamA ? 'A팀 ' : isTeamB ? 'B팀 ' : '+ '}{p.name}
                                            </button>
                                        );
                                    })}
                                    {players.length === 0 && (
                                        <span className="text-xs text-ink-mute pl-1">선수가 없습니다</span>
                                    )}
                                </div>
                            </div>
                        )}

                        {/* Add new player inline */}
                        {(() => {
                            const teamAFull = !!(qeTeamA1 && qeTeamA2);
                            const teamBFull = !!(qeTeamB1 && qeTeamB2);
                            const currentTeamFull = (qeTargetTeam === 'A' && teamAFull) || (qeTargetTeam === 'B' && teamBFull);
                            const inputDisabled = !qeTargetTeam || currentTeamFull;
                            return (
                                <div className="flex gap-2">
                                    <input
                                        type="text"
                                        value={qeNewPlayerName}
                                        onChange={e => setQeNewPlayerName(e.target.value)}
                                        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleQeAddNewPlayer(); } }}
                                        placeholder={
                                            currentTeamFull ? `${qeTargetTeam}팀 완료` :
                                            qeTargetTeam ? `${qeTargetTeam}팀 선수 이름` : '팀 선택 후 입력'
                                        }
                                        disabled={inputDisabled}
                                        className="flex-1 bg-surface text-ink h-11 px-3 rounded-lg border border-line-strong text-base min-w-0 focus:border-court outline-none disabled:opacity-40 disabled:cursor-not-allowed"
                                    />
                                    <button
                                        type="button"
                                        onClick={handleQeAddNewPlayer}
                                        disabled={qeAddingPlayer || !qeNewPlayerName.trim() || inputDisabled}
                                        className="px-3 py-2 bg-sunken text-ink rounded-lg hover:bg-line disabled:opacity-50 flex items-center gap-1 text-sm"
                                    >
                                        {qeAddingPlayer ? <Loader2 size={12} className="animate-spin" /> : <Plus size={12} />}
                                        추가
                                    </button>
                                </div>
                            );
                        })()}

                        {/* Team assignment display — draggable slots */}
                        <div className="grid grid-cols-2 gap-2">
                            {(['A', 'B'] as const).map(team => (
                                <div key={team}>
                                    <p className={`text-xs font-bold mb-1 ${team === 'A' ? 'text-court' : 'text-warn'}`}>
                                        {team}팀
                                    </p>
                                    {(['1', '2'] as const).map(pos => {
                                        const slotKey = `${team}${pos}` as SlotKey;
                                        const slotId = getQeSlotId(slotKey);
                                        const isOver = qeDragOverSlot === slotKey;
                                        const isDragging = qeDragPlayerId === slotId && !!slotId;
                                        return (
                                            <div
                                                key={slotKey}
                                                draggable={!!slotId}
                                                onDragStart={slotId ? (e) => {
                                                    e.dataTransfer.effectAllowed = 'move';
                                                    setQeDragPlayerId(slotId);
                                                    setQeDragFromSlot(slotKey);
                                                } : undefined}
                                                onDragEnd={() => { setQeDragPlayerId(null); setQeDragFromSlot(null); setQeDragOverSlot(null); }}
                                                onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; setQeDragOverSlot(slotKey); }}
                                                onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setQeDragOverSlot(null); }}
                                                onDrop={(e) => { e.preventDefault(); handleQeSlotDrop(slotKey); }}
                                                className={`text-sm rounded-lg pl-3 min-h-[44px] mb-1.5 flex items-center justify-between border transition-all ${
                                                    isDragging ? 'opacity-40' :
                                                    slotId
                                                        ? team === 'A'
                                                            ? 'border-court/30 bg-court-tint cursor-grab active:cursor-grabbing'
                                                            : 'border-warn/30 bg-warn-tint cursor-grab active:cursor-grabbing'
                                                        : isOver
                                                            ? team === 'A'
                                                                ? 'border-court border-dashed bg-court-tint'
                                                                : 'border-warn/30 border-dashed bg-warn-tint'
                                                            : 'border-line border-dashed bg-surface'
                                                } ${isOver && !slotId ? 'scale-[1.02]' : ''}`}
                                            >
                                                <span className={slotId ? 'text-ink' : `text-xs ${isOver ? (team === 'A' ? 'text-court' : 'text-warn') : 'text-ink-mute'}`}>
                                                    {slotId
                                                        ? players.find(p => p.id === slotId)?.name ?? slotId.substring(0, 8)
                                                        : `선수 ${pos}`}
                                                </span>
                                                {slotId && (
                                                    <button
                                                        type="button"
                                                        onClick={() => setQeSlotId(slotKey, '')}
                                                        aria-label="빼기" className="w-11 h-11 shrink-0 text-lg text-ink-mute hover:text-danger"
                                                    >×</button>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Scores */}
                    <div className="space-y-2">
                        <label className="text-xs text-ink-mute font-bold">점수</label>
                        <div className="flex items-center justify-center gap-4">
                            <div className="text-center">
                                <span className="text-xs text-court">A팀</span>
                                <div className="flex items-center gap-2 mt-1">
                                    <button aria-label="A팀 점수 내리기" onClick={() => setQeScoreA(Math.max(0, qeScoreA - 1))} className="w-11 h-11 rounded-full bg-sunken text-ink text-xl">-</button>
                                    <span className="text-2xl font-bold text-ink w-8 text-center">{qeScoreA}</span>
                                    <button aria-label="A팀 점수 올리기" onClick={() => setQeScoreA(qeScoreA + 1)} className="w-11 h-11 rounded-full bg-sunken text-ink text-xl">+</button>
                                </div>
                            </div>
                            <span className="text-ink-mute font-bold text-lg mt-4">-</span>
                            <div className="text-center">
                                <span className="text-xs text-warn">B팀</span>
                                <div className="flex items-center gap-2 mt-1">
                                    <button aria-label="B팀 점수 내리기" onClick={() => setQeScoreB(Math.max(0, qeScoreB - 1))} className="w-11 h-11 rounded-full bg-sunken text-ink text-xl">-</button>
                                    <span className="text-2xl font-bold text-ink w-8 text-center">{qeScoreB}</span>
                                    <button aria-label="B팀 점수 올리기" onClick={() => setQeScoreB(qeScoreB + 1)} className="w-11 h-11 rounded-full bg-sunken text-ink text-xl">+</button>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Submit */}
                    <button
                        onClick={handleQuickEntry}
                        disabled={qeSaving}
                        className="w-full py-3 bg-court text-white font-bold rounded-xl hover:bg-court-deep transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                    >
                        {qeSaving ? <Loader2 className="animate-spin" size={16} /> : <Save size={16} />}
                        {qeSaving ? '저장 중...' : '경기 저장'}
                    </button>
                </div>
            )}
        </div>
    );
};
