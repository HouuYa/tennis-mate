import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import { Play, ChevronRight, Loader2, MapPin, Home, AlertTriangle, Shield, Trophy } from 'lucide-react';
import { LocationPicker } from './LocationPicker';
import { QuickEntryPanel } from './QuickEntryPanel';
import { SessionSummary, SessionRecord, SessionLocationRecord } from '../types';
import { supabase } from '../services/supabaseClient';

interface CloudSessionManagerProps {
    onSessionReady?: () => void;
    onAdminClick?: () => void;
}

const CLOUD_SESSION_ID_KEY = 'tennis-mate-current-session-id';

export const CloudSessionManager: React.FC<CloudSessionManagerProps> = ({ onSessionReady, onAdminClick }) => {
    const { startCloudSession, loadCloudSession, sessionDate, setSessionDate, exitMode } = useApp();
    const { showToast } = useToast();

    const [activeTab, setActiveTab] = useState<'NEW' | 'LOAD'>('NEW');
    const [location, setLocation] = useState('');
    const [sessions, setSessions] = useState<SessionSummary[]>([]);
    const [loading, setLoading] = useState(false);
    const [savedSessionId, setSavedSessionId] = useState<string | null>(null);

    const [showConfirmDialog, setShowConfirmDialog] = useState(false);
    const [showQuickEntry, setShowQuickEntry] = useState(false);

    // Check for saved session on mount
    useEffect(() => {
        const saved = localStorage.getItem(CLOUD_SESSION_ID_KEY);
        if (saved) {
            setSavedSessionId(saved);
        }
    }, []);

    useEffect(() => {
        if (activeTab === 'LOAD') {
            fetchSessions();
        } else if (activeTab === 'NEW') {
            // Initialize Date if empty
            if (!sessionDate) {
                // Correct local time for datetime-local
                const now = new Date();
                now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
                setSessionDate(now.toISOString().slice(0, 16));
            }
        }
    }, [activeTab, sessionDate, setSessionDate]);

    const fetchSessions = async () => {
        setLoading(true);
        const { data, error } = await supabase
            .from('sessions')
            .select('id, played_at, location, status')
            .order('played_at', { ascending: false });

        if (error) {
            showToast("모임 목록을 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.", "error");
        } else {
            const mapped: SessionSummary[] = (data as SessionRecord[]).map(s => ({
                id: s.id,
                playedAt: new Date(s.played_at).getTime(),
                location: s.location ?? undefined,
                status: s.status
            }));
            setSessions(mapped);
        }
        setLoading(false);
    };





    const handleStartClick = () => {
        setShowConfirmDialog(true);
    };

    const handleConfirmStart = async () => {
        setShowConfirmDialog(false);
        setLoading(true);
        try {
            await startCloudSession(location || 'Unknown Location', sessionDate);
            onSessionReady?.(); // Notify parent that session is ready
        } catch (error) {
            console.error('Failed to start session:', error);
            showToast('모임을 시작하지 못했습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.', 'error', 8000);
            setLoading(false);
        }
    };

    const handleLoad = async (id: string) => {
        setLoading(true);
        try {
            await loadCloudSession(id);
            onSessionReady?.(); // Notify parent that session is ready
        } catch (error) {
            console.error('Failed to load session:', error);
            showToast('모임을 불러오지 못했습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.', 'error', 8000);
            setLoading(false);
        }
    };

    const handleContinueSavedSession = async () => {
        if (!savedSessionId) return;
        setLoading(true);
        try {
            await loadCloudSession(savedSessionId);
            showToast('이전 모임을 불러왔습니다.', 'success');
            onSessionReady?.();
        } catch (error) {
            console.error('Failed to load saved session:', error);
            // Keep the saved session ID: the phone may just be offline
            showToast('이전 모임을 불러오지 못했습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.', 'error', 8000);
            setLoading(false);
        }
    };

    const handleBackToModeSelection = () => {
        if (confirm("저장 방식 선택 화면으로 돌아갈까요?")) {
            exitMode();
        }
    };

    return (
        <div className="flex flex-col items-center justify-center py-10 px-4 space-y-6 max-w-sm mx-auto">
            <h2 className="text-2xl font-black text-tennis-green italic">모임 시작</h2>

            {/* Saved Session Banner */}
            {savedSessionId && (
                <div className="w-full bg-blue-900/30 border border-blue-700/50 rounded-xl p-4">
                    <div className="flex items-start gap-3">
                        <AlertTriangle size={20} className="text-blue-400 mt-0.5 shrink-0" />
                        <div className="flex-1">
                            <p className="text-blue-300 font-medium text-sm">진행하던 모임이 있습니다.</p>
                            <p className="text-blue-300 text-xs mt-1">이어서 하거나 새 모임을 시작할 수 있습니다.</p>
                            <button
                                onClick={handleContinueSavedSession}
                                disabled={loading}
                                className="mt-3 w-full py-3 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                            >
                                {loading ? <Loader2 size={16} className="animate-spin" /> : <Play size={16} />}
                                이어서 하기
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Tab navigation */}
            <div className="flex bg-slate-800 p-1 rounded-lg w-full">
                <button
                    onClick={() => setActiveTab('NEW')}
                    className={`flex-1 py-2.5 rounded-md font-bold text-sm transition-all ${activeTab === 'NEW' ? 'bg-slate-950 text-white' : 'text-slate-400 hover:text-white'}`}
                >
                    새 모임
                </button>
                <button
                    onClick={() => setActiveTab('LOAD')}
                    className={`flex-1 py-2.5 rounded-md font-bold text-sm transition-all ${activeTab === 'LOAD' ? 'bg-slate-950 text-white' : 'text-slate-400 hover:text-white'}`}
                >
                    지난 모임
                </button>
            </div>

            <div className="w-full bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-xl">
                {activeTab === 'NEW' ? (
                    <div className="space-y-4">
                        <div className="space-y-2">
                            <div className="grid grid-cols-[3fr_2fr] gap-2">
                                <div className="space-y-1">
                                    <label className="text-xs font-bold text-slate-400">날짜</label>
                                    <input
                                        type="date"
                                        aria-label="날짜"
                                        value={sessionDate.split('T')[0] || ''}
                                        onChange={(e) => setSessionDate(e.target.value + 'T' + (sessionDate.split('T')[1] || '00:00'))}
                                        className="picker-field w-full bg-slate-800 border border-slate-700 rounded-lg px-1.5 py-2 text-white text-base text-center focus:border-tennis-green outline-none"
                                    />
                                </div>
                                <div className="space-y-1">
                                    <label className="text-xs font-bold text-slate-400">시간</label>
                                    <input
                                        type="time"
                                        aria-label="시간"
                                        value={sessionDate.split('T')[1] || '00:00'}
                                        onChange={(e) => setSessionDate((sessionDate.split('T')[0] || '') + 'T' + e.target.value)}
                                        className="picker-field w-full bg-slate-800 border border-slate-700 rounded-lg px-1.5 py-2 text-white text-base text-center focus:border-tennis-green outline-none"
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="space-y-2">
                            <LocationPicker
                                value={location}
                                onChange={setLocation}
                                loadHistory={true}
                            />
                        </div>

                        <button
                            onClick={handleStartClick}
                            disabled={loading}
                            className="w-full py-3 mt-4 bg-tennis-green text-slate-900 font-bold rounded-xl flex items-center justify-center gap-2 hover:bg-[#d4e157] active:scale-95 transition-all disabled:opacity-50"
                        >
                            {loading ? <Loader2 className="animate-spin" /> : <Play size={20} />}
                            모임 시작
                        </button>

                        {/* Quick Entry link — admin only, kept quieter than Start Session */}
                        <button
                            onClick={() => setShowQuickEntry(true)}
                            className="w-full py-2.5 text-slate-300 border border-slate-700 text-sm rounded-xl flex items-center justify-center gap-2 hover:bg-slate-800 hover:text-white transition-colors"
                        >
                            <Trophy size={16} />
                            지난 경기 한꺼번에 입력 (관리자)
                        </button>
                    </div>
                ) : (
                    <div className="space-y-4">
                        <div className="max-h-[300px] overflow-y-auto space-y-2 pr-2">
                            {loading && sessions.length === 0 ? (
                                <div className="text-center py-8 text-slate-400 flex justify-center"><Loader2 className="animate-spin" /></div>
                            ) : sessions.length === 0 ? (
                                <div className="text-center py-8 text-slate-400 text-sm">지난 모임이 없습니다.</div>
                            ) : (
                                sessions.map(session => (
                                    <button
                                        key={session.id}
                                        onClick={() => handleLoad(session.id)}
                                        disabled={loading}
                                        className="w-full text-left p-3 rounded-lg bg-slate-800 border border-slate-700 hover:border-tennis-green hover:bg-slate-750 transition-all group"
                                    >
                                        <div className="flex justify-between items-center">
                                            <div>
                                                <div className="font-bold text-white text-sm">
                                                    {new Date(session.playedAt).toLocaleDateString('ko-KR')}
                                                    <span className="ml-2 font-normal text-slate-400 text-xs">{new Date(session.playedAt).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })}</span>
                                                </div>
                                                {session.location && <div className="text-xs text-slate-400 mt-1 flex items-center gap-1"><MapPin size={10} className="shrink-0" /> {session.location === 'Unknown Location' ? '장소 미정' : session.location}</div>}
                                            </div>
                                            <ChevronRight size={16} className="text-slate-600 group-hover:text-tennis-green" />
                                        </div>
                                    </button>
                                ))
                            )}
                        </div>
                    </div>
                )}
            </div>

            {/* Bottom Actions */}
            <div className="flex items-center justify-between w-full">
                <button
                    onClick={handleBackToModeSelection}
                    className="flex items-center gap-2 py-3 text-slate-400 hover:text-white transition-colors text-sm"
                >
                    <Home size={16} />
                    <span>저장 방식 다시 고르기</span>
                </button>
                {onAdminClick && (
                    <button
                        onClick={onAdminClick}
                        className="flex items-center gap-1 py-3 text-slate-400 hover:text-tennis-green transition-colors text-sm"
                    >
                        <Shield size={14} />
                        <span>관리자</span>
                    </button>
                )}
            </div>

            {/* Quick Entry Modal */}
            {showQuickEntry && (
                <div className="fixed inset-0 !mt-0 bg-black/80 backdrop-blur-sm z-[60] flex items-center justify-center p-4">
                    <div className="bg-slate-900 rounded-2xl shadow-2xl max-w-md w-full max-h-[90vh] overflow-y-auto border border-slate-800">
                        <QuickEntryPanel onClose={() => setShowQuickEntry(false)} />
                    </div>
                </div>
            )}

            {/* Confirmation Dialog */}
            {showConfirmDialog && (
                <div className="fixed inset-0 !mt-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <div className="bg-slate-900 border border-slate-700 rounded-xl p-6 max-w-sm w-full space-y-4">
                        <h3 className="text-xl font-bold text-tennis-green">모임을 시작할까요?</h3>
                        <div className="space-y-2 text-sm text-slate-300">
                            <p><span className="text-slate-400">날짜:</span> {(sessionDate ? new Date(sessionDate) : new Date()).toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' })}</p>
                            <p><span className="text-slate-400">장소:</span> {location || '장소 미정'}</p>
                        </div>
                        <div className="flex gap-2">
                            <button
                                onClick={() => setShowConfirmDialog(false)}
                                className="flex-1 py-2 bg-slate-800 text-white rounded-lg hover:bg-slate-700 transition-colors"
                            >
                                취소
                            </button>
                            <button
                                onClick={handleConfirmStart}
                                className="flex-1 py-2 bg-tennis-green text-slate-900 font-bold rounded-lg hover:bg-[#d4e157] transition-colors"
                            >
                                시작
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};
