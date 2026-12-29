import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import { Play, ChevronRight, Loader2, MapPin, Home, Shield, BarChart3, NotebookPen } from 'lucide-react';
import { LocationPicker } from './LocationPicker';
import { NotesView, RecordsView } from './laterScreens';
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
    const [showRecords, setShowRecords] = useState(false);
    const [showNotes, setShowNotes] = useState(false);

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
        <div className="flex flex-col items-center px-5 pt-14 pb-8 space-y-6 max-w-md mx-auto">
            <h2 className="w-full text-[1.75rem] leading-snug">어느 모임을 기록할까요?</h2>

            {/* Saved Session Banner */}
            {savedSessionId && (
                <div className="w-full bg-court-tint border border-court/30 rounded-xl p-4">
                    <div className="flex items-start gap-3">
                        <div className="flex-1">
                            <p className="font-bold">진행하던 모임이 있습니다.</p>
                            <p className="text-sm text-ink-soft mt-1">이어서 하거나 새 모임을 시작할 수 있습니다.</p>
                            <button
                                onClick={handleContinueSavedSession}
                                disabled={loading}
                                className="mt-3 w-full py-3 bg-court hover:bg-court-deep text-white font-bold rounded-lg flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                            >
                                {loading ? <Loader2 size={16} className="animate-spin" /> : <Play size={16} />}
                                이어서 하기
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Tab navigation */}
            <div className="flex bg-sunken p-1 rounded-xl w-full">
                <button
                    onClick={() => setActiveTab('NEW')}
                    className={`flex-1 h-11 rounded-lg font-bold text-sm transition-all ${activeTab === 'NEW' ? 'bg-surface text-ink ring-1 ring-line' : 'text-ink-mute hover:text-ink'}`}
                >
                    새 모임
                </button>
                <button
                    onClick={() => setActiveTab('LOAD')}
                    className={`flex-1 h-11 rounded-lg font-bold text-sm transition-all ${activeTab === 'LOAD' ? 'bg-surface text-ink ring-1 ring-line' : 'text-ink-mute hover:text-ink'}`}
                >
                    이어서 기록
                </button>
            </div>

            <div className="w-full bg-surface border border-line rounded-xl p-4 ">
                {activeTab === 'NEW' ? (
                    <div className="space-y-4">
                        <div className="space-y-2">
                            <div className="grid grid-cols-[3fr_2fr] gap-2">
                                <div className="space-y-1">
                                    <label className="text-xs font-bold text-ink-mute">날짜</label>
                                    <input
                                        type="date"
                                        aria-label="날짜"
                                        value={sessionDate.split('T')[0] || ''}
                                        onChange={(e) => setSessionDate(e.target.value + 'T' + (sessionDate.split('T')[1] || '00:00'))}
                                        className="picker-field w-full bg-surface border border-line rounded-lg px-1.5 py-2 text-ink text-base text-center focus:border-court outline-none"
                                    />
                                </div>
                                <div className="space-y-1">
                                    <label className="text-xs font-bold text-ink-mute">시간</label>
                                    <input
                                        type="time"
                                        aria-label="시간"
                                        value={sessionDate.split('T')[1] || '00:00'}
                                        onChange={(e) => setSessionDate((sessionDate.split('T')[0] || '') + 'T' + e.target.value)}
                                        className="picker-field w-full bg-surface border border-line rounded-lg px-1.5 py-2 text-ink text-base text-center focus:border-court outline-none"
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
                            className="w-full py-3 mt-4 bg-court text-white font-bold rounded-xl flex items-center justify-center gap-2 hover:bg-court-deep transition-all disabled:opacity-50"
                        >
                            {loading ? <Loader2 className="animate-spin" /> : <Play size={20} />}
                            모임 시작
                        </button>

                    </div>
                ) : (
                    <div className="space-y-4">
                        <div className="max-h-[300px] overflow-y-auto space-y-2 pr-2">
                            {loading && sessions.length === 0 ? (
                                <div className="text-center py-8 text-ink-mute flex justify-center"><Loader2 className="animate-spin" /></div>
                            ) : sessions.length === 0 ? (
                                <div className="text-center py-8 text-ink-mute text-sm">지난 모임이 없습니다.</div>
                            ) : (
                                sessions.map(session => (
                                    <button
                                        key={session.id}
                                        onClick={() => handleLoad(session.id)}
                                        disabled={loading}
                                        className="w-full text-left p-3 rounded-lg bg-surface border border-line hover:border-court hover:bg-sunken transition-all group"
                                    >
                                        <div className="flex justify-between items-center">
                                            <div>
                                                <div className="font-bold text-ink text-sm">
                                                    {new Date(session.playedAt).toLocaleDateString('ko-KR')}
                                                    <span className="ml-2 font-normal text-ink-mute text-xs">{new Date(session.playedAt).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })}</span>
                                                </div>
                                                {session.location && <div className="text-xs text-ink-mute mt-1 flex items-center gap-1"><MapPin size={10} className="shrink-0" /> {session.location === 'Unknown Location' ? '장소 미정' : session.location}</div>}
                                            </div>
                                            <ChevronRight size={16} className="text-ink-mute group-hover:text-court" />
                                        </div>
                                    </button>
                                ))
                            )}
                        </div>
                    </div>
                )}
            </div>

            <button
                onClick={() => setShowRecords(true)}
                className="w-full bg-surface border border-line rounded-xl p-4 flex items-center gap-3 text-left hover:border-court transition-colors"
            >
                <BarChart3 size={20} className="shrink-0 text-court" />
                <span className="flex-1">
                    <span className="block font-bold">지난 기록 보기</span>
                    <span className="block text-xs text-ink-mute mt-0.5">순위표, 선수별 분석, 날짜별 결과</span>
                </span>
                <ChevronRight size={18} className="shrink-0 text-ink-mute" />
            </button>

            <button
                onClick={() => setShowNotes(true)}
                className="w-full bg-surface border border-line rounded-xl p-4 flex items-center gap-3 text-left hover:border-court transition-colors"
            >
                <NotebookPen size={20} className="shrink-0 text-court" />
                <span className="flex-1">
                    <span className="block font-bold">내 노트</span>
                    <span className="block text-xs text-ink-mute mt-0.5">경기를 돌아보며 적고 AI로 정리하기</span>
                </span>
                <ChevronRight size={18} className="shrink-0 text-ink-mute" />
            </button>

            {/* 관리자 기능은 이 버튼 하나로 들어간다 */}
            {onAdminClick && (
                <button
                    onClick={onAdminClick}
                    className="w-full bg-surface border border-line rounded-xl p-4 flex items-center gap-3 text-left hover:border-court transition-colors"
                >
                    <Shield size={20} className="shrink-0 text-court" />
                    <span className="flex-1">
                        <span className="block font-bold">관리자</span>
                        <span className="block text-xs text-ink-mute mt-0.5">지난 경기 입력, 선수·모임 정리</span>
                    </span>
                    <ChevronRight size={18} className="shrink-0 text-ink-mute" />
                </button>
            )}

            <button
                onClick={handleBackToModeSelection}
                className="self-start flex items-center gap-2 py-3 text-ink-mute hover:text-ink transition-colors text-sm"
            >
                <Home size={16} />
                <span>저장 방식 다시 고르기</span>
            </button>

            {showNotes && <NotesView onClose={() => setShowNotes(false)} />}
            {showRecords && <RecordsView onClose={() => setShowRecords(false)} />}

            {/* Confirmation Dialog */}
            {showConfirmDialog && (
                <div className="fixed inset-0 !mt-0 bg-ink/40 flex items-center justify-center z-50 p-4">
                    <div className="bg-surface border border-line rounded-xl p-6 max-w-sm w-full space-y-4">
                        <h3 className="text-xl font-bold">모임을 시작할까요?</h3>
                        <div className="space-y-2 text-sm text-ink-soft">
                            <p><span className="text-ink-mute">날짜:</span> {(sessionDate ? new Date(sessionDate) : new Date()).toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' })}</p>
                            <p><span className="text-ink-mute">장소:</span> {location || '장소 미정'}</p>
                        </div>
                        <div className="flex gap-2">
                            <button
                                onClick={() => setShowConfirmDialog(false)}
                                className="flex-1 h-11 bg-sunken text-ink rounded-lg hover:bg-sunken transition-colors"
                            >
                                취소
                            </button>
                            <button
                                onClick={handleConfirmStart}
                                className="flex-1 h-11 bg-court text-white font-bold rounded-lg hover:bg-court-deep transition-colors"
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
